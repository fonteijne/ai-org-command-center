/**
 * Model labels are passed through verbatim to LiteLLM, which owns the
 * mapping from these strings to upstream providers. The list below is
 * only used as the seed default and as suggested values in the UI —
 * agents may be reconfigured to any other label your LiteLLM instance
 * recognises (e.g. "gpt-4o", "azure/prod-sonnet", "openrouter/anthropic/claude-3.5-sonnet").
 */
export const SUPPORTED_MODELS = [
  "claude-haiku-4-6",
  "claude-sonnet-4-6",
  "claude-opus-4-6",
] as const;

export type SupportedModel = (typeof SUPPORTED_MODELS)[number];

export const DEFAULT_MODEL: SupportedModel = "claude-sonnet-4-6";

/**
 * We no longer enforce a hard whitelist (LiteLLM has its own custom
 * model labels), but we still want to reject empty strings and
 * absurdly long values that obviously can't be a model id.
 */
export function isValidModelLabel(m: unknown): m is string {
  return typeof m === "string" && m.trim().length > 0 && m.length <= 200;
}

// Pricing in USD per 1M tokens (approximate Anthropic public pricing).
// Used as a best-effort cost estimate when the agent is running on a
// model we recognise; unknown models fall back to a sonnet-class estimate.
const PRICING: Record<SupportedModel, { input: number; output: number }> = {
  "claude-haiku-4-6": { input: 1, output: 5 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-opus-4-6": { input: 15, output: 75 },
};

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const p = PRICING[model as SupportedModel] ?? PRICING["claude-sonnet-4-6"];
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function monthKey(): string {
  return new Date().toISOString().slice(0, 7);
}
