export const SUPPORTED_MODELS = [
  "claude-haiku-4-6",
  "claude-sonnet-4-6",
  "claude-opus-4-6",
] as const;

export type SupportedModel = (typeof SUPPORTED_MODELS)[number];

export const DEFAULT_MODEL: SupportedModel = "claude-sonnet-4-6";

export function isSupportedModel(m: string): m is SupportedModel {
  return (SUPPORTED_MODELS as readonly string[]).includes(m);
}

// Pricing in USD per 1M tokens (approximate Anthropic public pricing).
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
