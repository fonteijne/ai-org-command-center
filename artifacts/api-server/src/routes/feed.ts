import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, activityEvents, delegations } from "@workspace/db";

const router: IRouter = Router();

router.get("/feed", async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
  const agentId = req.query.agentId ? Number(req.query.agentId) : undefined;
  const base = db.select().from(activityEvents).orderBy(desc(activityEvents.createdAt)).limit(limit);
  const rows = agentId
    ? await db
        .select()
        .from(activityEvents)
        .where(eq(activityEvents.agentId, agentId))
        .orderBy(desc(activityEvents.createdAt))
        .limit(limit)
    : await base;
  res.json(rows);
});

router.get("/delegations", async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25)));
  const rows = await db
    .select()
    .from(delegations)
    .orderBy(desc(delegations.createdAt))
    .limit(limit);
  res.json(rows);
});

export default router;
