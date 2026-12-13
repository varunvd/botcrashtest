/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  BRING YOUR OWN KEY — everything the website does with your API key is here.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 *  1. The key is held in this module's memory (`memoryKeys`) while the tab is open.
 *  2. Only if you tick "Remember on this device" is it also written to this browser's
 *     localStorage (unencrypted, on your device only). "Forget" removes it.
 *  3. The key is handed to the scanner's provider adapter, which puts it in an auth header
 *     and sends it only to that provider's API host:
 *       Anthropic → api.anthropic.com   OpenAI → api.openai.com
 *       Gemini    → generativelanguage.googleapis.com
 *     (see packages/scanner/src/providers/). A custom base URL is never allowed here.
 *  4. Nothing in this file, or anywhere in the web app, sends the key to the BotCrashTest
 *     server. The site's Content-Security-Policy (apps/web/next.config.ts) also blocks the
 *     browser from connecting anywhere except this site and those three hosts.
 *
 *  Tests: apps/web/e2e/byok-scan.spec.ts checks every request made during a scan.
 */
"use client";

import { createClient, type LLMClient, type ProviderId } from "@botcrashtest/scanner";

const STORAGE_SLOT = "botcrashtest.keys.v1";

const memoryKeys: Partial<Record<ProviderId, string>> = {};

function readStored(): Partial<Record<ProviderId, string>> {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_SLOT);
    return raw ? (JSON.parse(raw) as Partial<Record<ProviderId, string>>) : {};
  } catch {
    return {};
  }
}

function writeStored(keys: Partial<Record<ProviderId, string>>): void {
  try {
    if (Object.keys(keys).length) globalThis.localStorage?.setItem(STORAGE_SLOT, JSON.stringify(keys));
    else globalThis.localStorage?.removeItem(STORAGE_SLOT);
  } catch {
    /* storage disabled: memory only */
  }
}

/** The key for a provider: memory first, then this device's storage if the user chose to remember it. */
export function getKey(provider: ProviderId): string {
  return memoryKeys[provider] ?? readStored()[provider] ?? "";
}

export function isRemembered(provider: ProviderId): boolean {
  return !!readStored()[provider];
}

export function setKey(provider: ProviderId, key: string, remember: boolean): void {
  const k = key.trim();
  if (k) memoryKeys[provider] = k;
  else delete memoryKeys[provider];
  const stored = readStored();
  if (remember && k) stored[provider] = k;
  else delete stored[provider];
  writeStored(stored);
}

/** Remove every key from memory and from this device. */
export function forgetAllKeys(): void {
  for (const p of Object.keys(memoryKeys) as ProviderId[]) delete memoryKeys[p];
  writeStored({});
}

/** A soft check to catch pasting the wrong thing. Never blocks; never sends the key anywhere. */
export function keyLooksWrong(provider: ProviderId, key: string): string | null {
  const k = key.trim();
  if (!k) return null;
  if (provider === "anthropic" && !k.startsWith("sk-ant-"))
    return "Anthropic keys usually start with sk-ant-";
  if (provider === "openai" && !k.startsWith("sk-")) return "OpenAI keys usually start with sk-";
  if (provider === "gemini" && !k.startsWith("AIza")) return "Gemini keys usually start with AIza";
  return null;
}

/** Build a scanner client that calls the provider directly from this browser. */
export function createBrowserClient(provider: ProviderId, model: string): LLMClient {
  const apiKey = getKey(provider);
  if (!apiKey) throw new Error("Add your API key first.");
  return createClient({
    provider,
    apiKey,
    model,
    fetchImpl: (input, init) => globalThis.fetch(input, init),
    // No baseUrl / allowCustomBaseUrl: the adapter refuses any host but the provider's own.
  });
}
