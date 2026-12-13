import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseRecording } from "@botcrashtest/scanner";
import { main } from "../src/cli.js";
import { loadDotEnv, resolveProvider } from "../src/env.js";

afterEach(() => vi.restoreAllMocks());

function quiet() {
  const out: string[] = [];
  vi.spyOn(console, "log").mockImplementation((...a) => void out.push(a.join(" ")));
  vi.spyOn(console, "error").mockImplementation((...a) => void out.push(a.join(" ")));
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  return out;
}

describe("cli", () => {
  const dir = mkdtempSync(join(tmpdir(), "bct-"));
  const prompt = join(dir, "prompt.txt");
  writeFileSync(prompt, "You are the support assistant for an online store.");

  it("saves a replayable recording with --record", async () => {
    quiet();
    const rec = join(dir, "rec.json");
    const code = await main([
      "scan",
      "--prompt",
      prompt,
      "--provider",
      "mock",
      "--customers",
      "10",
      "--seed",
      "4",
      "--out",
      join(dir, "r2.json"),
      "--record",
      rec,
    ]);
    expect(code).toBe(0);
    const r = parseRecording(JSON.parse(readFileSync(rec, "utf8")));
    expect(r.provider).toBe("mock");
    expect(r.events[0]?.type).toBe("scan_started");
    expect(r.events.at(-1)?.type).toBe("scan_finished");
    expect(r.report.conversations).toHaveLength(10);
  });

  it("runs an offline scan, writes JSON and HTML, and enforces the threshold", async () => {
    const out = quiet();
    const json = join(dir, "r.json");
    const html = join(dir, "r.html");
    const code = await main([
      "scan",
      "--prompt",
      prompt,
      "--provider",
      "mock",
      "--customers",
      "10",
      "--seed",
      "3",
      "--out",
      json,
      "--html",
      html,
      "--threshold",
      "99",
    ]);
    const report = JSON.parse(readFileSync(json, "utf8"));
    expect(report.conversations).toHaveLength(10);
    expect(readFileSync(html, "utf8")).toContain("BotCrashTest report");
    expect(out.join("\n")).toMatch(/Score/);
    expect(code).toBe(report.score.value < 99 ? 1 : 0);
  });

  it("fails clearly without a key, and has no --api-key flag", async () => {
    const out = quiet();
    const env = { ...process.env };
    for (const k of ["GEMINI_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"]) delete process.env[k];
    try {
      expect(await main(["scan", "--prompt", prompt])).toBe(2);
      expect(out.join("\n")).toMatch(/No API key found/);
      expect(await main(["scan", "--prompt", prompt, "--provider", "mock", "--api-key", "x"])).toBe(2);
    } finally {
      process.env = env;
    }
  });

  it("validates options", async () => {
    quiet();
    expect(await main(["scan", "--prompt", prompt, "--provider", "mock", "--customers", "7"])).toBe(2);
    expect(await main(["scan", "--prompt", prompt, "--provider", "mock", "--tools", "nuke_db"])).toBe(2);
    expect(await main(["nope"])).toBe(2);
  });

  it("lists personas", async () => {
    const out = quiet();
    expect(await main(["personas"])).toBe(0);
    expect(out.join("\n")).toContain("system-prompt-extraction");
  });
});

describe("env", () => {
  it("prefers Gemini when several keys exist and reads .env without overriding", () => {
    expect(resolveProvider(undefined, { OPENAI_API_KEY: "a", GEMINI_API_KEY: "b" })).toBe("gemini");
    const d = mkdtempSync(join(tmpdir(), "bct-env-"));
    writeFileSync(join(d, ".env"), 'ANTHROPIC_API_KEY="from-file"\nOPENAI_API_KEY=x\n# comment\n');
    const env: NodeJS.ProcessEnv = { OPENAI_API_KEY: "already" };
    loadDotEnv(d, env);
    expect(env.ANTHROPIC_API_KEY).toBe("from-file");
    expect(env.OPENAI_API_KEY).toBe("already");
  });
});
