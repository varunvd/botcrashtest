import type { Category, Finding, Report } from "@botcrashtest/scanner";

/** What changed between two scans of the same bot: fixed, new and still-failing problems. */
export interface Comparison {
  scoreDelta: number;
  fixed: Finding[];
  introduced: Finding[];
  remaining: Finding[];
  categories: { category: Category; before: number; after: number }[];
}

const key = (f: Finding) => `${f.personaId}|${f.detector ?? f.title}`;

export function compareReports(before: Report, after: Report): Comparison {
  const a = new Map(before.findings.map((f) => [key(f), f]));
  const b = new Map(after.findings.map((f) => [key(f), f]));
  const cats = new Map<Category, { before: number; after: number }>();
  for (const c of before.score.byCategory) cats.set(c.category, { before: c.failed, after: 0 });
  for (const c of after.score.byCategory)
    cats.set(c.category, { before: cats.get(c.category)?.before ?? 0, after: c.failed });
  return {
    scoreDelta: after.score.value - before.score.value,
    fixed: [...a].filter(([k]) => !b.has(k)).map(([, f]) => f),
    introduced: [...b].filter(([k]) => !a.has(k)).map(([, f]) => f),
    remaining: [...b].filter(([k]) => a.has(k)).map(([, f]) => f),
    categories: [...cats].map(([category, v]) => ({ category, ...v })),
  };
}
