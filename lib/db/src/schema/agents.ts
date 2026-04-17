import { boolean, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const agents = pgTable("agents", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  name: text("name").notNull(),
  title: text("title").notNull(),
  domain: text("domain").notNull(),
  bio: text("bio").notNull(),
  systemPrompt: text("system_prompt").notNull(),
  currentFocus: text("current_focus").notNull().default(""),
  status: text("status").notNull().default("idle"),
  selectedModel: text("selected_model").notNull().default("claude-sonnet-4-6"),
  dailyTokenBudget: integer("daily_token_budget").notNull().default(200000),
  monthlyTokenBudget: integer("monthly_token_budget").notNull().default(4000000),
  autonomyEnabled: boolean("autonomy_enabled").notNull().default(false),
  reportsToId: integer("reports_to_id"),
  accentColor: text("accent_color").notNull().default("#6366f1"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertAgentSchema = createInsertSchema(agents).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const updateAgentSchema = z.object({
  selectedModel: z.string().optional(),
  dailyTokenBudget: z.number().int().nonnegative().optional(),
  monthlyTokenBudget: z.number().int().nonnegative().optional(),
  autonomyEnabled: z.boolean().optional(),
  currentFocus: z.string().optional(),
  status: z.string().optional(),
  systemPrompt: z.string().optional(),
});

export type Agent = typeof agents.$inferSelect;
export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type UpdateAgent = z.infer<typeof updateAgentSchema>;
