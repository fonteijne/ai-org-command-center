import Anthropic from "@anthropic-ai/sdk";
import { db, appSettings } from "@workspace/db";
import { eq } from "drizzle-orm";

import { decryptSecret } from "./secretCrypto";

/**
 * Lazy Anthropic client.
 *
 * Resolution order for each credential:
 *   1. The single row in `app_settings` (id = 1)  — set from the UI
 *   2. The matching environment variable
 *
 * Settings:
 *   - apiKey     ← anthropic_api_key      | ANTHROPIC_API_KEY
 *   - authToken  ← anthropic_auth_token   | ANTHROPIC_AUTH_TOKEN
 *   - baseURL    ← anthropic_base_url     | ANTHROPIC_BASE_URL
 *
 * The client is cached and only rebuilt when the underlying values
 * change (so PATCH /api/settings takes effect immediately without
 * a server restart).
 */

interface ResolvedCreds {
  apiKey: string | null;
  authToken: string | null;
  baseURL: string | null;
}

let cached: { creds: ResolvedCreds; client: Anthropic } | null = null;

async function loadDbSettings(): Promise<{
  apiKey: string | null;
  authToken: string | null;
  baseURL: string | null;
}> {
  try {
    const [row] = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, 1))
      .limit(1);
    return {
      // Secrets are encrypted at rest; baseURL is non-sensitive plaintext.
      apiKey: decryptSecret(row?.anthropicApiKey)?.trim() || null,
      authToken: decryptSecret(row?.anthropicAuthToken)?.trim() || null,
      baseURL: row?.anthropicBaseUrl?.trim() || null,
    };
  } catch {
    // Table may not exist yet on first boot; fall through to env.
    return { apiKey: null, authToken: null, baseURL: null };
  }
}

export async function resolveAnthropicCreds(): Promise<ResolvedCreds> {
  const fromDb = await loadDbSettings();
  return {
    apiKey: fromDb.apiKey ?? process.env.ANTHROPIC_API_KEY?.trim() ?? null,
    authToken: fromDb.authToken ?? process.env.ANTHROPIC_AUTH_TOKEN?.trim() ?? null,
    baseURL: fromDb.baseURL ?? process.env.ANTHROPIC_BASE_URL?.trim() ?? null,
  };
}

function credsEqual(a: ResolvedCreds, b: ResolvedCreds): boolean {
  return (
    a.apiKey === b.apiKey &&
    a.authToken === b.authToken &&
    a.baseURL === b.baseURL
  );
}

export async function getAnthropic(): Promise<Anthropic> {
  const creds = await resolveAnthropicCreds();
  if (!creds.apiKey && !creds.authToken) {
    throw new Error(
      "Anthropic is not configured. Set an API key in the Settings page or via the ANTHROPIC_API_KEY env var.",
    );
  }
  if (cached && credsEqual(cached.creds, creds)) {
    return cached.client;
  }
  const client = new Anthropic({
    ...(creds.apiKey ? { apiKey: creds.apiKey } : {}),
    ...(creds.authToken ? { authToken: creds.authToken } : {}),
    ...(creds.baseURL ? { baseURL: creds.baseURL.replace(/\/$/, "") } : {}),
  });
  cached = { creds, client };
  return client;
}

/** Force the next getAnthropic() call to rebuild the client. */
export function invalidateAnthropicCache(): void {
  cached = null;
}

export interface SettingsStatus {
  hasApiKey: boolean;
  hasAuthToken: boolean;
  apiKeyMasked: string | null;
  baseUrl: string | null;
  apiKeySource: "db" | "env" | "none";
  authTokenSource: "db" | "env" | "none";
  baseUrlSource: "db" | "env" | "none";
}

function mask(secret: string | null): string | null {
  if (!secret) return null;
  if (secret.length <= 8) return "•".repeat(secret.length);
  return `${secret.slice(0, 4)}…${secret.slice(-4)}`;
}

export async function getSettingsStatus(): Promise<SettingsStatus> {
  const fromDb = await loadDbSettings();
  const fromEnv = {
    apiKey: process.env.ANTHROPIC_API_KEY?.trim() || null,
    authToken: process.env.ANTHROPIC_AUTH_TOKEN?.trim() || null,
    baseURL: process.env.ANTHROPIC_BASE_URL?.trim() || null,
  };
  const apiKey = fromDb.apiKey ?? fromEnv.apiKey;
  const authToken = fromDb.authToken ?? fromEnv.authToken;
  const baseUrl = fromDb.baseURL ?? fromEnv.baseURL;
  return {
    hasApiKey: !!apiKey,
    hasAuthToken: !!authToken,
    apiKeyMasked: mask(apiKey),
    baseUrl,
    apiKeySource: fromDb.apiKey ? "db" : fromEnv.apiKey ? "env" : "none",
    authTokenSource: fromDb.authToken ? "db" : fromEnv.authToken ? "env" : "none",
    baseUrlSource: fromDb.baseURL ? "db" : fromEnv.baseURL ? "env" : "none",
  };
}
