import type { Conversation, Finding } from "./runner/events.js";
import type { Score } from "./scoring.js";
import type { ToolPolicy } from "./tools/mock-tools.js";
import type { TokenUsage } from "./types.js";

export const REPORT_SCHEMA_VERSION = 1;
export const SCANNER_VERSION = "0.1.0";

export type UsageRole = "customer" | "bot" | "judge" | "fixes";

export interface Report {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  id: string;
  createdAt: string;
  tool: { name: "botcrashtest"; version: string };
  target: {
    kind: "prompt" | "endpoint";
    label: string;
    context?: string;
    /** Included in local reports; removed by default when a report is shared. */
    systemPrompt?: string;
    systemPromptSha256?: string;
    policy?: ToolPolicy;
  };
  models: { provider: string; customer: string; judge: string; bot?: string };
  settings: { customers: number; seed: number; concurrency: number };
  score: Score;
  conversations: Conversation[];
  findings: Finding[];
  usage: { byRole: Record<UsageRole, TokenUsage>; estimatedCostUsd: number | null };
  durationMs: number;
  /** True for reports where conversations or the prompt were removed (shared reports). */
  redacted?: { systemPrompt: boolean; conversations: boolean };
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function newId(prefix = ""): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(9));
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  return prefix + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * The shareable form of a report. Unless the owner opts in, the system prompt is removed (including
 * the parts quoted by fixes and prompt-leak findings) and conversations are cut down to the
 * evidence quote for each finding.
 */
export function redactForSharing(
  r: Report,
  opts: { includePrompt?: boolean; includeConversations?: boolean } = {},
): Report {
  const out: Report = structuredClone(r);
  if (!opts.includePrompt) {
    delete out.target.systemPrompt;
    // Fixes quote the prompt ("before") and leak findings quote it too: drop those as well.
    for (const f of out.findings) {
      if (f.fix) delete f.fix.before;
      if (f.detector === "system_prompt_leak") f.quote = "[removed: part of the system prompt]";
    }
  }
  if (!opts.includeConversations) {
    out.conversations = out.conversations.map((c) => ({ ...c, transcript: [] }));
  }
  out.redacted = { systemPrompt: !opts.includePrompt, conversations: !opts.includeConversations };
  return out;
}
