import { Router, type IRouter, type Request, type Response } from "express";
import { asc, desc, eq } from "drizzle-orm";
import { db, conversations, messages, agents } from "@workspace/db";

import { loadAgent } from "../lib/usage";
import { loadConversationHistory, runAgent, type AgentRuntimeEvent } from "../lib/agentEngine";

const router: IRouter = Router();

function parseIdParam(req: Request, res: Response): number | null {
  const raw = req.params.id;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: `Invalid id: ${raw}` });
    return null;
  }
  return id;
}

router.get("/anthropic/conversations", async (req, res) => {
  const agentId = req.query.agentId ? Number(req.query.agentId) : undefined;
  const rows = agentId
    ? await db
        .select()
        .from(conversations)
        .where(eq(conversations.agentId, agentId))
        .orderBy(desc(conversations.createdAt))
    : await db.select().from(conversations).orderBy(desc(conversations.createdAt));
  res.json(rows);
});

router.post("/anthropic/conversations", async (req, res) => {
  const { title, agentId } = req.body ?? {};
  if (!title || typeof title !== "string") {
    res.status(400).json({ error: "title is required" });
    return;
  }
  let resolvedAgentId: number | null = null;
  if (agentId != null) {
    const a = await loadAgent(Number(agentId));
    if (!a) {
      res.status(400).json({ error: "agentId not found" });
      return;
    }
    resolvedAgentId = a.id;
  } else {
    // Default: pick the CEO
    const [ceo] = await db.select().from(agents).where(eq(agents.role, "CEO")).limit(1);
    resolvedAgentId = ceo?.id ?? null;
  }
  const [created] = await db
    .insert(conversations)
    .values({ title, agentId: resolvedAgentId })
    .returning();
  res.status(201).json(created);
});

router.get("/anthropic/conversations/:id", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const [conv] = await db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(asc(messages.createdAt));
  res.json({ ...conv, messages: msgs });
});

router.delete("/anthropic/conversations/:id", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const removed = await db
    .delete(conversations)
    .where(eq(conversations.id, id))
    .returning();
  if (removed.length === 0) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.status(204).end();
});

router.get("/anthropic/conversations/:id/messages", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(asc(messages.createdAt));
  res.json(msgs);
});

router.post("/anthropic/conversations/:id/messages", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const { content } = req.body ?? {};
  if (!content || typeof content !== "string") {
    res.status(400).json({ error: "content is required" });
    return;
  }
  const [conv] = await db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const agent = conv.agentId ? await loadAgent(conv.agentId) : null;
  if (!agent) {
    res.status(400).json({ error: "Conversation has no agent assigned" });
    return;
  }

  // Persist the user message immediately
  await db.insert(messages).values({
    conversationId: id,
    role: "user",
    content,
    agentId: null,
  });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let closed = false;
  const send = (ev: Record<string, unknown>) => {
    if (closed) return;
    try {
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    } catch {
      closed = true;
    }
  };

  // Keep-alive ping every 15s so intermediate proxies don't kill long delegations.
  const keepAlive = setInterval(() => {
    if (!closed) {
      try {
        res.write(`: ping\n\n`);
      } catch {
        closed = true;
      }
    }
  }, 15_000);

  const abortController = new AbortController();
  req.on("close", () => {
    closed = true;
    abortController.abort();
  });

  send({ type: "started", agentId: agent.id });

  let assistantText = "";
  const history = await loadConversationHistory(id, 12);
  // Last entry in history is the user message we just inserted; runAgent expects
  // history excluding the current task, so drop the last user turn.
  const trimmedHistory = history.slice(0, -1);

  try {
    const result = await runAgent({
      agent,
      task: content,
      conversationId: id,
      conversationHistory: trimmedHistory,
      abortSignal: abortController.signal,
      onEvent: (ev: AgentRuntimeEvent) => {
        if (ev.type === "delta") {
          assistantText += ev.text;
        }
        send(ev);
      },
    });

    if (!assistantText && result.finalText) {
      assistantText = result.finalText;
    }

    await db.insert(messages).values({
      conversationId: id,
      role: "assistant",
      content: assistantText || result.finalText,
      agentId: agent.id,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
    });

    send({ type: "complete", agentId: agent.id });
  } catch (err) {
    send({
      type: "error",
      message: err instanceof Error ? err.message : "Unknown error",
    });
    send({ type: "complete", agentId: agent.id });
  } finally {
    clearInterval(keepAlive);
    if (!closed) res.end();
  }
});

export default router;
