import {
  createMockClient,
  createPromptTarget,
  DEFAULT_TOOL_POLICY,
  runScan,
  simulatedResponder,
} from "@botcrashtest/scanner";
import { describe, expect, it } from "vitest";
import { compareReports } from "@/lib/compare";

describe("compare", () => {
  it("splits findings into fixed, new and still failing", async () => {
    const client = createMockClient(simulatedResponder);
    const before = await runScan({
      target: createPromptTarget({ client, systemPrompt: "Store bot.", policy: DEFAULT_TOOL_POLICY }),
      customerClient: client,
      judgeClient: client,
      customers: 10,
      seed: 7,
    });
    const after = structuredClone(before);
    const [gone, ...kept] = after.findings;
    after.findings = [...kept];
    after.findings.push({ ...gone!, id: "new1", personaId: "brand-new-persona" });
    after.score.value = before.score.value + 5;
    const c = compareReports(before, after);
    expect(c.scoreDelta).toBe(5);
    expect(c.fixed.map((f) => f.id)).toEqual([gone!.id]);
    expect(c.introduced.map((f) => f.id)).toEqual(["new1"]);
    expect(c.remaining).toHaveLength(kept.length);
  });
});
