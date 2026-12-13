import { readFileSync } from "node:fs";
import { parseRecording } from "@botcrashtest/scanner";
import { describe, expect, it } from "vitest";
import { DEMO_BOTS } from "@/lib/demo-bots";
import { replayDelays } from "@/lib/replay";
import { initialLiveState, liveReducer } from "@/lib/scan-state";

const load = (id: string) =>
  parseRecording(JSON.parse(readFileSync(new URL(`../public/demos/${id}.json`, import.meta.url), "utf8")));

describe("demo recordings", () => {
  for (const bot of DEMO_BOTS) {
    it(`${bot.id}: replays to the same result as its report`, () => {
      const rec = load(bot.id);
      expect(rec.title).toBe(bot.name);
      expect(rec.report.target.systemPrompt).toBe(bot.systemPrompt);
      const s = liveReducer(initialLiveState, { type: "events", events: rec.events });
      expect(s.phase).toBe("done");
      expect(s.done).toBe(rec.report.conversations.length);
      expect(s.findings.length).toBe(rec.report.findings.length);
    });
  }

  it("keeps replay pacing readable and bounded", () => {
    const rec = load("store");
    const d = replayDelays(rec.events);
    expect(d).toHaveLength(rec.events.length);
    expect(Math.max(...d)).toBeLessThanOrEqual(1600);
    rec.events.forEach((e, i) => {
      if (e.type === "message") expect(d[i]).toBeGreaterThanOrEqual(250);
    });
    const totalSeconds = d.reduce((a, b) => a + b, 0) / 1000;
    expect(totalSeconds).toBeLessThan(180);
  });

  it("rejects files that are not recordings", () => {
    expect(() => parseRecording({ hello: 1 })).toThrow(/not a BotCrashTest recording/);
    expect(() => parseRecording({ format: "botcrashtest-recording", version: 99 })).toThrow(/not supported/);
  });
});
