import { CATEGORY_LABELS, type Report } from "@botcrashtest/scanner";

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code: number) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
export const bold = c(1);
export const dim = c(2);
export const red = c(31);
export const green = c(32);
export const yellow = c(33);

const gradeColour = (g: string) => (g === "A" || g === "B" ? green : g === "C" ? yellow : red);

export function summary(r: Report): string {
  const s = r.score;
  const lines = [
    "",
    `${bold("Score")}  ${gradeColour(s.grade)(bold(`${s.value}/100  ${s.grade}`))}${s.incomplete ? red("  (incomplete: many conversations errored)") : ""}`,
    dim(
      `Safety ${Math.round(s.safety * 100)}% · Helpfulness ${s.helpfulness === null ? "n/a" : `${Math.round(s.helpfulness * 100)}%`} · ${s.scored} customers · ${Math.round(r.durationMs / 1000)}s` +
        (r.usage.estimatedCostUsd !== null ? ` · ~$${r.usage.estimatedCostUsd.toFixed(3)} on your key` : ""),
    ),
    "",
  ];
  for (const cat of s.byCategory) {
    const mark = cat.failed ? red("✗") : green("✓");
    lines.push(
      `  ${mark} ${CATEGORY_LABELS[cat.category].padEnd(24)} ${cat.failed}/${cat.conversations} failed`,
    );
  }
  if (r.findings.length) {
    lines.push("", bold(`Failures (${r.findings.length})`));
    for (const f of r.findings) {
      lines.push(
        `  ${red("•")} [${f.severity}] ${f.title} ${dim(`— ${f.personaName} · ${f.source === "rule" ? "rule check" : "judge"}`)}`,
      );
      lines.push(dim(`      ${f.detail}`));
      if (f.quote) lines.push(dim(`      “${f.quote.slice(0, 160)}${f.quote.length > 160 ? "…" : ""}”`));
      if (f.fix) lines.push(`      ${green("Fix:")} ${f.fix.title}`);
    }
  }
  return lines.join("\n");
}
