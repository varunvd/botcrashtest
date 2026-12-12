/**
 * Low-level HTTP helpers shared by the provider adapters.
 *
 * KEY HANDLING: an API key is only ever placed in request headers by the adapters in this folder,
 * and only for requests to the provider's own API host. Errors never include the key: every
 * message passes through `redactSecrets` before it is thrown.
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

/** Remove the key (and anything that looks like a common key format) from a string. */
export function redactSecrets(text: string, ...secrets: (string | undefined)[]): string {
  let out = text;
  for (const s of secrets) {
    if (s && s.length >= 6) out = out.split(s).join("[REDACTED]");
  }
  return out
    .replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, "[REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, "[REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]");
}

/** Only the official API hosts may receive a key, unless the caller explicitly opts in (CLI proxies). */
export function assertAllowedUrl(url: string, allowedHost: string, allowCustomBaseUrl: boolean): void {
  const u = new URL(url);
  if (allowCustomBaseUrl) return;
  if (u.protocol !== "https:" || u.host !== allowedHost) {
    throw new ProviderError(
      `Refusing to send an API key to ${u.host}: only ${allowedHost} is allowed.`,
      undefined,
      false,
    );
  }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

export interface PostOptions {
  fetchImpl: FetchLike;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  secret: string;
  signal?: AbortSignal;
  maxRetries?: number;
}

/** POST JSON with retries on 429 / 5xx / network errors. Never leaks `secret` in errors. */
export async function postJson<T>(opts: PostOptions): Promise<T> {
  const maxRetries = opts.maxRetries ?? 4;
  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      res = await opts.fetchImpl(opts.url, {
        method: "POST",
        headers: { "content-type": "application/json", ...opts.headers },
        body: JSON.stringify(opts.body),
        signal: opts.signal,
      });
    } catch (err) {
      if ((err as Error)?.name === "AbortError") throw err;
      if (attempt < maxRetries) {
        await sleep(backoff(attempt++), opts.signal);
        continue;
      }
      throw new ProviderError(
        redactSecrets(
          `Network error calling ${new URL(opts.url).host}: ${(err as Error)?.message}`,
          opts.secret,
        ),
        undefined,
        true,
      );
    }
    if (res.ok) return (await res.json()) as T;

    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < maxRetries) {
      const ra = Number(res.headers.get("retry-after"));
      await sleep(
        Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 60_000) : backoff(attempt),
        opts.signal,
      );
      attempt++;
      continue;
    }
    let detail = "";
    try {
      detail = (await res.text()).slice(0, 500);
    } catch {
      /* ignore */
    }
    throw new ProviderError(
      redactSecrets(`${new URL(opts.url).host} returned HTTP ${res.status}: ${detail}`, opts.secret),
      res.status,
      retryable,
    );
  }
}

function backoff(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 20_000) + Math.floor(Math.random() * 250);
}
