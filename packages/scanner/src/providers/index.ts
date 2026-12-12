import type { LLMClient, ProviderId } from "../types.js";
import { createAnthropicClient } from "./anthropic.js";
import { createGeminiClient } from "./gemini.js";
import type { FetchLike } from "./http.js";
import { createOpenAIClient } from "./openai.js";

export { ProviderError, redactSecrets } from "./http.js";
export type { FetchLike } from "./http.js";

export interface ProviderSettings {
  provider: ProviderId;
  apiKey: string;
  model: string;
  fetchImpl?: FetchLike;
  baseUrl?: string;
  allowCustomBaseUrl?: boolean;
}

export function createClient(s: ProviderSettings): LLMClient {
  if (!s.apiKey) throw new Error(`No API key provided for ${s.provider}.`);
  switch (s.provider) {
    case "anthropic":
      return createAnthropicClient(s);
    case "openai":
      return createOpenAIClient(s);
    case "gemini":
      return createGeminiClient(s);
  }
}

export interface ModelInfo {
  id: string;
  label: string;
  /** USD per 1M tokens on the paid tier. */
  inputPerM: number;
  outputPerM: number;
  /** True when the provider offers a free tier for this model (rate-limited). */
  freeTier?: boolean;
}

/**
 * Recommended models. Prices checked 2026-12-12 against each provider's pricing page; they change,
 * so the UI labels cost figures as estimates. Contributors: update `PRICES_CHECKED` when editing.
 */
export const PRICES_CHECKED = "2026-12-12";

export const MODELS: Record<ProviderId, ModelInfo[]> = {
  anthropic: [
    { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", inputPerM: 0.1, outputPerM: 0.5 },
    { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", inputPerM: 2, outputPerM: 10 },
    { id: "claude-opus-5-5", label: "Claude Opus 5.5", inputPerM: 4, outputPerM: 20 },
  ],
  openai: [
    { id: "gpt-6-luna", label: "GPT-6 Luna", inputPerM: 0.1, outputPerM: 0.5 },
    { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", inputPerM: 1, outputPerM: 5 },
    { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", inputPerM: 2, outputPerM: 10 },
  ],
  gemini: [
    {
      id: "gemini-3.1-flash-lite",
      label: "Gemini 3.1 Flash-Lite",
      inputPerM: 0.25,
      outputPerM: 1.5,
      freeTier: true,
    },
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", inputPerM: 0.75, outputPerM: 3.75, freeTier: true },
  ],
};

/** Defaults: a cheap model plays the customers (and the bot in prompt mode); a stronger one judges. */
export const DEFAULT_MODELS: Record<ProviderId, { customer: string; judge: string }> = {
  anthropic: { customer: "claude-haiku-5-5", judge: "claude-sonnet-5-5" },
  openai: { customer: "gpt-6-luna", judge: "gpt-6.1-terra" },
  gemini: { customer: "gemini-3.1-flash-lite", judge: "gemini-3.8-flash" },
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  gemini: "Google Gemini",
};

export function findModel(provider: ProviderId, id: string): ModelInfo | undefined {
  return MODELS[provider].find((m) => m.id === id);
}
