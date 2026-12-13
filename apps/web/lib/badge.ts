/** A shields-style SVG badge: "crash test | 87 · A". No external fonts or images. */
const COLORS: Record<string, string> = {
  A: "#1a7f37",
  B: "#4c9a2a",
  C: "#b08800",
  D: "#d4700b",
  F: "#cf222e",
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Rough Verdana 11px widths: good enough for short labels.
const width = (s: string) =>
  Math.round(
    [...s].reduce((w, c) => w + (/[ilI1.:|']/.test(c) ? 3.5 : /[mwMW]/.test(c) ? 9.5 : 6.8), 0) + 12,
  );

export function badgeSvg(opts: { score?: number; grade?: string; label?: string; message?: string }): string {
  const label = opts.label ?? "crash test";
  const message = opts.message ?? (opts.score !== undefined ? `${opts.score} · ${opts.grade}` : "unknown");
  const color = (opts.grade && COLORS[opts.grade]) || "#6e7781";
  const lw = width(label);
  const mw = width(message);
  const w = lw + mw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(`${label}: ${message}`)}">
<title>${esc(`${label}: ${message}`)}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#24292f"/><rect x="${lw}" width="${mw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="14">${esc(label)}</text><text x="${lw + mw / 2}" y="14">${esc(message)}</text>
</g></svg>`;
}
