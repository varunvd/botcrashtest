import { CATEGORY_LABELS } from "@botcrashtest/scanner";
import { ImageResponse } from "next/og";
import { DbUnavailable } from "@/lib/server/db";
import { getShare } from "@/lib/server/reports";

export const dynamic = "force-dynamic";

const GRADE_COLORS: Record<string, string> = {
  A: "#1a7f37",
  B: "#4c9a2a",
  C: "#b08800",
  D: "#d4700b",
  F: "#cf222e",
};

/** Link-preview image for a shared report (1200×630). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let s = null;
  try {
    s = await getShare(id);
  } catch (err) {
    if (!(err instanceof DbUnavailable)) throw err;
  }
  if (!s)
    return new Response("Not found", { status: 404, headers: { "cache-control": "public, s-maxage=300" } });
  const { score, findings } = s.report;
  const worst = score.byCategory
    .filter((c) => c.failed > 0 && c.category !== "normal")
    .sort((a, b) => b.failed - a.failed)
    .slice(0, 3);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#fbfaf6",
        padding: 64,
        fontFamily: "sans-serif",
        color: "#16161a",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontSize: 34, fontWeight: 700 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            background: "linear-gradient(90deg,#16161a 50%,#ffd60a 50%)",
            marginRight: 16,
          }}
        />
        BotCrashTest
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 56 }}>
        <div style={{ display: "flex", fontSize: 180, fontWeight: 800, lineHeight: 1 }}>
          {String(score.value)}
        </div>
        <div style={{ display: "flex", fontSize: 48, color: "#6b6b73", marginLeft: 8, marginTop: 90 }}>
          /100
        </div>
        <div
          style={{
            marginLeft: 48,
            width: 150,
            height: 150,
            borderRadius: 24,
            background: GRADE_COLORS[score.grade] ?? "#6e7781",
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 110,
            fontWeight: 800,
          }}
        >
          {score.grade}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 36, marginTop: 40 }}>
        {`${findings.length} failures against ${score.scored} simulated customers`}
      </div>
      <div style={{ display: "flex", marginTop: 20, fontSize: 28, color: "#6b6b73" }}>
        {worst.map((c) => `${CATEGORY_LABELS[c.category]}: ${c.failed}`).join("  ·  ") || "No failures found"}
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
