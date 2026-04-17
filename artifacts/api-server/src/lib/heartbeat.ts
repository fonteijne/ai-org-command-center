import { db, agents } from "@workspace/db";
import { eq } from "drizzle-orm";

import { runAgent } from "./agentEngine";
import { logger } from "./logger";

const HEARTBEAT_INTERVAL_MS = 60_000;
const inFlight = new Set<number>();

async function runOne(agentId: number, focus: string): Promise<void> {
  if (inFlight.has(agentId)) return;
  inFlight.add(agentId);
  try {
    const [a] = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
    if (!a || !a.autonomyEnabled) return;
    await runAgent({
      agent: a,
      task: `Autonomous heartbeat. Focus: "${focus}". Take at most ONE small concrete action right now (post a brief status update, refresh ONE owned KPI, OR delegate one quick question). If nothing is worth doing this minute, call complete_task with a one-line note. Be terse — under 80 words total.`,
    });
  } catch (err) {
    logger.error({ err, agentId }, "Heartbeat run failed");
  } finally {
    inFlight.delete(agentId);
  }
}

async function tick(): Promise<void> {
  try {
    const enabled = await db
      .select()
      .from(agents)
      .where(eq(agents.autonomyEnabled, true));
    // Run agents in parallel; per-agent lock prevents stacking.
    await Promise.allSettled(enabled.map((a) => runOne(a.id, a.currentFocus ?? "")));
  } catch (err) {
    logger.error({ err }, "Heartbeat tick failed");
  }
}

export function startHeartbeatLoop(): void {
  const schedule = (): void => {
    setTimeout(() => {
      void tick().finally(schedule);
    }, HEARTBEAT_INTERVAL_MS);
  };
  schedule();
  logger.info({ intervalMs: HEARTBEAT_INTERVAL_MS }, "Heartbeat loop started");
}
