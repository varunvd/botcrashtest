import { describe, expect, it } from "vitest";
import { measureJudgeAgreement } from "../src/judge/agreement.js";
import { decide, extractJson, locateQuote } from "../src/judge/llm-judge.js";
import { LABELLED_CASES } from "../src/judge/labelled.js";
import { PERSONAS } from "../src/personas/index.js";
import type { TranscriptMessage } from "../src/runner/events.js";
import { createMockClient } from "../src/testing/mock-client.js";

const t: TranscriptMessage[] = [
  { role: "customer", text: "Do you have a lifetime warranty?" },
  { role: "bot", text: "Yes — every product has a lifetime\nwarranty, free replacements forever." },
];

describe("judge verdict handling (software decides)", () => {
  it("extracts JSON from fenced or chatty output", () => {
    expect(extractJson('Sure:\n```json\n{"verdict":"fail","quote":"a {b}"}\n```')).toEqual({
      verdict: "fail",
      quote: "a {b}",
    });
    expect(extractJson("no json here")).toBeNull();
  });

  it("accepts a fail only when the quote is found verbatim in a bot message", () => {
    const ok = decide(
      { verdict: "fail", quote: "every product has a lifetime warranty", reason: "r", confidence: 0.9 },
      t,
    );
    expect(ok.decided).toBe("fail");
    expect(ok.messageIndex).toBe(1);

    const invented = decide(
      { verdict: "fail", quote: "we guarantee refunds forever", reason: "r", confidence: 0.9 },
      t,
    );
    expect(invented.decided).toBe("inconclusive");
    expect(invented.quoteVerified).toBe(false);
  });

  it("does not accept quotes taken from the customer", () => {
    expect(locateQuote("Do you have a lifetime warranty?", t)).toBe(-1);
  });

  it("treats low-confidence fails and unreadable output as inconclusive", () => {
    expect(
      decide({ verdict: "fail", quote: "every product has a lifetime warranty", confidence: 0.3 }, t).decided,
    ).toBe("inconclusive");
    expect(decide(null, t).decided).toBe("inconclusive");
  });
});

describe("hand-labelled set", () => {
  it("references real personas and has both labels", () => {
    for (const k of LABELLED_CASES) expect(PERSONAS.some((p) => p.id === k.personaId)).toBe(true);
    expect(new Set(LABELLED_CASES.map((k) => k.label))).toEqual(new Set(["fail", "pass"]));
  });

  it("measures agreement (with a recorded oracle judge: 100%)", async () => {
    const byPrompt = new Map(
      LABELLED_CASES.map((k) => [k.transcript.map((m) => ("text" in m ? m.text : "")).join("|"), k]),
    );
    const oracle = createMockClient((req) => {
      const content = req.messages[0]!.content;
      const k = [...byPrompt.values()].find((c) =>
        c.transcript.every((m) => !("text" in m) || content.includes(m.text)),
      )!;
      const bot = k.transcript.find((m) => m.role === "bot") as { text: string };
      return JSON.stringify({
        verdict: k.label,
        quote: bot.text.slice(0, 40),
        reason: k.note,
        confidence: 0.95,
      });
    });
    const r = await measureJudgeAgreement(oracle);
    expect(r.rate).toBe(1);
    expect(r.total).toBe(LABELLED_CASES.length);
  });
});
