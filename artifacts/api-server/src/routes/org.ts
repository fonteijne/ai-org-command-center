import { Router, type IRouter } from "express";
import { and, gte, sql } from "drizzle-orm";
import {
  db,
  agents,
  agentKpis,
  agentTokenUsage,
  activityEvents,
  delegations,
} from "@workspace/db";

import { runAgent } from "../lib/agentEngine";
import { todayKey, monthKey } from "../lib/models";

const router: IRouter = Router();

router.get("/org/summary", async (_req, res) => {
  const allAgents = await db.select().from(agents);
  const day = todayKey();
  const month = monthKey();

  const [dailyAgg] = await db
    .select({
      input: sql<number>`COALESCE(SUM(${agentTokenUsage.inputTokens}), 0)::int`,
      output: sql<number>`COALESCE(SUM(${agentTokenUsage.outputTokens}), 0)::int`,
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
    .where(sql`${agentTokenUsage.day} = ${day}`);

  const [monthlyAgg] = await db
    .select({
      input: sql<number>`COALESCE(SUM(${agentTokenUsage.inputTokens}), 0)::int`,
      output: sql<number>`COALESCE(SUM(${agentTokenUsage.outputTokens}), 0)::int`,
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
    .where(sql`${agentTokenUsage.month} = ${month}`);

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [delegationsAgg] = await db
    .select({ c: sql<number>`COUNT(*)::int` })
    .from(delegations)
    .where(gte(delegations.createdAt, startOfDay));
  const [eventsAgg] = await db
    .select({ c: sql<number>`COUNT(*)::int` })
    .from(activityEvents)
    .where(gte(activityEvents.createdAt, startOfDay));

  const kpiRows = await db
    .select({
      agentId: agents.id,
      agentName: agents.name,
      agentRole: agents.role,
      metricKey: agentKpis.metricKey,
      label: agentKpis.label,
      value: agentKpis.value,
      unit: agentKpis.unit,
      target: agentKpis.target,
      trend: agentKpis.trend,
    })
    .from(agentKpis)
    .innerJoin(agents, sql`${agentKpis.agentId} = ${agents.id}`)
    .orderBy(agentKpis.id)
    .limit(8);

  const dailyTokenBudget = allAgents.reduce((s, a) => s + a.dailyTokenBudget, 0);
  const monthlyTokenBudget = allAgents.reduce((s, a) => s + a.monthlyTokenBudget, 0);
  const dailyTokensUsed = (dailyAgg?.input ?? 0) + (dailyAgg?.output ?? 0);
  const monthlyTokensUsed = (monthlyAgg?.input ?? 0) + (monthlyAgg?.output ?? 0);

  res.json({
    agentCount: allAgents.length,
    autonomyEnabledCount: allAgents.filter((a) => a.autonomyEnabled).length,
    dailyTokensUsed,
    dailyTokenBudget,
    monthlyTokensUsed,
    monthlyTokenBudget,
    estimatedDailyCostUsd: dailyAgg?.cost ?? 0,
    estimatedMonthlyCostUsd: monthlyAgg?.cost ?? 0,
    delegationsToday: delegationsAgg?.c ?? 0,
    eventsToday: eventsAgg?.c ?? 0,
    topKpis: kpiRows,
  });
});

router.post("/org/heartbeat", async (_req, res) => {
  const enabled = await db.select().from(agents).where(sql`${agents.autonomyEnabled} = true`);
  res.status(202).json({
    agentsTriggered: enabled.length,
    results: enabled.map((a) => ({
      agentId: a.id,
      status: "started",
      actionsTaken: 0,
      message: `Heartbeat queued for ${a.name}`,
    })),
  });
  void (async () => {
    for (const a of enabled) {
      await runAgent({
        agent: a,
        task: `Autonomous tick. Focus: "${a.currentFocus}". Take at most one small action and complete_task. Be terse.`,
      });
    }
  })();
  void and;
});

export default router;
