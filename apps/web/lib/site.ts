/** Public, non-secret site settings. */
export const REPO_URL = "https://github.com/varunvd/botcrashtest";
export const KEY_SOURCE_URL = `${REPO_URL}/blob/main/apps/web/lib/byok.ts`;
export const ADAPTERS_SOURCE_URL = `${REPO_URL}/tree/main/packages/scanner/src/providers`;
export const AUDIT_URL = "https://varundeshpande.dev";

/** APP_URL lets a custom domain be added later without code changes. */
export const APP_URL = (
  process.env.APP_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");

export const KEY_HELP = {
  gemini: { label: "Google Gemini", url: "https://aistudio.google.com/apikey", note: "Free tier available" },
  anthropic: { label: "Anthropic", url: "https://console.anthropic.com/settings/keys", note: "" },
  openai: { label: "OpenAI", url: "https://platform.openai.com/api-keys", note: "" },
} as const;

/** Where people reach the maintainer (privacy requests, abuse reports). Set NEXT_PUBLIC_CONTACT_URL to a
 * mailto: or form; defaults to GitHub issues, which are public. */
export const CONTACT_URL = process.env.NEXT_PUBLIC_CONTACT_URL || `${REPO_URL}/issues`;
export const LEGAL_UPDATED = "13 December 2026";
