import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FetchLike } from "../src/providers/http.js";

export const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8")) as Record<string, unknown>;

export interface Recorded {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

/** A fetch that records every request and answers from a function. */
export function recordingFetch(
  answer: (
    url: string,
    body: unknown,
    n: number,
  ) => { status?: number; json?: unknown; headers?: Record<string, string> },
) {
  const calls: Recorded[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const body = String(init?.body ?? "");
    calls.push({ url, method: init?.method ?? "GET", headers, body });
    const a = answer(url, body ? JSON.parse(body) : undefined, calls.length);
    return new Response(JSON.stringify(a.json ?? {}), {
      status: a.status ?? 200,
      headers: { "content-type": "application/json", ...(a.headers ?? {}) },
    });
  };
  return { calls, fetchImpl };
}

// Obviously fake keys (allow-listed in .gitleaks.toml).
export const FAKE_KEYS = {
  anthropic: "sk-test-FAKE-anthropic-0123456789abcdef",
  openai: "sk-test-FAKE-openai-0123456789abcdef",
  gemini: "FAKE-KEY-gemini-0123456789abcdef",
};
