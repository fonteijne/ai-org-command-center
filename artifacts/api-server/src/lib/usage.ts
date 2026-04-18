import { and, eq, sql } from "drizzle-orm";
import { db, agents, agentTokenUsage, type Agent } from "@workspace/db";

import { estimateCostUsd, monthKey, todayKey } from "./models";

export interface UsageSnapshot {
  agentId: number;
  dailyTokensUsed: number;
  dailyTokenBudget: number;
  dailyPercent: number;
  monthlyTokensUsed: number;
  monthlyTokenBudget: number;
  monthlyPercent: number;
  budgetReached: boolean;
  estimatedCostUsd: number;
}

export async function recordUsage(
  agentId: number,
  model: string,
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  await db.insert(agentTokenUsage).values({
    agentId,
    day: todayKey(),
    month: monthKey(),
    model,
    inputTokens,
    outputTokens,
  });
}

export async function getUsageSnapshot(agent: Agent): Promise<UsageSnapshot> {
  const day = todayKey();
  const month = monthKey();

  const [dailyRow] = await db
    .select({
      input: sql<number>`COALESCE(SUM(${agentTokenUsage.inputTokens}), 0)::int`,
      output: sql<number>`COALESCE(SUM(${agentTokenUsage.outputTokens}), 0)::int`,
    })
    .from(agentTokenUsage)
    .where(and(eq(agentTokenUsage.agentId, agent.id), eq(agentTokenUsage.day, day)));

  const [monthlyRow] = await db
    .select({
      input: sql<number>`COALESCE(SUM(${agentTokenUsage.inputTokens}), 0)::int`,
      output: sql<number>`COALESCE(SUM(${agentTokenUsage.outputTokens}), 0)::int`,
      // Best-effort cost estimate. LiteLLM accepts arbitrary model labels,
      // so unknown labels fall back to a sonnet-class price.
      cost: sql<number>`COALESCE(SUM(
        ${agentTokenUsage.inputTokens} * (CASE ${agentTokenUsage.model}
          WHEN 'claude-haiku-4-6' THEN 0.000001
          WHEN 'claude-opus-4-6' THEN 0.000015
          ELSE 0.000003 END) +
        ${agentTokenUsage.outputTokens} * (CASE ${agentTokenUsage.model}
          WHEN 'claude-haiku-4-6' THEN 0.000005
          WHEN 'claude-opus-4-6' THEN 0.000075
          ELSE 0.000015 END)
      ), 0)::float`,
    })
    .from(agentTokenUsage)
    .where(and(eq(agentTokenUsage.agentId, agent.id), eq(agentTokenUsage.month, month)));

  const dailyTokensUsed = (dailyRow?.input ?? 0) + (dailyRow?.output ?? 0);
  const monthlyTokensUsed = (monthlyRow?.input ?? 0) + (monthlyRow?.output ?? 0);
  const dailyPercent = agent.dailyTokenBudget
    ? Math.min(100, (dailyTokensUsed / agent.dailyTokenBudget) * 100)
    : 0;
  const monthlyPercent = agent.monthlyTokenBudget
    ? Math.min(100, (monthlyTokensUsed / agent.monthlyTokenBudget) * 100)
    : 0;
  const budgetReached =
    dailyTokensUsed >= agent.dailyTokenBudget ||
    monthlyTokensUsed >= agent.monthlyTokenBudget;

  return {
    agentId: agent.id,
    dailyTokensUsed,
    dailyTokenBudget: agent.dailyTokenBudget,
    dailyPercent,
    monthlyTokensUsed,
    monthlyTokenBudget: agent.monthlyTokenBudget,
    monthlyPercent,
    budgetReached,
    estimatedCostUsd: monthlyRow?.cost ?? 0,
  };
}

export async function loadAgent(agentId: number): Promise<Agent | undefined> {
  const [a] = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
  return a;
}

export async function checkBudget(agent: Agent): Promise<{ ok: boolean; reason?: string }> {
  const snap = await getUsageSnapshot(agent);
  if (snap.budgetReached) {
    return {
      ok: false,
      reason: `Budget reached (daily ${snap.dailyTokensUsed}/${agent.dailyTokenBudget}, monthly ${snap.monthlyTokensUsed}/${agent.monthlyTokenBudget})`,
    };
  }
  return { ok: true };
}

export { estimateCostUsd };
