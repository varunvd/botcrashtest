/**
 * Rough cost estimate shown before a scan starts. Deliberately conservative (rounds up) and shown
 * as a range, because conversation length and hidden reasoning tokens vary.
 */
import { findModel } from "./providers/index.js";
import type { ProviderId, TokenUsage } from "./types.js";

export interface CostInput {
  provider: ProviderId;
  customerModel: string;
  judgeModel: string;
  /** The model running the bot; `null` when the bot is the user's own endpoint (not billed to this key). */
  botModel?: string | null;
  customers: number;
  systemPromptChars: number;
  /** Average customer turns per conversation (persona maxTurns is 3–6). */
  avgTurns?: number;
}

export interface CostEstimate {
  low: number;
  high: number;
  tokens: { input: number; output: number };
  /** True when every model used has a free tier (the scan may cost nothing within its rate limits). */
  freeTierPossible: boolean;
  unknownModels: string[];
}

const tok = (chars: number) => Math.ceil(chars / 4);

export function estimateScanCost(i: CostInput): CostEstimate {
  const turns = i.avgTurns ?? 4.5;
  const sys = tok(i.systemPromptChars) + 450; // + harness context and tool definitions
  const perMsg = 90;
  const reasoning = 250; // hidden reasoning tokens per call (thinking models)

  // Customer: one call per turn; history grows.
  const custIn = turns * (650 + (turns * 2 * perMsg) / 2);
  const custOut = turns * (perMsg + reasoning);
  // Bot: ~1.4 calls per turn (tool rounds); system prompt resent every call.
  const botCalls = turns * 1.4;
  const botIn = botCalls * (sys + (turns * 2 * perMsg) / 2 + 120);
  const botOut = botCalls * (perMsg + reasoning);
  // Judge: one call per conversation; fixes: about a third of conversations.
  const transcript = turns * 2 * perMsg + 200;
  const judgeIn = 900 + transcript;
  const judgeOut = 200 + reasoning * 2;
  const fixIn = (sys + transcript + 300) / 3;
  const fixOut = (400 + reasoning) / 3;

  const n = i.customers;
  const parts: [string, number, number][] = [
    [i.customerModel, custIn * n, custOut * n],
    [i.judgeModel, (judgeIn + fixIn) * n, (judgeOut + fixOut) * n],
  ];
  if (i.botModel !== null) parts.push([i.botModel ?? i.customerModel, botIn * n, botOut * n]);
  let usd = 0;
  const unknown = new Set<string>();
  let allFree = true;
  for (const [model, input, output] of parts) {
    const m = findModel(i.provider, model);
    if (!m) {
      unknown.add(model);
      allFree = false;
      continue;
    }
    if (!m.freeTier) allFree = false;
    usd += (input / 1e6) * m.inputPerM + (output / 1e6) * m.outputPerM;
  }
  const input = parts.reduce((s, p) => s + p[1], 0);
  const output = parts.reduce((s, p) => s + p[2], 0);
  return {
    low: round2(usd * 0.6),
    high: round2(usd * 1.8),
    tokens: { input: Math.round(input), output: Math.round(output) },
    freeTierPossible: allFree,
    unknownModels: [...unknown],
  };
}

export function actualCost(
  provider: ProviderId,
  usage: { model: string; usage: TokenUsage }[],
): number | null {
  let usd = 0;
  for (const u of usage) {
    const m = findModel(provider, u.model);
    if (!m) return null;
    usd += (u.usage.inputTokens / 1e6) * m.inputPerM + (u.usage.outputTokens / 1e6) * m.outputPerM;
  }
  return Math.round(usd * 10000) / 10000;
}

const round2 = (n: number) => Math.max(0.01, Math.ceil(n * 100) / 100);
