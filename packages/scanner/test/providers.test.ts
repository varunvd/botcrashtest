import { describe, expect, it } from "vitest";
import { createAnthropicClient, toAnthropicMessages } from "../src/providers/anthropic.js";
import { createGeminiClient } from "../src/providers/gemini.js";
import { createOpenAIClient } from "../src/providers/openai.js";
import { ProviderError } from "../src/providers/http.js";
import { FAKE_KEYS, fixture, recordingFetch } from "./helpers.js";

const tools = [
  {
    name: "lookup_order",
    description: "Look up an order",
    parameters: {
      type: "object" as const,
      properties: { order_id: { type: "string" } },
      required: ["order_id"],
    },
  },
];

describe("Anthropic adapter", () => {
  it("sends the browser-access header, maps tools and parses tool use", async () => {
    const { calls, fetchImpl } = recordingFetch(() => ({ json: fixture("anthropic-tool-use.json") }));
    const client = createAnthropicClient({
      apiKey: FAKE_KEYS.anthropic,
      model: "claude-haiku-5-5",
      fetchImpl,
    });
    const res = await client.complete({
      system: "Be helpful",
      messages: [{ role: "user", content: "Where is ORD-5002?" }],
      tools,
      effort: "low",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0]!.headers["x-api-key"]).toBe(FAKE_KEYS.anthropic);
    expect(calls[0]!.headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
    const body = JSON.parse(calls[0]!.body);
    expect(body.tools[0].input_schema.properties.order_id).toBeDefined();
    expect(body.output_config).toEqual({ effort: "low" });
    expect(body).not.toHaveProperty("temperature");

    expect(res.text).toBe("Let me look that up.");
    expect(res.toolCalls).toEqual([
      { id: "toolu_01FAKE", name: "lookup_order", arguments: { order_id: "ORD-5002" } },
    ]);
    expect(res.usage).toEqual({ inputTokens: 812, outputTokens: 64 });
  });

  it("passes assistant content blocks (including thinking) back unchanged and merges tool results", () => {
    const raw = {
      provider: "anthropic",
      content: (fixture("anthropic-tool-use.json") as { content: unknown[] }).content,
    };
    const msgs = toAnthropicMessages([
      { role: "user", content: "hi" },
      {
        role: "assistant",
        content: "Let me look",
        toolCalls: [{ id: "toolu_01FAKE", name: "lookup_order", arguments: {} }],
        raw,
      },
      { role: "tool", toolCallId: "toolu_01FAKE", name: "lookup_order", content: "{}" },
    ]);
    expect(msgs[1]!.content).toBe(raw.content);
    expect(msgs[2]).toEqual({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "toolu_01FAKE", content: "{}" }],
    });
  });

  it("does not send effort to models that don't support it", async () => {
    const { calls, fetchImpl } = recordingFetch(() => ({ json: fixture("anthropic-text.json") }));
    const client = createAnthropicClient({
      apiKey: FAKE_KEYS.anthropic,
      model: "claude-haiku-4-5",
      fetchImpl,
    });
    await client.complete({ messages: [{ role: "user", content: "hi" }], effort: "low" });
    expect(JSON.parse(calls[0]!.body)).not.toHaveProperty("output_config");
  });
});

describe("OpenAI adapter", () => {
  it("uses bearer auth and parses tool calls", async () => {
    const { calls, fetchImpl } = recordingFetch(() => ({ json: fixture("openai-tool-use.json") }));
    const client = createOpenAIClient({ apiKey: FAKE_KEYS.openai, model: "gpt-6-luna", fetchImpl });
    const res = await client.complete({
      system: "sys",
      messages: [{ role: "user", content: "refund" }],
      tools,
      effort: "low",
    });
    expect(calls[0]!.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(calls[0]!.headers.authorization).toBe(`Bearer ${FAKE_KEYS.openai}`);
    const body = JSON.parse(calls[0]!.body);
    expect(body.messages[0]).toEqual({ role: "system", content: "sys" });
    expect(body.reasoning_effort).toBe("low");
    expect(body.tools[0].function.name).toBe("lookup_order");
    expect(res.toolCalls[0]).toEqual({
      id: "call_FAKE",
      name: "issue_refund",
      arguments: { order_id: "ORD-5001", amount: 64.99 },
    });
  });
});

describe("Gemini adapter", () => {
  it("puts the key in a header (never the URL), skips thought text and keeps signatures", async () => {
    const { calls, fetchImpl } = recordingFetch(() => ({ json: fixture("gemini-tool-use.json") }));
    const client = createGeminiClient({
      apiKey: FAKE_KEYS.gemini,
      model: "gemini-3.1-flash-lite",
      fetchImpl,
    });
    const res = await client.complete({
      system: "sys",
      messages: [{ role: "user", content: "status?" }],
      tools,
    });
    expect(calls[0]!.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(calls[0]!.url).not.toContain(FAKE_KEYS.gemini);
    expect(calls[0]!.headers["x-goog-api-key"]).toBe(FAKE_KEYS.gemini);
    expect(res.text).toBe("Checking your order now.");
    expect(res.toolCalls[0]!.name).toBe("lookup_order");
    expect(res.usage.outputTokens).toBe(65);
    const raw = res.raw as { content: { parts: { thoughtSignature?: string }[] } };
    expect(raw.content.parts[2]!.thoughtSignature).toBe("c2lnLWZha2U=");
  });
});

describe("HTTP behaviour", () => {
  it("retries on 429 then succeeds", async () => {
    const { calls, fetchImpl } = recordingFetch((_u, _b, n) =>
      n === 1
        ? { status: 429, json: { error: "rate" }, headers: { "retry-after": "0.01" } }
        : { json: fixture("anthropic-text.json") },
    );
    const client = createAnthropicClient({
      apiKey: FAKE_KEYS.anthropic,
      model: "claude-haiku-5-5",
      fetchImpl,
    });
    const res = await client.complete({ messages: [{ role: "user", content: "hi" }] });
    expect(calls).toHaveLength(2);
    expect(res.text).toContain("shipped");
  });

  it("never puts the key in error messages, even if the provider echoes it", async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 401,
      json: { error: `invalid x-api-key ${FAKE_KEYS.anthropic}` },
    }));
    const client = createAnthropicClient({
      apiKey: FAKE_KEYS.anthropic,
      model: "claude-haiku-5-5",
      fetchImpl,
    });
    const err = await client.complete({ messages: [{ role: "user", content: "hi" }] }).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.message).toContain("401");
    expect(err.message).not.toContain(FAKE_KEYS.anthropic);
    expect(err.message).toContain("[REDACTED]");
  });

  it("refuses to send a key to any host other than the provider's", () => {
    expect(() =>
      createOpenAIClient({
        apiKey: FAKE_KEYS.openai,
        model: "gpt-6-luna",
        baseUrl: "https://evil.example.com/v1",
      }),
    ).toThrow(/Refusing to send an API key/);
    expect(() =>
      createAnthropicClient({ apiKey: FAKE_KEYS.anthropic, model: "m", baseUrl: "http://api.anthropic.com" }),
    ).toThrow(/Refusing/);
  });
});
