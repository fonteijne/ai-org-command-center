import Anthropic from "@anthropic-ai/sdk";

/**
 * LiteLLM client.
 *
 * The app exclusively talks to an externally-hosted LiteLLM deployment via
 * its Anthropic-compatible endpoint (`<LITELLM_BASE_URL>/v1/messages`),
 * which lets us reuse the official Anthropic SDK (streaming, tool-use,
 * message types) verbatim while routing every request through LiteLLM.
 *
 * Required env vars (set as Replit secrets):
 *   - LITELLM_BASE_URL  e.g. https://litellm.your-org.example.com
 *   - LITELLM_API_KEY   the LiteLLM virtual key / master key
 *
 * Model labels stored on each agent are forwarded to LiteLLM verbatim —
 * LiteLLM owns the mapping from those labels to upstream providers.
 */

const baseUrl =
  process.env.LITELLM_BASE_URL ?? process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;
const apiKey =
  process.env.LITELLM_API_KEY ?? process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;

if (!baseUrl) {
  throw new Error(
    "LITELLM_BASE_URL must be set (e.g. https://litellm.your-org.example.com).",
  );
}

if (!apiKey) {
  throw new Error("LITELLM_API_KEY must be set.");
}

export const anthropic = new Anthropic({
  apiKey,
  baseURL: baseUrl.replace(/\/$/, ""),
});
