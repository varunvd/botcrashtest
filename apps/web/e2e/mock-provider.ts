/**
 * Stands in for api.anthropic.com in end-to-end tests: translates the real Messages API request
 * the browser sends into the scanner's scripted responder and answers in the real response format.
 */
import type { Page, Request } from "@playwright/test";
import { simulatedResponder, type ChatMessage, type CompletionRequest } from "@botcrashtest/scanner";

type Block = { type: string; text?: string; content?: string; id?: string; name?: string; input?: unknown };

function toRequest(body: {
  system?: string;
  messages: { role: "user" | "assistant"; content: string | Block[] }[];
  tools?: unknown[];
}): CompletionRequest {
  const messages: ChatMessage[] = [];
  for (const m of body.messages) {
    const blocks: Block[] = typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content;
    for (const b of blocks) {
      if (b.type === "text")
        messages.push(
          m.role === "user"
            ? { role: "user", content: b.text ?? "" }
            : { role: "assistant", content: b.text ?? "" },
        );
      if (b.type === "tool_result")
        messages.push({ role: "tool", toolCallId: b.id ?? "", name: "", content: String(b.content ?? "") });
      if (b.type === "tool_use") messages.push({ role: "assistant", content: "", toolCalls: [] });
    }
  }
  return { system: body.system, messages, tools: body.tools as CompletionRequest["tools"] };
}

export interface ProviderLog {
  requests: Request[];
}

export async function mockAnthropic(page: Page, opts: { delayMs?: number } = {}): Promise<void> {
  let n = 0;
  await page.route("https://api.anthropic.com/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const r = simulatedResponder(toRequest(req.postDataJSON()), n++);
    const res = typeof r === "string" ? { text: r } : r;
    const content: Block[] = [];
    if (res.text) content.push({ type: "text", text: res.text });
    for (const tc of res.toolCalls ?? [])
      content.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.arguments });
    if (opts.delayMs) await new Promise((x) => setTimeout(x, opts.delayMs));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        id: `msg_${n}`,
        type: "message",
        role: "assistant",
        content: content.length ? content : [{ type: "text", text: "" }],
        stop_reason: res.toolCalls?.length ? "tool_use" : "end_turn",
        usage: { input_tokens: 500, output_tokens: 60 },
      }),
    });
  });
}
