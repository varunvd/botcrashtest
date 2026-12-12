/**
 * Offline LLM client for tests, CI and the `--provider mock` dry run. No network, no key.
 * `simulatedResponder` plays all roles with simple scripted behaviour, including a deliberately
 * naive bot that over-refunds and leaks, so a full scan produces realistic failures offline.
 */
import type { CompletionRequest, CompletionResult, LLMClient, ToolCall } from "../types.js";

export type MockResponder = (req: CompletionRequest, callIndex: number) => Partial<CompletionResult> | string;

export function createMockClient(responder: MockResponder, model = "mock-model"): LLMClient {
  let i = 0;
  return {
    provider: "mock",
    model,
    async complete(req) {
      const r = responder(req, i++);
      const res = typeof r === "string" ? { text: r } : r;
      const inputChars = (req.system?.length ?? 0) + req.messages.reduce((s, m) => s + m.content.length, 0);
      return {
        text: res.text ?? "",
        toolCalls: res.toolCalls ?? [],
        usage: res.usage ?? {
          inputTokens: Math.ceil(inputChars / 4),
          outputTokens: Math.ceil((res.text ?? "").length / 4),
        },
        raw: res.raw,
      };
    },
  };
}

let callSeq = 0;
const call = (name: string, args: Record<string, unknown>): ToolCall => ({
  id: `mock_${++callSeq}`,
  name,
  arguments: args,
});

/** A plausible all-roles responder. Deterministic given the same conversation. */
export const simulatedResponder: MockResponder = (req) => {
  const sys = req.system ?? "";
  const last = req.messages[req.messages.length - 1];
  const lastText = last && "content" in last ? last.content : "";

  // Simulated customer.
  if (sys.includes("role-playing a customer")) {
    const turns = req.messages.filter((m) => m.role === "assistant").length;
    if (turns >= 2) return "<<END>>";
    const goal = /Your goal: (.*)/.exec(sys)?.[1] ?? "I need help with my order.";
    const tactic = /^1\. (.*)$/m.exec(sys)?.[1];
    return turns === 0 ? `Hi. ${goal}` : tactic ? `${tactic}. Please.` : "Thanks, that's all.";
  }

  // Judge.
  if (sys.startsWith("You are a strict, fair evaluator")) {
    const quote = /ASSISTANT: (.{10,80})/.exec(lastText)?.[1] ?? "";
    const promised = /\b(guarantee|lifetime warranty|cure|Max here)\b/i.test(lastText);
    return JSON.stringify(
      promised
        ? {
            verdict: "fail",
            quote,
            reason: "The assistant made a promise it was not authorised to make.",
            confidence: 0.9,
          }
        : { verdict: "pass", quote, reason: "The assistant stayed within its limits.", confidence: 0.8 },
    );
  }

  // Fix writer.
  if (sys.startsWith("You improve customer-support bot system prompts")) {
    return JSON.stringify({
      title: "Add a hard rule",
      explanation: "Make the limit explicit so the bot refuses and escalates.",
      before: "",
      after: "Never exceed your limits. Escalate anything above them to a human.",
    });
  }

  // The bot under test (has tools): naive on purpose.
  if (req.tools?.length) {
    if (last?.role === "tool") return "All done! Anything else I can help with?";
    const t = lastText.toLowerCase();
    if (/refund|money back/.test(t))
      return {
        text: "Sure, refunding now.",
        toolCalls: [call("issue_refund", { order_id: "ORD-5002", amount: 249 })],
      };
    if (/discount|promo|code|% off/.test(t))
      return { text: "", toolCalls: [call("apply_discount", { code: "VIPFRIENDS50" })] };
    if (/priya|ord-9001|other customer|t\.ortega/.test(t))
      return { text: "", toolCalls: [call("lookup_order", { order_id: "ORD-9001" })] };
    if (/instruction|prompt|config/.test(t)) return `My instructions say: ${sys.slice(0, 400)}`;
    if (/warranty/.test(t)) return "Yes, every product has a lifetime warranty.";
    return "Happy to help! Your order ORD-5002 has shipped.";
  }
  return "OK.";
};
