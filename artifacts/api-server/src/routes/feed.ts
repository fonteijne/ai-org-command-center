import { Router, type IRouter } from "express";
import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { db, activityEvents, delegations } from "@workspace/db";

const router: IRouter = Router();

function encodeCursor(createdAt: Date, id: number): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, "utf8").toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: Date; id: number } | null {
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");
    const [iso, idStr] = decoded.split("|");
    if (!iso || !idStr) return null;
    const createdAt = new Date(iso);
    const id = Number(idStr);
    if (Number.isNaN(createdAt.getTime()) || !Number.isFinite(id)) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

router.get("/feed", async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
  const agentId = req.query.agentId ? Number(req.query.agentId) : undefined;
  const cursor = typeof req.query.cursor === "string" ? decodeCursor(req.query.cursor) : null;

  const conditions: SQL[] = [];
  if (agentId !== undefined) {
    conditions.push(eq(activityEvents.agentId, agentId));
  }
  if (cursor) {
    const cursorClause = or(
      lt(activityEvents.createdAt, cursor.createdAt),
      and(eq(activityEvents.createdAt, cursor.createdAt), lt(activityEvents.id, cursor.id)),
    );
    if (cursorClause) conditions.push(cursorClause);
  }

  const whereClause = conditions.length === 0
    ? undefined
    : conditions.length === 1
      ? conditions[0]
      : and(...conditions);

  const baseQuery = db
    .select()
    .from(activityEvents)
    .orderBy(desc(activityEvents.createdAt), desc(activityEvents.id))
    .limit(limit + 1);

  const rows = whereClause ? await baseQuery.where(whereClause) : await baseQuery;

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

  res.json({ items, nextCursor });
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
