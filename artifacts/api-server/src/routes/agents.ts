import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, agents, agentKpis } from "@workspace/db";

import { runAgent } from "../lib/agentEngine";
import { isSupportedModel } from "../lib/models";
import { getUsageSnapshot, loadAgent } from "../lib/usage";

const router: IRouter = Router();

router.get("/agents", async (_req, res) => {
  const rows = await db.select().from(agents).orderBy(agents.id);
  res.json(rows);
});

router.get("/agents/:id", async (req, res) => {
  const id = Number(req.params.id);
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  const kpis = await db
    .select()
    .from(agentKpis)
    .where(eq(agentKpis.agentId, id))
    .orderBy(agentKpis.id);
  const usage = await getUsageSnapshot(agent);
  res.json({ agent, kpis, usage });
});

router.patch("/agents/:id", async (req, res) => {
  const id = Number(req.params.id);
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  const body = req.body ?? {};
  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof body.selectedModel === "string") {
    if (!isSupportedModel(body.selectedModel)) {
      res.status(400).json({ error: "Unsupported model" });
      return;
    }
    update.selectedModel = body.selectedModel;
  }
  if (typeof body.dailyTokenBudget === "number" && body.dailyTokenBudget >= 0) {
    update.dailyTokenBudget = Math.floor(body.dailyTokenBudget);
  }
  if (typeof body.monthlyTokenBudget === "number" && body.monthlyTokenBudget >= 0) {
    update.monthlyTokenBudget = Math.floor(body.monthlyTokenBudget);
  }
  if (typeof body.autonomyEnabled === "boolean") {
    update.autonomyEnabled = body.autonomyEnabled;
  }
  if (typeof body.currentFocus === "string") {
    update.currentFocus = body.currentFocus;
  }
  if (typeof body.systemPrompt === "string") {
    update.systemPrompt = body.systemPrompt;
  }
  const [updated] = await db
    .update(agents)
    .set(update)
    .where(eq(agents.id, id))
    .returning();
  res.json(updated);
});

router.get("/agents/:id/kpis", async (req, res) => {
  const id = Number(req.params.id);
  const rows = await db
    .select()
    .from(agentKpis)
    .where(eq(agentKpis.agentId, id))
    .orderBy(agentKpis.id);
  res.json(rows);
});

router.get("/agents/:id/usage", async (req, res) => {
  const id = Number(req.params.id);
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  res.json(await getUsageSnapshot(agent));
});

router.post("/agents/:id/heartbeat", async (req, res) => {
  const id = Number(req.params.id);
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  res.status(202).json({
    agentId: id,
    status: "started",
    actionsTaken: 0,
    message: "Heartbeat dispatched.",
  });
  // Run async after responding
  void (async () => {
    let actions = 0;
    await runAgent({
      agent,
      task: `It's time for an autonomous tick. Your current focus is: "${agent.currentFocus}". Review where you are, take ONE small concrete action (post a status update, refresh a KPI, or delegate ONE follow-up). If nothing is worth doing right now, call complete_task with a brief 'no action' note. Be terse.`,
      onEvent: (ev) => {
        if (ev.type === "tool_use") actions++;
      },
    });
    void actions;
  })();
});

export default router;
