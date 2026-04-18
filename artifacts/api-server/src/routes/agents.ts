import { Router, type IRouter, type Request, type Response } from "express";
import { eq } from "drizzle-orm";
import { db, agents, agentKpis, activityEvents, conversations } from "@workspace/db";

import { runAgent } from "../lib/agentEngine";
import { isValidModelLabel, DEFAULT_MODEL } from "../lib/models";
import { getUsageSnapshot, loadAgent } from "../lib/usage";
import { logger } from "../lib/logger";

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

router.get("/agents", async (_req, res) => {
  const rows = await db.select().from(agents).orderBy(agents.id);
  res.json(rows);
});

router.post("/agents", async (req, res) => {
  const body = req.body ?? {};
  const required = ["role", "name", "title", "domain", "bio", "systemPrompt"] as const;
  for (const field of required) {
    if (typeof body[field] !== "string" || !body[field].trim()) {
      res.status(400).json({ error: `Missing required string field: ${field}` });
      return;
    }
  }
  if (body.selectedModel !== undefined && !isValidModelLabel(body.selectedModel)) {
    res.status(400).json({ error: "selectedModel must be a non-empty string up to 200 chars" });
    return;
  }
  if (body.reportsToId !== undefined && body.reportsToId !== null) {
    if (typeof body.reportsToId !== "number") {
      res.status(400).json({ error: "reportsToId must be a number or null" });
      return;
    }
    const parent = await loadAgent(body.reportsToId);
    if (!parent) {
      res.status(400).json({ error: "reportsToId references a non-existent agent" });
      return;
    }
  }

  const now = new Date();
  const [created] = await db
    .insert(agents)
    .values({
      role: body.role,
      name: body.name,
      title: body.title,
      domain: body.domain,
      bio: body.bio,
      systemPrompt: body.systemPrompt,
      currentFocus: typeof body.currentFocus === "string" ? body.currentFocus : "",
      status: "idle",
      selectedModel: body.selectedModel ?? DEFAULT_MODEL,
      dailyTokenBudget:
        typeof body.dailyTokenBudget === "number" && body.dailyTokenBudget >= 0
          ? Math.floor(body.dailyTokenBudget)
          : 100_000,
      monthlyTokenBudget:
        typeof body.monthlyTokenBudget === "number" && body.monthlyTokenBudget >= 0
          ? Math.floor(body.monthlyTokenBudget)
          : 2_000_000,
      autonomyEnabled: typeof body.autonomyEnabled === "boolean" ? body.autonomyEnabled : false,
      reportsToId: typeof body.reportsToId === "number" ? body.reportsToId : null,
      accentColor: typeof body.accentColor === "string" ? body.accentColor : "#7c5cff",
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await db.insert(activityEvents).values({
    agentId: created.id,
    eventType: "completion",
    title: `${created.name} joined the org`,
    description: `Added as ${created.title} (${created.role}).`,
  });

  res.status(201).json(created);
});

router.delete("/agents/:id", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  // Cascade-clean things that don't have a DB-level FK from agents
  await db.delete(conversations).where(eq(conversations.agentId, id));
  await db.delete(agentKpis).where(eq(agentKpis.agentId, id));
  await db.delete(activityEvents).where(eq(activityEvents.agentId, id));
  await db.delete(agents).where(eq(agents.id, id));
  res.status(204).send();
});

router.get("/agents/:id", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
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
  const id = parseIdParam(req, res); if (id === null) return;
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  const body = req.body ?? {};
  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (body.selectedModel !== undefined) {
    if (!isValidModelLabel(body.selectedModel)) {
      res.status(400).json({ error: "selectedModel must be a non-empty string up to 200 chars" });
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
  const id = parseIdParam(req, res); if (id === null) return;
  const rows = await db
    .select()
    .from(agentKpis)
    .where(eq(agentKpis.agentId, id))
    .orderBy(agentKpis.id);
  res.json(rows);
});

router.get("/agents/:id/usage", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
  const agent = await loadAgent(id);
  if (!agent) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  res.json(await getUsageSnapshot(agent));
});

router.post("/agents/:id/heartbeat", async (req, res) => {
  const id = parseIdParam(req, res); if (id === null) return;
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
    try {
      await runAgent({
        agent,
        task: `It's time for an autonomous tick. Your current focus is: "${agent.currentFocus}". Review where you are, take ONE small concrete action (post a status update, refresh a KPI, or delegate ONE follow-up). If nothing is worth doing right now, call complete_task with a brief 'no action' note. Be terse.`,
        onEvent: (ev) => {
          if (ev.type === "tool_use") actions++;
        },
      });
      logger.info({ agentId: id, actions }, "Manual heartbeat completed");
    } catch (err) {
      logger.error({ err, agentId: id }, "Manual heartbeat failed");
    }
  })();
});

export default router;
