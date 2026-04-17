import { integer, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { agents } from "./agents";

export const agentKpis = pgTable("agent_kpis", {
  id: serial("id").primaryKey(),
  agentId: integer("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  metricKey: text("metric_key").notNull(),
  label: text("label").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull().default(""),
  target: real("target"),
  trend: text("trend").notNull().default("flat"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertAgentKpiSchema = createInsertSchema(agentKpis).omit({
  id: true,
  updatedAt: true,
});

export type AgentKpi = typeof agentKpis.$inferSelect;
export type InsertAgentKpi = z.infer<typeof insertAgentKpiSchema>;
