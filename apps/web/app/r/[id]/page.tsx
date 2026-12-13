import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OwnerActions } from "@/components/OwnerActions";
import { ReportView } from "@/components/ReportView";
import { getShare, validId } from "@/lib/server/reports";

// Shared reports never change: render once, then serve from cache (purged on delete).
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!validId(id)) return {};
  const s = await getShare(id).catch(() => null);
  if (!s) return { title: "Report not found" };
  const { value, grade } = s.report.score;
  const title = `Crash test: ${value}/100 (${grade})`;
  const description = `${s.report.findings.length} failures found by ${s.report.score.scored} simulated customers. See each failure and its fix.`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: `/og/${id}`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [`/og/${id}`] },
    robots: { index: false },
  };
}

export default async function SharedReport({ params }: Props) {
  const { id } = await params;
  if (!validId(id)) notFound();
  const s = await getShare(id); // throws DbUnavailable → error.tsx (not cached)
  if (!s) notFound();
  const r = s.report;
  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 40 }}>
      <p className="small muted" style={{ margin: "0 0 4px" }}>
        Shared by @{s.owner.login} · {r.createdAt.slice(0, 10)} · {r.models.provider} {r.models.customer}
      </p>
      <h1 style={{ fontSize: "1.6rem", margin: "0 0 18px" }}>{r.target.context || r.target.label}</h1>
      {r.redacted && (r.redacted.systemPrompt || r.redacted.conversations) && (
        <p className="notice small">
          The owner shared this without{" "}
          {[
            r.redacted.systemPrompt && "the system prompt",
            r.redacted.conversations && "the full conversations",
          ]
            .filter(Boolean)
            .join(" or ")}
          .
        </p>
      )}
      <ReportView report={r} actions={<OwnerActions id={id} ownerId={s.ownerId} />} />
      <div className="card pad" style={{ marginTop: 24 }}>
        <strong>Crash-test your own bot</strong>
        <p className="small muted" style={{ margin: "4px 0 12px" }}>
          Free and open source. Runs in your browser with your own API key.
        </p>
        <Link className="btn accent" href="/scan">
          Test your bot
        </Link>
      </div>
    </div>
  );
}
