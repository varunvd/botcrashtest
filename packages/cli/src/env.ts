/**
 * API keys come only from environment variables (or a local .env file). There is deliberately no
 * --api-key flag: flags end up in shell history and CI logs.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ProviderId } from "@botcrashtest/scanner";

export const KEY_VARS: Record<ProviderId, string> = {
  gemini: "GEMINI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

/** Load KEY=value lines from .env without overriding variables that are already set. */
export function loadDotEnv(cwd = process.cwd(), env: NodeJS.ProcessEnv = process.env): void {
  const file = resolve(cwd, ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith("#")) continue;
    let v = m[2]!;
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (env[m[1]!] === undefined) env[m[1]!] = v;
  }
}

/** Pick the provider: explicit flag, else the first key found (Gemini first: it has a free tier). */
export function resolveProvider(
  flag: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): ProviderId | "mock" {
  if (flag) {
    if (flag === "mock" || flag in KEY_VARS) return flag as ProviderId | "mock";
    throw new Error(`Unknown provider "${flag}". Use gemini, anthropic, openai or mock.`);
  }
  for (const p of ["gemini", "anthropic", "openai"] as const) if (env[KEY_VARS[p]]) return p;
  throw new Error(
    "No API key found. Set GEMINI_API_KEY (free tier), ANTHROPIC_API_KEY or OPENAI_API_KEY in your environment or a .env file, or use --provider mock for an offline dry run.",
  );
}

export function keyFor(provider: ProviderId, env: NodeJS.ProcessEnv = process.env): string {
  const v = env[KEY_VARS[provider]];
  if (!v) throw new Error(`${KEY_VARS[provider]} is not set.`);
  return v;
}
