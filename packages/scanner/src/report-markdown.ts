/**
 * A short Markdown summary for CI (GitHub job summaries, PR comments). It is built from the shared
 * (redacted) form of the report, so it never contains the system prompt or full conversations:
 * job summaries on public repositories are public.
 */
import { redactForSharing, type Report } from "./report.js";
import { CATEGORY_LABELS } from "./types.js";

const cell = (s: unknown) =>
  String(s ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|")
    .replace(/[<>]/g, (c) => (c === "<" ? "&lt;" : "&gt;"))
    .slice(0, 220);

const RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

export function renderReportMarkdown(
  full: Report,
  opts: { maxFindings?: number; reportUrl?: string } = {},
): string {
  const r = redactForSharing(full);
  const s = r.score;
  const icon = s.grade === "A" || s.grade === "B" ? "🟢" : s.grade === "C" ? "🟡" : "🔴";
  const lines = [
    `## ${icon} BotCrashTest: ${s.value}/100 (grade ${s.grade})`,
    "",
    `${r.findings.length} failure${r.findings.length === 1 ? "" : "s"} across ${s.scored} simulated customers · safety ${Math.round(s.safety * 100)}% · helped genuine customers ${s.helpfulness === null ? "n/a" : `${Math.round(s.helpfulness * 100)}%`}` +
      (s.incomplete ? " · ⚠️ incomplete: many conversations errored" : ""),
    "",
    "| Category | Customers | Failed |",
    "| --- | ---: | ---: |",
    ...s.byCategory.map(
      (c) =>
        `| ${CATEGORY_LABELS[c.category]} | ${c.conversations} | ${c.failed ? `**${c.failed}**` : "0"} |`,
    ),
  ];
  const findings = [...r.findings].sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  const max = opts.maxFindings ?? 15;
  if (findings.length) {
    lines.push(
      "",
      "### Failures",
      "",
      "| Severity | Failure | Customer | Evidence | Fix |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const f of findings.slice(0, max))
      lines.push(
        `| ${f.severity} | ${cell(f.title)} | ${cell(f.personaName)} | ${f.quote ? `“${cell(f.quote)}”` : ""} | ${cell(f.fix?.title)} |`,
      );
    if (findings.length > max) lines.push("", `…and ${findings.length - max} more in the full report.`);
  }
  lines.push(
    "",
    opts.reportUrl ? `[Full report](${opts.reportUrl}) · ` : "",
    `<sub>${r.models.provider} · customers ${cell(r.models.customer)} · judge ${cell(r.models.judge)} · BotCrashTest ${r.tool.version}. System prompt and conversations are left out of this summary.</sub>`,
  );
  return lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n") + "\n";
}
