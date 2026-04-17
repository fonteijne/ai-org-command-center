import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { agents } from "./agents";

export const delegations = pgTable("delegations", {
  id: serial("id").primaryKey(),
  fromAgentId: integer("from_agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  toAgentId: integer("to_agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  task: text("task").notNull(),
  status: text("status").notNull().default("pending"),
  result: text("result"),
  parentDelegationId: integer("parent_delegation_id"),
  depth: integer("depth").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const insertDelegationSchema = createInsertSchema(delegations).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export type Delegation = typeof delegations.$inferSelect;
export type InsertDelegation = z.infer<typeof insertDelegationSchema>;
