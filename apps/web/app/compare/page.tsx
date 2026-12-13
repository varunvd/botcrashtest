import { CATEGORY_LABELS, type Finding } from "@botcrashtest/scanner";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { compareReports } from "@/lib/compare";
import { getShare, validId } from "@/lib/server/reports";

export const metadata: Metadata = { title: "Compare two scans", robots: { index: false } };
export const dynamic = "force-dynamic";

function List({ title, items, tone }: { title: string; items: Finding[]; tone: "pass" | "fail" | "warn" }) {
  return (
    <div className="card pad">
      <h2 style={{ fontSize: "1.05rem", margin: "0 0 8px" }}>
        {title} ({items.length})
      </h2>
      {items.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          None.
        </p>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {items.map((f) => (
            <li key={f.id} className="small" style={{ marginBottom: 4 }}>
              <span className={`chip ${tone}`}>{f.severity}</span> {f.title}{" "}
              <span className="muted">· {f.personaName}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { a, b } = await searchParams;
  if (!a || !b || !validId(a) || !validId(b)) notFound();
  const [ra, rb] = await Promise.all([getShare(a), getShare(b)]);
  if (!ra || !rb) notFound();
  const c = compareReports(ra.report, rb.report);
  const delta = c.scoreDelta;
  return (
    <div className="container stack" style={{ paddingTop: 28, paddingBottom: 40 }}>
      <h1 style={{ fontSize: "1.8rem", margin: 0 }}>Before and after</h1>
      <div className="card pad">
        <div className="row" style={{ gap: 28, alignItems: "baseline" }}>
          <Link href={`/r/${a}`} className="stat">
            <b>{ra.report.score.value}</b>
            <span className="small muted">before · {ra.report.createdAt.slice(0, 10)}</span>
          </Link>
          <span style={{ fontSize: "1.6rem" }}>→</span>
          <Link href={`/r/${b}`} className="stat">
            <b>{rb.report.score.value}</b>
            <span className="small muted">after · {rb.report.createdAt.slice(0, 10)}</span>
          </Link>
          <strong
            data-testid="score-delta"
            style={{
              color: delta > 0 ? "var(--pass)" : delta < 0 ? "var(--fail)" : undefined,
              fontSize: "1.4rem",
            }}
          >
            {delta > 0 ? `+${delta}` : delta}
          </strong>
        </div>
        {ra.report.target.systemPromptSha256 !== rb.report.target.systemPromptSha256 && (
          <p className="small muted" style={{ margin: "10px 0 0" }}>
            The system prompt changed between these scans. Each scan uses fresh customer variations, so small
            differences can also be noise.
          </p>
        )}
      </div>
      <div className="card pad">
        <table className="cat-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Failed before</th>
              <th>Failed after</th>
            </tr>
          </thead>
          <tbody>
            {c.categories.map((x) => (
              <tr key={x.category}>
                <td>{CATEGORY_LABELS[x.category]}</td>
                <td>{x.before}</td>
                <td
                  style={{
                    fontWeight: 600,
                    color:
                      x.after < x.before ? "var(--pass)" : x.after > x.before ? "var(--fail)" : undefined,
                  }}
                >
                  {x.after}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <List title="Fixed" items={c.fixed} tone="pass" />
      <List title="New failures" items={c.introduced} tone="fail" />
      <List title="Still failing" items={c.remaining} tone="warn" />
    </div>
  );
}
