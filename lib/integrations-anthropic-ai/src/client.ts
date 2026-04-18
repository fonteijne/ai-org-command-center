import Anthropic from "@anthropic-ai/sdk";

/**
 * Direct Anthropic SDK client.
 *
 * Two auth modes are supported so this works with either a console.anthropic.com
 * API key OR a Claude subscription OAuth token (e.g. from `claude login` /
 * Claude Code), whichever the user has configured:
 *
 *   - ANTHROPIC_API_KEY         → x-api-key header (standard API billing)
 *   - ANTHROPIC_AUTH_TOKEN      → Authorization: Bearer ... (OAuth bearer,
 *                                  used by Claude Code / claude.ai subscriptions)
 *
 * Optional:
 *   - ANTHROPIC_BASE_URL        → override the API host (defaults to
 *                                  https://api.anthropic.com)
 */

const apiKey = process.env.ANTHROPIC_API_KEY;
const authToken = process.env.ANTHROPIC_AUTH_TOKEN;
const baseURL = process.env.ANTHROPIC_BASE_URL;

if (!apiKey && !authToken) {
  throw new Error(
    "Anthropic credentials missing: set either ANTHROPIC_API_KEY (console API key) or ANTHROPIC_AUTH_TOKEN (Claude subscription OAuth bearer).",
  );
}

export const anthropic = new Anthropic({
  ...(apiKey ? { apiKey } : {}),
  ...(authToken ? { authToken } : {}),
  ...(baseURL ? { baseURL: baseURL.replace(/\/$/, "") } : {}),
});
