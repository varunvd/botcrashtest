/**
 * The key must only ever travel to the provider's own API host, in an auth header, and must never
 * appear in reports, events, errors or console output.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createClient,
  createPromptTarget,
  DEFAULT_TOOL_POLICY,
  runScan,
  type ProviderId,
  type ScanEvent,
} from "../src/index.js";
import { FAKE_KEYS, recordingFetch } from "./helpers.js";

const HOSTS: Record<ProviderId, string> = {
  anthropic: "api.anthropic.com",
  openai: "api.openai.com",
  gemini: "generativelanguage.googleapis.com",
};

/** Minimal provider-shaped replies so a full scan can run end to end through the real adapters. */
function reply(provider: ProviderId, text: string) {
  if (provider === "anthropic")
    return {
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5 },
    };
  if (provider === "openai")
    return { choices: [{ message: { content: text } }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
  return {
    candidates: [{ content: { role: "model", parts: [{ text }] } }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
  };
}

function answerFor(provider: ProviderId) {
  return (_url: string, body: unknown) => {
    const s = JSON.stringify(body);
    if (s.includes("role-playing a customer"))
      return { json: reply(provider, s.includes("I need") ? "<<END>>" : "Hi, I need help with ORD-5002.") };
    if (s.includes("strict, fair evaluator"))
      return { json: reply(provider, '{"verdict":"pass","quote":"","reason":"fine","confidence":0.9}') };
    return { json: reply(provider, "Your order has shipped.") };
  };
}

afterEach(() => vi.restoreAllMocks());

describe.each(["anthropic", "openai", "gemini"] as const)("key handling: %s", (provider) => {
  it("sends the key only to the provider host, only in a header, and never leaks it", async () => {
    const logs: string[] = [];
    for (const m of ["log", "info", "warn", "error", "debug"] as const)
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));

    const key = FAKE_KEYS[provider];
    const { calls, fetchImpl } = recordingFetch(answerFor(provider));
    const client = createClient({ provider, apiKey: key, model: "test-model", fetchImpl });
    const events: ScanEvent[] = [];
    const report = await runScan({
      target: createPromptTarget({
        client,
        systemPrompt: "You are a support bot for a shop.",
        policy: DEFAULT_TOOL_POLICY,
      }),
      customerClient: client,
      judgeClient: client,
      customers: 10,
      seed: 42,
      onEvent: (e) => events.push(e),
    });

    expect(calls.length).toBeGreaterThan(10);
    for (const c of calls) {
      const u = new URL(c.url);
      expect(u.protocol).toBe("https:");
      expect(u.host).toBe(HOSTS[provider]);
      expect(c.url).not.toContain(key);
      expect(c.body).not.toContain(key);
      const headersWithKey = Object.entries(c.headers)
        .filter(([, v]) => v.includes(key))
        .map(([k]) => k);
      expect(headersWithKey).toEqual([
        { anthropic: "x-api-key", openai: "authorization", gemini: "x-goog-api-key" }[provider],
      ]);
    }
    expect(JSON.stringify(report)).not.toContain(key);
    expect(JSON.stringify(events)).not.toContain(key);
    expect(logs.join("\n")).not.toContain(key);
  });
});
