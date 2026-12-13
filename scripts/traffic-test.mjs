#!/usr/bin/env node
// Launch-day traffic test. No dependencies.
//   node scripts/traffic-test.mjs <base-url> [--seconds 20] [--concurrency 50]
// Only point it at a deployment you own. Each path is hit round-robin; prints req/s, latency and errors.
const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--"));
const opt = (n, d) => Number(args[args.indexOf(`--${n}`) + 1] || d) || d;
if (!base) {
  console.error("usage: node scripts/traffic-test.mjs <base-url> [--seconds 20] [--concurrency 50]");
  process.exit(2);
}
const seconds = opt("seconds", 20);
const concurrency = opt("concurrency", 50);
const paths = [
  "/",
  "/scan",
  "/demos/store.json",
  "/privacy",
  "/api/me",
  "/r/abcdefgh1",
  "/badge/abcdefgh1.svg",
];
const stats = Object.fromEntries(paths.map((p) => [p, { n: 0, errors: 0, codes: {}, ms: [] }]));
const end = Date.now() + seconds * 1000;
let i = 0;
async function worker() {
  while (Date.now() < end) {
    const p = paths[i++ % paths.length];
    const s = stats[p];
    const t = performance.now();
    try {
      const r = await fetch(base.replace(/\/$/, "") + p, {
        headers: { "user-agent": "botcrashtest-traffic-test" },
      });
      await r.arrayBuffer();
      s.codes[r.status] = (s.codes[r.status] || 0) + 1;
      if (r.status >= 500) s.errors++;
    } catch {
      s.errors++;
    }
    s.n++;
    s.ms.push(performance.now() - t);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
const pct = (a, q) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))]?.toFixed(0);
let total = 0,
  errors = 0;
console.log(`${base}: ${concurrency} concurrent for ${seconds}s`);
for (const [p, s] of Object.entries(stats)) {
  total += s.n;
  errors += s.errors;
  console.log(
    `${p.padEnd(22)} ${String(s.n).padStart(6)} req  p50 ${pct(s.ms, 0.5)}ms  p95 ${pct(s.ms, 0.95)}ms  ${JSON.stringify(s.codes)}`,
  );
}
console.log(`total ${total} requests, ${(total / seconds).toFixed(0)} req/s, ${errors} server errors`);
process.exit(errors ? 1 : 0);
