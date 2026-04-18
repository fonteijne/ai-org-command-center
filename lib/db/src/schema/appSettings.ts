import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Singleton settings row (id = 1).
 * Holds runtime-configurable Anthropic credentials so they can be set
 * from the Command Center UI instead of redeploying with new env vars.
 *
 * If a column is null/empty, the app falls back to the matching env var
 * (ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN / ANTHROPIC_BASE_URL).
 */
export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  anthropicApiKey: text("anthropic_api_key"),
  anthropicAuthToken: text("anthropic_auth_token"),
  anthropicBaseUrl: text("anthropic_base_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type AppSettings = typeof appSettings.$inferSelect;
