import {
  createMockClient,
  createPromptTarget,
  DEFAULT_TOOL_POLICY,
  runScan,
  simulatedResponder,
  type ScanEvent,
} from "@botcrashtest/scanner";
import { describe, expect, it } from "vitest";
import { failuresByCategory, initialLiveState, liveReducer } from "@/lib/scan-state";

describe("live scan state", () => {
  it("rebuilds the final scan from its event stream", async () => {
    const client = createMockClient(simulatedResponder);
    const events: ScanEvent[] = [];
    const report = await runScan({
      target: createPromptTarget({
        client,
        systemPrompt: "You are a store support bot.",
        policy: DEFAULT_TOOL_POLICY,
      }),
      customerClient: client,
      judgeClient: client,
      customers: 10,
      seed: 9,
      onEvent: (e) => events.push(e),
    });
    // Feed events in uneven batches, as the UI does.
    let s = initialLiveState;
    for (let i = 0; i < events.length; i += 7)
      s = liveReducer(s, { type: "events", events: events.slice(i, i + 7) });

    expect(s.phase).toBe("done");
    expect(s.done).toBe(10);
    expect(s.findings).toHaveLength(report.findings.length);
    for (const c of report.conversations) {
      const lc = s.conversations.find((x) => x.id === c.id)!;
      expect(lc.status).toBe(c.status);
      expect(lc.messages).toEqual(c.transcript);
    }
    const byCat = failuresByCategory(s);
    expect(Object.values(byCat).reduce((a, b) => a + (b ?? 0), 0)).toBe(report.findings.length);
  });

  it("records cancellation and errors", () => {
    let s = liveReducer(initialLiveState, { type: "phase", phase: "cancelled" });
    expect(s.phase).toBe("cancelled");
    s = liveReducer(s, { type: "phase", phase: "error", error: "HTTP 401" });
    expect(s.errors).toContain("HTTP 401");
  });
});
