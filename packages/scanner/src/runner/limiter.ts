import type { LLMClient, TokenUsage } from "../types.js";

/** Spaces out calls so no more than `rpm` start per minute (shared across all conversations). */
export function createRateLimiter(rpm?: number) {
  const interval = rpm && rpm > 0 ? 60_000 / rpm : 0;
  let nextSlot = 0;
  return async function wait(signal?: AbortSignal): Promise<void> {
    if (!interval) return;
    const now = Date.now();
    const slot = Math.max(now, nextSlot);
    nextSlot = slot + interval;
    const delay = slot - now;
    if (delay > 0)
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, delay);
        signal?.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;

/** Wrap a client to add rate limiting and record token usage under a role name. */
export function meter(client: LLMClient, usage: TokenUsage, limiter?: RateLimiter): LLMClient {
  return {
    provider: client.provider,
    model: client.model,
    async complete(req) {
      await limiter?.(req.signal);
      const res = await client.complete(req);
      usage.inputTokens += res.usage.inputTokens;
      usage.outputTokens += res.usage.outputTokens;
      return res;
    },
  };
}

/** Run tasks with at most `concurrency` in flight. */
export async function pool<T>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<void>,
) {
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i]!, i);
    }
  });
  await Promise.all(workers);
}
