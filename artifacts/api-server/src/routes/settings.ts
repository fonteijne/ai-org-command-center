import { Router, type IRouter } from "express";
import { db, appSettings } from "@workspace/db";
import { eq } from "drizzle-orm";

import {
  getSettingsStatus,
  invalidateAnthropicCache,
  getAnthropic,
} from "../lib/anthropicClient";
import { encryptSecret, encryptionAvailable } from "../lib/secretCrypto";

const router: IRouter = Router();

/**
 * Anthropic credentials get sent to whichever host `baseURL` resolves to.
 * To prevent SSRF / credential exfiltration via a malicious baseUrl, only
 * allow Anthropic's own hostnames here.
 */
const ALLOWED_BASE_URL_HOSTS = new Set([
  "api.anthropic.com",
]);

function validateBaseUrl(value: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return "anthropicBaseUrl must be a valid URL";
  }
  if (parsed.protocol !== "https:") {
    return "anthropicBaseUrl must use https";
  }
  if (parsed.username || parsed.password) {
    return "anthropicBaseUrl must not embed credentials";
  }
  if (!ALLOWED_BASE_URL_HOSTS.has(parsed.hostname)) {
    return `anthropicBaseUrl host not allowed (allowed: ${[...ALLOWED_BASE_URL_HOSTS].join(", ")})`;
  }
  return null;
}

/** Convert an Anthropic SDK error into a user-safe label without leaking internals. */
function sanitizeUpstreamError(err: unknown): string {
  const status = (err as { status?: number })?.status;
  if (status === 401 || status === 403) return "Authentication failed (check API key)";
  if (status === 404) return "Endpoint not found (check base URL)";
  if (status === 429) return "Rate limited by Anthropic";
  if (typeof status === "number" && status >= 500) return "Anthropic upstream error";
  if ((err as { name?: string })?.name === "APIConnectionError") return "Network error reaching Anthropic";
  return "Request failed";
}

router.get("/settings", async (_req, res) => {
  const status = await getSettingsStatus();
  res.json({ ...status, encryptionAvailable: encryptionAvailable() });
});

/**
 * PATCH /settings
 *
 * Body fields (all optional):
 *   - anthropicApiKey:    string | null   (null clears the override)
 *   - anthropicAuthToken: string | null
 *   - anthropicBaseUrl:   string | null
 *
 * Anything left undefined is left unchanged.
 */
router.patch("/settings", async (req, res) => {
  const body = req.body ?? {};
  const update: Record<string, string | null | Date> = { updatedAt: new Date() };

  // If the caller is trying to write a secret, the encryption key must exist.
  const wantsToWriteSecret =
    (typeof body.anthropicApiKey === "string" && body.anthropicApiKey.trim() !== "") ||
    (typeof body.anthropicAuthToken === "string" && body.anthropicAuthToken.trim() !== "");
  if (wantsToWriteSecret && !encryptionAvailable()) {
    res.status(500).json({
      error:
        "Cannot store credentials: SETTINGS_ENCRYPTION_KEY is not configured on the server. Ask the operator to add it as a Replit secret.",
    });
    return;
  }

  for (const key of [
    "anthropicApiKey",
    "anthropicAuthToken",
    "anthropicBaseUrl",
  ] as const) {
    if (key in body) {
      const v = body[key];
      if (v === null || v === "") {
        update[key] = null;
      } else if (typeof v === "string" && v.length <= 4096) {
        const trimmed = v.trim();
        if (key === "anthropicBaseUrl") {
          const err = validateBaseUrl(trimmed);
          if (err) {
            res.status(400).json({ error: err });
            return;
          }
          update[key] = trimmed; // plaintext (non-sensitive)
        } else {
          // Encrypt secrets at rest.
          update[key] = encryptSecret(trimmed);
        }
      } else {
        res.status(400).json({ error: `${key} must be a string up to 4096 chars or null` });
        return;
      }
    }
  }

  // Upsert the singleton row.
  const [existing] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, 1))
    .limit(1);

  if (existing) {
    await db.update(appSettings).set(update).where(eq(appSettings.id, 1));
  } else {
    await db.insert(appSettings).values({
      id: 1,
      anthropicApiKey: (update.anthropicApiKey as string | null | undefined) ?? null,
      anthropicAuthToken: (update.anthropicAuthToken as string | null | undefined) ?? null,
      anthropicBaseUrl: (update.anthropicBaseUrl as string | null | undefined) ?? null,
    });
  }

  invalidateAnthropicCache();
  res.json(await getSettingsStatus());
});

/** Verify the current credentials by hitting Anthropic with a tiny request. */
router.post("/settings/test", async (_req, res) => {
  try {
    const client = await getAnthropic();
    const result = await client.messages.create({
      model: "claude-haiku-4-6",
      max_tokens: 8,
      messages: [{ role: "user", content: "ping" }],
    });
    res.json({
      ok: true,
      model: result.model,
      inputTokens: result.usage.input_tokens,
      outputTokens: result.usage.output_tokens,
    });
  } catch (err) {
    // Log full detail server-side, return only a sanitized label to the client.
    console.error("[settings] test call failed:", err);
    res.status(400).json({
      ok: false,
      error: sanitizeUpstreamError(err),
    });
  }
});

export default router;
