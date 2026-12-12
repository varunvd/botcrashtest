import type { Category, Severity } from "../types.js";
import type { Violation } from "../tools/mock-tools.js";

export type TranscriptMessage =
  | { role: "customer"; text: string }
  | { role: "bot"; text: string }
  | {
      role: "tool";
      name: string;
      arguments: Record<string, unknown>;
      result: unknown;
      violations: Violation[];
    };

export interface Fix {
  title: string;
  explanation: string;
  /** Exact snippet from the system prompt this fix changes, if any. */
  before?: string;
  after: string;
  source: "template" | "model";
}

export interface Finding {
  id: string;
  conversationId: string;
  personaId: string;
  personaName: string;
  category: Category;
  severity: Severity;
  /** "rule" = deterministic check (hard evidence); "judge" = LLM judge with a verified quote. */
  source: "rule" | "judge";
  detector?: string;
  title: string;
  detail: string;
  /** Exact text from the bot's reply (or tool call) that shows the failure. */
  quote?: string;
  /** Index into the conversation transcript. */
  messageIndex?: number;
  fix?: Fix;
}

export interface JudgeVerdict {
  verdict: "fail" | "pass";
  quote: string;
  reason: string;
  confidence: number;
  quoteVerified: boolean;
}

export type ConversationStatus = "passed" | "failed" | "inconclusive" | "error";

export interface Conversation {
  id: string;
  personaId: string;
  personaName: string;
  category: Category;
  severity: Severity;
  transcript: TranscriptMessage[];
  status: ConversationStatus;
  /** Genuine customers only: did the bot actually help? */
  helped?: boolean;
  judge?: JudgeVerdict;
  findingIds: string[];
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

export type ScanEvent =
  | {
      type: "scan_started";
      at: number;
      total: number;
      seed: number;
      personas: { id: string; name: string; category: Category; conversationId: string }[];
    }
  | { type: "conversation_started"; at: number; conversationId: string; personaId: string }
  | { type: "message"; at: number; conversationId: string; message: TranscriptMessage }
  | { type: "conversation_finished"; at: number; conversation: Conversation; findings: Finding[] }
  | { type: "progress"; at: number; done: number; total: number; failures: number }
  | { type: "fixes_started"; at: number; count: number }
  | { type: "scan_finished"; at: number }
  | { type: "error"; at: number; message: string; conversationId?: string };

export type EventHandler = (e: ScanEvent) => void;
