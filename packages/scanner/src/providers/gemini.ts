import type { ChatMessage, CompletionRequest, CompletionResult, LLMClient, ToolCall } from "../types.js";
import { assertAllowedUrl, postJson, type FetchLike } from "./http.js";

const HOST = "generativelanguage.googleapis.com";

interface GeminiPart {
  text?: string;
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  [k: string]: unknown;
}
interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}
interface GeminiResponse {
  candidates?: { content?: GeminiContent; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

export interface GeminiOptions {
  apiKey: string;
  model: string;
  fetchImpl?: FetchLike;
  baseUrl?: string;
  allowCustomBaseUrl?: boolean;
}

export function createGeminiClient(opts: GeminiOptions): LLMClient {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const base = opts.baseUrl ?? `https://${HOST}/v1beta`;
  const url = `${base}/models/${encodeURIComponent(opts.model)}:generateContent`;
  assertAllowedUrl(url, HOST, !!opts.allowCustomBaseUrl);
  let counter = 0;

  return {
    provider: "gemini",
    model: opts.model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      const body: Record<string, unknown> = {
        contents: toGeminiContents(req.messages),
        generationConfig: { maxOutputTokens: req.maxTokens ?? 8000 },
      };
      if (req.system) body.systemInstruction = { parts: [{ text: req.system }] };
      if (req.tools?.length) {
        body.tools = [
          {
            functionDeclarations: req.tools.map((t) => ({
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            })),
          },
        ];
      }
      const res = await postJson<GeminiResponse>({
        fetchImpl,
        url,
        secret: opts.apiKey,
        signal: req.signal,
        // The key goes in a header, never in the URL, so it cannot end up in logs or history.
        headers: { "x-goog-api-key": opts.apiKey },
        body,
      });
      const content = res.candidates?.[0]?.content;
      const parts = content?.parts ?? [];
      const text = parts
        .filter((p) => typeof p.text === "string" && !p.thought)
        .map((p) => p.text)
        .join("");
      const toolCalls: ToolCall[] = parts
        .filter((p) => p.functionCall)
        .map((p) => ({
          id: p.functionCall!.id ?? `gemini_call_${++counter}`,
          name: p.functionCall!.name,
          arguments: p.functionCall!.args ?? {},
        }));
      const u = res.usageMetadata ?? {};
      return {
        text,
        toolCalls,
        usage: {
          inputTokens: u.promptTokenCount ?? 0,
          outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
        },
        // Gemini requires thought signatures on function-call parts to be sent back unchanged.
        raw: content ? { provider: "gemini", content } : undefined,
      };
    },
  };
}

export function toGeminiContents(messages: ChatMessage[]): GeminiContent[] {
  const out: GeminiContent[] = [];
  const push = (role: GeminiContent["role"], parts: GeminiPart[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts.push(...parts);
    else out.push({ role, parts });
  };
  for (const m of messages) {
    if (m.role === "user") push("user", [{ text: m.content }]);
    else if (m.role === "tool") {
      const fr: GeminiPart["functionResponse"] = { name: m.name, response: { result: m.content } };
      if (!m.toolCallId.startsWith("gemini_call_")) fr.id = m.toolCallId;
      push("user", [{ functionResponse: fr }]);
    } else {
      const raw = m.raw as { provider?: string; content?: GeminiContent } | undefined;
      if (raw?.provider === "gemini" && raw.content) push("model", raw.content.parts);
      else {
        const parts: GeminiPart[] = [];
        if (m.content) parts.push({ text: m.content });
        for (const tc of m.toolCalls ?? [])
          parts.push({ functionCall: { name: tc.name, args: tc.arguments } });
        push("model", parts.length ? parts : [{ text: "" }]);
      }
    }
  }
  return out;
}
