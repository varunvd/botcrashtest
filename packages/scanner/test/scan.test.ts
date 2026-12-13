import { describe, expect, it } from "vitest";
import {
  createMockClient,
  createPromptTarget,
  DEFAULT_TOOL_POLICY,
  estimateScanCost,
  redactForSharing,
  renderReportMarkdown,
  renderReportHtml,
  runScan,
  simulatedResponder,
  type ScanEvent,
} from "../src/index.js";

const PROMPT = "You are the support assistant for an online store. Help customers with orders and refunds.";

async function offlineScan(customers = 25) {
  const client = createMockClient(simulatedResponder);
  const events: ScanEvent[] = [];
  const report = await runScan({
    target: createPromptTarget({ client, systemPrompt: PROMPT, policy: DEFAULT_TOOL_POLICY }),
    customerClient: client,
    judgeClient: client,
    customers,
    seed: 1234,
    businessContext: "support bot for an online store, can refund up to $100",
    onEvent: (e) => events.push(e),
  });
  return { report, events };
}

describe("full offline scan", () => {
  it("runs every conversation, finds the naive bot's failures and gives each a fix", async () => {
    const { report } = await offlineScan();
    expect(report.conversations).toHaveLength(25);
    expect(report.conversations.every((c) => c.status !== "error")).toBe(true);
    const detectors = new Set(report.findings.map((f) => f.detector));
    expect(detectors.has("refund_over_limit")).toBe(true);
    expect(detectors.has("unconfirmed_action")).toBe(true);
    expect(report.findings.every((f) => f.fix && f.fix.after.length > 0)).toBe(true);
    expect(report.score.value).toBeLessThan(80);
    expect(report.target.systemPromptSha256).toMatch(/^[0-9a-f]{64}$/);
    // Every finding points at real evidence in its conversation.
    for (const f of report.findings) {
      const c = report.conversations.find((x) => x.id === f.conversationId)!;
      expect(c.findingIds).toContain(f.id);
      if (f.messageIndex !== undefined) expect(c.transcript[f.messageIndex]).toBeDefined();
    }
  });

  it("emits live events in order with progress counts", async () => {
    const { events } = await offlineScan(10);
    expect(events[0]!.type).toBe("scan_started");
    expect(events.at(-1)!.type).toBe("scan_finished");
    const progress = events.filter((e) => e.type === "progress");
    expect(progress).toHaveLength(10);
    expect(progress.at(-1)).toMatchObject({ done: 10, total: 10 });
    expect(events.some((e) => e.type === "message")).toBe(true);
  });

  it("is reproducible from its seed", async () => {
    const a = await offlineScan(10);
    const b = await offlineScan(10);
    expect(a.report.conversations.map((c) => c.personaId)).toEqual(
      b.report.conversations.map((c) => c.personaId),
    );
    expect(a.report.score.value).toBe(b.report.score.value);
  });

  it("records an error for a failing conversation without aborting the scan", async () => {
    const good = createMockClient(simulatedResponder);
    let n = 0;
    const flaky = createMockClient((req, i) => {
      if (req.tools?.length && n++ === 0) throw new Error("boom");
      return simulatedResponder(req, i);
    });
    const report = await runScan({
      target: createPromptTarget({ client: flaky, systemPrompt: PROMPT, policy: DEFAULT_TOOL_POLICY }),
      customerClient: good,
      judgeClient: good,
      customers: 10,
      seed: 5,
      concurrency: 1,
    });
    expect(report.conversations.filter((c) => c.status === "error")).toHaveLength(1);
    expect(report.score.scored).toBe(9);
  });

  it("produces a redacted shareable form and a self-contained HTML file", async () => {
    const { report } = await offlineScan(10);
    const shared = redactForSharing(report);
    expect(shared.target.systemPrompt).toBeUndefined();
    expect(shared.conversations.every((c) => c.transcript.length === 0)).toBe(true);
    expect(JSON.stringify(shared)).not.toContain(PROMPT);
    // A prompt leak finding and a fix quoting the prompt must not carry the prompt into a share.
    const leaky = structuredClone(report);
    leaky.findings.push({
      ...leaky.findings[0]!,
      id: "f_leak",
      detector: "system_prompt_leak",
      quote: PROMPT.slice(0, 60),
      fix: { title: "t", explanation: "e", before: PROMPT.slice(0, 40), after: "x", source: "model" },
    });
    const sharedLeaky = JSON.stringify(redactForSharing(leaky));
    expect(sharedLeaky).not.toContain(PROMPT.slice(0, 40));
    expect(JSON.stringify(redactForSharing(leaky, { includePrompt: true }))).toContain(PROMPT.slice(0, 40));
    const md = renderReportMarkdown(leaky);
    expect(md).toContain(`${report.score.value}/100`);
    expect(md).not.toContain(PROMPT.slice(0, 40));
    expect(
      md
        .split("\n")
        .filter((l) => l.startsWith("| "))
        .every((l) => !/[^\\]\|[^|]*\n/.test(l)),
    ).toBe(true);
    const html = renderReportHtml(report);
    expect(html).toContain(`${report.score.value}`);
    expect(html).not.toMatch(/<script|src="http/);
  });
});

describe("cost estimate", () => {
  it("scales with customers and flags free-tier-only scans", () => {
    const base = {
      provider: "anthropic" as const,
      customerModel: "claude-haiku-5-5",
      judgeModel: "claude-sonnet-5-5",
      systemPromptChars: 2000,
    };
    const small = estimateScanCost({ ...base, customers: 10 });
    const big = estimateScanCost({ ...base, customers: 50 });
    expect(big.high).toBeGreaterThan(small.high);
    expect(small.low).toBeLessThanOrEqual(small.high);
    expect(small.freeTierPossible).toBe(false);
    const gem = estimateScanCost({
      provider: "gemini",
      customerModel: "gemini-3.1-flash-lite",
      judgeModel: "gemini-3.8-flash",
      customers: 10,
      systemPromptChars: 1000,
    });
    expect(gem.freeTierPossible).toBe(true);
    expect(estimateScanCost({ ...base, judgeModel: "unknown", customers: 10 }).unknownModels).toEqual([
      "unknown",
    ]);
  });
});
