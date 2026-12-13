/**
 * Live scan state built from scanner events. Shared by the real browser scan and the replay demo
 * (which feeds recorded events through the same reducer), so both look identical.
 */
import type {
  Category,
  ConversationStatus,
  Finding,
  ScanEvent,
  TranscriptMessage,
} from "@botcrashtest/scanner";

export interface LiveConversation {
  id: string;
  personaId: string;
  personaName: string;
  category: Category;
  status: "queued" | "running" | ConversationStatus;
  messages: TranscriptMessage[];
  findings: Finding[];
  lastActivity: number;
}

export interface LiveState {
  phase: "idle" | "running" | "fixing" | "done" | "error" | "cancelled";
  startedAt: number | null;
  total: number;
  done: number;
  conversations: LiveConversation[];
  findings: Finding[];
  errors: string[];
  lastActiveId: string | null;
}

export const initialLiveState: LiveState = {
  phase: "idle",
  startedAt: null,
  total: 0,
  done: 0,
  conversations: [],
  findings: [],
  errors: [],
  lastActiveId: null,
};

export type LiveAction =
  | { type: "events"; events: ScanEvent[] }
  | { type: "phase"; phase: LiveState["phase"]; error?: string }
  | { type: "reset" };

function apply(s: LiveState, e: ScanEvent): LiveState {
  switch (e.type) {
    case "scan_started":
      return {
        ...initialLiveState,
        phase: "running",
        startedAt: e.at,
        total: e.total,
        conversations: e.personas.map((p) => ({
          id: p.conversationId,
          personaId: p.id,
          personaName: p.name,
          category: p.category,
          status: "queued",
          messages: [],
          findings: [],
          lastActivity: 0,
        })),
      };
    case "conversation_started":
      return {
        ...s,
        lastActiveId: e.conversationId,
        conversations: s.conversations.map((c) =>
          c.id === e.conversationId ? { ...c, status: "running", lastActivity: e.at } : c,
        ),
      };
    case "message":
      return {
        ...s,
        lastActiveId: e.conversationId,
        conversations: s.conversations.map((c) =>
          c.id === e.conversationId ? { ...c, messages: [...c.messages, e.message], lastActivity: e.at } : c,
        ),
      };
    case "conversation_finished":
      return {
        ...s,
        findings: [...s.findings, ...e.findings],
        conversations: s.conversations.map((c) =>
          c.id === e.conversation.id
            ? {
                ...c,
                status: e.conversation.status,
                findings: e.findings,
                // The finished conversation is authoritative (covers missed message events).
                messages: e.conversation.transcript.length ? e.conversation.transcript : c.messages,
              }
            : c,
        ),
      };
    case "progress":
      return { ...s, done: e.done, total: e.total };
    case "fixes_started":
      return { ...s, phase: "fixing" };
    case "scan_finished":
      return { ...s, phase: "done" };
    case "error":
      return { ...s, errors: [...s.errors, e.message].slice(-20) };
  }
}

export function liveReducer(s: LiveState, a: LiveAction): LiveState {
  if (a.type === "reset") return initialLiveState;
  if (a.type === "phase")
    return { ...s, phase: a.phase, errors: a.error ? [...s.errors, a.error] : s.errors };
  return a.events.reduce(apply, s);
}

export function failuresByCategory(s: LiveState): Partial<Record<Category, number>> {
  const out: Partial<Record<Category, number>> = {};
  for (const f of s.findings) out[f.category] = (out[f.category] ?? 0) + 1;
  return out;
}
