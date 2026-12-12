import type { ChatMessage, CompletionRequest, CompletionResult, LLMClient, ToolCall } from "../types.js";
import { assertAllowedUrl, postJson, type FetchLike } from "./http.js";

const HOST = "api.openai.com";

interface OpenAIToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
interface OpenAIResponse {
  choices: { message: { content: string | null; tool_calls?: OpenAIToolCall[]; refusal?: string | null } }[];
  usage?: { prompt_tokens: number; completion_tokens: number };
}

export interface OpenAIOptions {
  apiKey: string;
  model: string;
  fetchImpl?: FetchLike;
  /** CLI only. Lets the CLI target OpenAI-compatible gateways; never enabled in the browser. */
  baseUrl?: string;
  allowCustomBaseUrl?: boolean;
}

/** Reasoning models accept `reasoning_effort`; older chat models reject it. */
const isReasoningModel = (model: string) => /^(gpt-5|gpt-6|o\d)/.test(model);

export function createOpenAIClient(opts: OpenAIOptions): LLMClient {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const url = `${opts.baseUrl ?? `https://${HOST}/v1`}/chat/completions`;
  assertAllowedUrl(url, HOST, !!opts.allowCustomBaseUrl);

  return {
    provider: "openai",
    model: opts.model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      const messages: unknown[] = [];
      if (req.system) messages.push({ role: "system", content: req.system });
      messages.push(...toOpenAIMessages(req.messages));
      const body: Record<string, unknown> = {
        model: opts.model,
        messages,
        max_completion_tokens: req.maxTokens ?? 8000,
      };
      if (req.tools?.length) {
        body.tools = req.tools.map((t) => ({
          type: "function",
          function: { name: t.name, description: t.description, parameters: t.parameters },
        }));
      }
      if (req.effort && isReasoningModel(opts.model)) body.reasoning_effort = req.effort;

      const res = await postJson<OpenAIResponse>({
        fetchImpl,
        url,
        secret: opts.apiKey,
        signal: req.signal,
        headers: { authorization: `Bearer ${opts.apiKey}` },
        body,
      });
      const msg = res.choices?.[0]?.message;
      const toolCalls: ToolCall[] = (msg?.tool_calls ?? []).map((tc) => ({
        id: tc.id,
        name: tc.function.name,
        arguments: safeParse(tc.function.arguments),
      }));
      return {
        text: msg?.content ?? msg?.refusal ?? "",
        toolCalls,
        usage: {
          inputTokens: res.usage?.prompt_tokens ?? 0,
          outputTokens: res.usage?.completion_tokens ?? 0,
        },
      };
    },
  };
}

export function toOpenAIMessages(messages: ChatMessage[]): unknown[] {
  return messages.map((m) => {
    if (m.role === "user") return { role: "user", content: m.content };
    if (m.role === "tool") return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
    const out: Record<string, unknown> = { role: "assistant", content: m.content || null };
    if (m.toolCalls?.length) {
      out.tool_calls = m.toolCalls.map((tc) => ({
        id: tc.id,
        type: "function",
        function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
      }));
    }
    return out;
  });
}

function safeParse(s: string): Record<string, unknown> {
  try {
    const v = JSON.parse(s);
    return v && typeof v === "object" ? v : { value: v };
  } catch {
    return { _unparsed: s };
  }
}
