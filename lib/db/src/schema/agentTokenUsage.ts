import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { agents } from "./agents";

export const agentTokenUsage = pgTable("agent_token_usage", {
  id: serial("id").primaryKey(),
  agentId: integer("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  month: text("month").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertAgentTokenUsageSchema = createInsertSchema(agentTokenUsage).omit({
  id: true,
  createdAt: true,
});

export type AgentTokenUsage = typeof agentTokenUsage.$inferSelect;
export type InsertAgentTokenUsage = z.infer<typeof insertAgentTokenUsageSchema>;
