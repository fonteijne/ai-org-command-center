import { and, desc, eq, sql } from "drizzle-orm";
import {
  db,
  agents,
  agentKpis,
  activityEvents,
  delegations,
  messages,
  type Agent,
  type Delegation,
} from "@workspace/db";
import Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "@workspace/integrations-anthropic-ai";

type MessageParam = Anthropic.MessageParam;
type Tool = Anthropic.Tool;
type ToolUseBlock = Anthropic.ToolUseBlock;
type ContentBlock = Anthropic.ContentBlock;

import { DEFAULT_MODEL, isValidModelLabel } from "./models";
import { checkBudget, recordUsage } from "./usage";
import { findAgentByRoleOrName } from "./seed";
import { logger } from "./logger";

export const MAX_DELEGATION_DEPTH = 3;
export const MAX_TURNS = 6;
const MAX_TOKENS = 8192;

export const AGENT_TOOLS: Tool[] = [
  {
    name: "delegate_to",
    description:
      "Delegate a task to another agent in the org by their role, name, or title. The other agent will execute autonomously and return their result. Use only when the question genuinely belongs to a domain expert.",
    input_schema: {
      type: "object" as const,
      properties: {
        agent: {
          type: "string",
          description: "Role, name, or title of the agent to delegate to (e.g. 'CFO', 'Priya Rao', 'Head of Delivery').",
        },
        task: {
          type: "string",
          description: "A clear, specific task or question for that agent.",
        },
      },
      required: ["agent", "task"],
    },
  },
  {
    name: "post_to_feed",
    description: "Post a message to the org-wide activity feed so other agents and the user can see it.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: { type: "string", description: "A short headline for the feed entry." },
        description: { type: "string", description: "Optional supporting detail." },
        eventType: {
          type: "string",
          enum: ["completion", "focus_change", "tool_use", "budget_warning"],
          description: "The category of event.",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "update_kpi",
    description:
      "Update one of the KPIs you own. The metricKey must match an existing KPI you own (call this only for your own KPIs).",
    input_schema: {
      type: "object" as const,
      properties: {
        metricKey: { type: "string" },
        value: { type: "number" },
        trend: { type: "string", enum: ["up", "down", "flat"] },
      },
      required: ["metricKey", "value"],
    },
  },
  {
    name: "complete_task",
    description: "Mark your current task as complete and return your final answer.",
    input_schema: {
      type: "object" as const,
      properties: {
        summary: { type: "string", description: "Concise final answer or summary of what you did." },
      },
      required: ["summary"],
    },
  },
];

export interface ToolResult {
  toolUseId: string;
  content: string;
  meta?: Record<string, unknown>;
}

export interface RunOptions {
  agent: Agent;
  task: string;
  parentDelegation?: Delegation;
  depth?: number;
  // Chain of ancestor agent IDs (for cycle detection in delegations)
  ancestry?: number[];
  // Optional callback streaming text deltas + tool events out (used by CEO SSE chat)
  onEvent?: (ev: AgentRuntimeEvent) => void;
  // Conversation context (when running as part of a chat thread)
  conversationId?: number;
  conversationHistory?: MessageParam[];
  // Optional abort signal — used by SSE chat to cancel when client disconnects
  abortSignal?: AbortSignal;
}

export type AgentRuntimeEvent =
  | { type: "delta"; agentId: number; text: string }
  | { type: "thinking"; agentId: number }
  | { type: "tool_use"; agentId: number; tool: string; input: unknown }
  | { type: "tool_result"; agentId: number; tool: string; result: string }
  | { type: "delegation"; fromAgentId: number; toAgentId: number; task: string; result?: string }
  | { type: "feed"; agentId: number; title: string; description: string }
  | { type: "kpi"; agentId: number; metricKey: string; value: number }
  | { type: "budget_blocked"; agentId: number; reason: string }
  | { type: "done"; agentId: number; finalText: string; inputTokens: number; outputTokens: number };

export interface RunResult {
  finalText: string;
  inputTokens: number;
  outputTokens: number;
  blockedByBudget: boolean;
}

async function dispatchTool(
  caller: Agent,
  toolUse: ToolUseBlock,
  ctx: {
    depth: number;
    parentDelegation?: Delegation;
    onEvent?: RunOptions["onEvent"];
    ancestry: number[];
    abortSignal?: AbortSignal;
  },
): Promise<ToolResult> {
  const input = (toolUse.input as Record<string, unknown>) ?? {};
  switch (toolUse.name) {
    case "post_to_feed": {
      const title = String(input["title"] ?? "(untitled)");
      const description = String(input["description"] ?? "");
      const eventType = String(input["eventType"] ?? "completion");
      await db.insert(activityEvents).values({
        agentId: caller.id,
        eventType,
        title,
        description,
      });
      ctx.onEvent?.({ type: "feed", agentId: caller.id, title, description });
      return { toolUseId: toolUse.id, content: "Posted to feed." };
    }

    case "update_kpi": {
      const metricKey = String(input["metricKey"] ?? "");
      const value = Number(input["value"]);
      const trend = (input["trend"] as string | undefined) ?? "flat";
      if (!metricKey || Number.isNaN(value)) {
        return { toolUseId: toolUse.id, content: "Invalid metricKey or value." };
      }
      const updated = await db
        .update(agentKpis)
        .set({ value, trend, updatedAt: new Date() })
        .where(and(eq(agentKpis.agentId, caller.id), eq(agentKpis.metricKey, metricKey)))
        .returning();
      if (updated.length === 0) {
        return { toolUseId: toolUse.id, content: `No KPI ${metricKey} owned by you.` };
      }
      await db.insert(activityEvents).values({
        agentId: caller.id,
        eventType: "kpi_update",
        title: `${caller.name} updated ${updated[0].label}`,
        description: `${updated[0].label} → ${value}${updated[0].unit ? " " + updated[0].unit : ""} (${trend})`,
        payload: { metricKey, value, trend },
      });
      ctx.onEvent?.({ type: "kpi", agentId: caller.id, metricKey, value });
      return { toolUseId: toolUse.id, content: `KPI ${metricKey} updated to ${value}.` };
    }

    case "delegate_to": {
      const target = String(input["agent"] ?? "");
      const task = String(input["task"] ?? "");
      if (ctx.depth >= MAX_DELEGATION_DEPTH) {
        return {
          toolUseId: toolUse.id,
          content: `Delegation depth ${ctx.depth} reached the max of ${MAX_DELEGATION_DEPTH}. Answer with what you know.`,
        };
      }
      const targetId = await findAgentByRoleOrName(target);
      if (!targetId || targetId === caller.id) {
        return { toolUseId: toolUse.id, content: `Could not find a teammate matching "${target}".` };
      }
      if (ctx.ancestry.includes(targetId)) {
        return {
          toolUseId: toolUse.id,
          content: `Cycle detected — ${target} is already upstream in this delegation chain. Answer with what you know.`,
        };
      }
      const [targetAgent] = await db.select().from(agents).where(eq(agents.id, targetId)).limit(1);
      if (!targetAgent) {
        return { toolUseId: toolUse.id, content: `Teammate not found.` };
      }

      const [del] = await db
        .insert(delegations)
        .values({
          fromAgentId: caller.id,
          toAgentId: targetId,
          task,
          status: "in_progress",
          parentDelegationId: ctx.parentDelegation?.id ?? null,
          depth: ctx.depth + 1,
        })
        .returning();

      await db.insert(activityEvents).values({
        agentId: caller.id,
        targetAgentId: targetId,
        eventType: "delegation",
        title: `${caller.name} → ${targetAgent.name}`,
        description: task,
        payload: { delegationId: del.id, depth: ctx.depth + 1 },
      });
      ctx.onEvent?.({ type: "delegation", fromAgentId: caller.id, toAgentId: targetId, task });

      const result = await runAgent({
        agent: targetAgent,
        task,
        parentDelegation: del,
        depth: ctx.depth + 1,
        ancestry: [...ctx.ancestry, caller.id],
        onEvent: ctx.onEvent,
        abortSignal: ctx.abortSignal,
      });

      await db
        .update(delegations)
        .set({
          status: result.blockedByBudget ? "failed" : "completed",
          result: result.finalText,
          completedAt: new Date(),
        })
        .where(eq(delegations.id, del.id));

      ctx.onEvent?.({
        type: "delegation",
        fromAgentId: caller.id,
        toAgentId: targetId,
        task,
        result: result.finalText,
      });

      return {
        toolUseId: toolUse.id,
        content: `${targetAgent.name} (${targetAgent.title}) replied:\n\n${result.finalText}`,
      };
    }

    case "complete_task": {
      const summary = String(input["summary"] ?? "");
      return { toolUseId: toolUse.id, content: summary };
    }

    default:
      return { toolUseId: toolUse.id, content: `Unknown tool: ${toolUse.name}` };
  }
}

export async function runAgent(opts: RunOptions): Promise<RunResult> {
  const { agent, task, depth = 0, parentDelegation, onEvent, abortSignal } = opts;
  const ancestry = opts.ancestry ?? [];

  const budget = await checkBudget(agent);
  if (!budget.ok) {
    await db.insert(activityEvents).values({
      agentId: agent.id,
      eventType: "budget_warning",
      title: `${agent.name} blocked by budget`,
      description: budget.reason ?? "Budget reached",
    });
    onEvent?.({ type: "budget_blocked", agentId: agent.id, reason: budget.reason ?? "Budget reached" });
    return {
      finalText: `[${agent.name} could not act — ${budget.reason}]`,
      inputTokens: 0,
      outputTokens: 0,
      blockedByBudget: true,
    };
  }

  // Pass the configured label straight through to LiteLLM — it owns the
  // mapping to actual upstream models. Only fall back if the label is
  // missing/blank.
  const model = isValidModelLabel(agent.selectedModel) ? agent.selectedModel : DEFAULT_MODEL;

  await db
    .update(agents)
    .set({ status: depth === 0 ? "thinking" : "delegating", updatedAt: new Date() })
    .where(eq(agents.id, agent.id));

  const conversation: MessageParam[] = [
    ...(opts.conversationHistory ?? []),
    { role: "user" as const, content: task },
  ];

  let totalInput = 0;
  let totalOutput = 0;
  let finalText = "";
  let blockedByBudget = false;

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      onEvent?.({ type: "thinking", agentId: agent.id });

      let assistantText = "";
      const assistantBlocks: ContentBlock[] = [];
      let usageInput = 0;
      let usageOutput = 0;
      let stopReason: string | null = null;

      // Stream so the CEO chat can show tokens as they arrive at depth 0.
      const stream = anthropic.messages.stream({
        model,
        max_tokens: MAX_TOKENS,
        system: agent.systemPrompt,
        tools: AGENT_TOOLS,
        messages: conversation,
      });

      for await (const event of stream) {
        if (abortSignal?.aborted) {
          stream.controller.abort();
          throw new Error("Aborted by client");
        }
        if (event.type === "content_block_delta") {
          const delta = event.delta;
          if (delta.type === "text_delta" && depth === 0) {
            onEvent?.({ type: "delta", agentId: agent.id, text: delta.text });
            assistantText += delta.text;
          }
        }
      }

      const finalMessage = await stream.finalMessage();
      usageInput = finalMessage.usage.input_tokens;
      usageOutput = finalMessage.usage.output_tokens;
      stopReason = finalMessage.stop_reason ?? null;
      assistantBlocks.push(...finalMessage.content);

      // Reconstruct text if we weren't streaming
      if (!assistantText) {
        for (const block of finalMessage.content) {
          if (block.type === "text") assistantText += block.text;
        }
      }

      totalInput += usageInput;
      totalOutput += usageOutput;
      await recordUsage(agent.id, model, usageInput, usageOutput);

      conversation.push({ role: "assistant", content: assistantBlocks });

      const toolUses = assistantBlocks.filter((b): b is ToolUseBlock => b.type === "tool_use");

      if (toolUses.length === 0 || stopReason === "end_turn") {
        finalText = assistantText.trim() || finalText;
        break;
      }

      const toolResults: ToolResult[] = [];
      for (const tu of toolUses) {
        onEvent?.({ type: "tool_use", agentId: agent.id, tool: tu.name, input: tu.input });
        const result = await dispatchTool(agent, tu, {
          depth,
          parentDelegation,
          onEvent,
          ancestry,
          abortSignal,
        });
        onEvent?.({ type: "tool_result", agentId: agent.id, tool: tu.name, result: result.content });
        toolResults.push(result);
        if (tu.name === "complete_task") {
          finalText = result.content;
        }
      }

      // Check budget mid-loop in case a delegation drained it
      const recheck = await checkBudget(agent);
      if (!recheck.ok) {
        blockedByBudget = true;
        onEvent?.({ type: "budget_blocked", agentId: agent.id, reason: recheck.reason ?? "" });
        break;
      }

      conversation.push({
        role: "user",
        content: toolResults.map((tr) => ({
          type: "tool_result" as const,
          tool_use_id: tr.toolUseId,
          content: tr.content,
        })),
      });

      if (toolUses.some((t) => t.name === "complete_task")) {
        break;
      }
    }
  } catch (err) {
    logger.error({ err, agentId: agent.id }, "Agent run failed");
    finalText = `[${agent.name} encountered an error: ${err instanceof Error ? err.message : String(err)}]`;
  } finally {
    await db
      .update(agents)
      .set({ status: "idle", updatedAt: new Date() })
      .where(eq(agents.id, agent.id));
  }

  if (!finalText) finalText = `[${agent.name} returned no output.]`;

  onEvent?.({
    type: "done",
    agentId: agent.id,
    finalText,
    inputTokens: totalInput,
    outputTokens: totalOutput,
  });

  return {
    finalText,
    inputTokens: totalInput,
    outputTokens: totalOutput,
    blockedByBudget,
  };
}

// Last-message helper for the CEO chat: returns the most recent user/assistant pairs to feed back as conversation history.
export async function loadConversationHistory(conversationId: number, limit = 12): Promise<MessageParam[]> {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
  const ordered = rows.reverse();
  return ordered.map((m) => ({
    role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: m.content,
  }));
}
