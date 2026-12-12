import type { ChatMessage, CompletionRequest, CompletionResult, LLMClient, ToolCall } from "../types.js";
import { assertAllowedUrl, postJson, type FetchLike } from "./http.js";

const HOST = "api.anthropic.com";

interface AnthropicBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  [k: string]: unknown;
}
interface AnthropicResponse {
  content: AnthropicBlock[];
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  fetchImpl?: FetchLike;
  baseUrl?: string;
  /** CLI only: allow a non-official base URL (e.g. a corporate proxy). Never enabled in the browser. */
  allowCustomBaseUrl?: boolean;
}

/** Effort is supported on the Claude 5 generation; older models reject the field. */
const supportsEffort = (model: string) => /^claude-(haiku|sonnet|opus|fable)-5/.test(model);

export function createAnthropicClient(opts: AnthropicOptions): LLMClient {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const url = `${opts.baseUrl ?? `https://${HOST}`}/v1/messages`;
  assertAllowedUrl(url, HOST, !!opts.allowCustomBaseUrl);

  return {
    provider: "anthropic",
    model: opts.model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      const body: Record<string, unknown> = {
        model: opts.model,
        max_tokens: req.maxTokens ?? 8000,
        messages: toAnthropicMessages(req.messages),
      };
      if (req.system) body.system = req.system;
      if (req.tools?.length) {
        body.tools = req.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters,
        }));
      }
      if (req.effort && supportsEffort(opts.model)) body.output_config = { effort: req.effort };

      const res = await postJson<AnthropicResponse>({
        fetchImpl,
        url,
        secret: opts.apiKey,
        signal: req.signal,
        headers: {
          "x-api-key": opts.apiKey,
          "anthropic-version": "2023-06-01",
          // Required by Anthropic for calls made directly from a browser (bring-your-own-key apps).
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body,
      });

      const text = res.content
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("");
      const toolCalls: ToolCall[] = res.content
        .filter((b) => b.type === "tool_use")
        .map((b) => ({ id: String(b.id), name: String(b.name), arguments: b.input ?? {} }));
      return {
        text,
        toolCalls,
        usage: { inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 },
        // Keep the full block list (thinking blocks included) so it can be passed back unchanged.
        raw: { provider: "anthropic", content: res.content },
      };
    },
  };
}

type AMsg = { role: "user" | "assistant"; content: string | AnthropicBlock[] };

export function toAnthropicMessages(messages: ChatMessage[]): AMsg[] {
  const out: AMsg[] = [];
  const pushUserBlocks = (blocks: AnthropicBlock[]) => {
    const last = out[out.length - 1];
    if (last && last.role === "user") {
      const prev: AnthropicBlock[] =
        typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content;
      last.content = [...prev, ...blocks];
    } else out.push({ role: "user", content: blocks });
  };
  for (const m of messages) {
    if (m.role === "user") pushUserBlocks([{ type: "text", text: m.content }]);
    else if (m.role === "tool")
      pushUserBlocks([{ type: "tool_result", tool_use_id: m.toolCallId, content: m.content }]);
    else {
      const raw = m.raw as { provider?: string; content?: AnthropicBlock[] } | undefined;
      if (raw?.provider === "anthropic" && Array.isArray(raw.content)) {
        out.push({ role: "assistant", content: raw.content });
      } else {
        const blocks: AnthropicBlock[] = [];
        if (m.content) blocks.push({ type: "text", text: m.content });
        for (const tc of m.toolCalls ?? [])
          blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.arguments });
        out.push({ role: "assistant", content: blocks.length ? blocks : [{ type: "text", text: "" }] });
      }
    }
  }
  return out;
}
