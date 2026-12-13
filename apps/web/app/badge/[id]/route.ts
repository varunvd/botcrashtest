import { badgeSvg } from "@/lib/badge";
import { DbUnavailable } from "@/lib/server/db";
import { getShare } from "@/lib/server/reports";

export const dynamic = "force-dynamic";

/** README badge for a shared report: /badge/<id>.svg. Cached hard: shared reports never change. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: raw } = await ctx.params;
  const id = raw.replace(/\.svg$/, "");
  let svg: string;
  let cache = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
  try {
    const s = await getShare(id);
    svg = s
      ? badgeSvg({ score: s.report.score.value, grade: s.report.score.grade })
      : badgeSvg({ message: "not found" });
    if (!s) cache = "public, s-maxage=300";
  } catch (err) {
    if (!(err instanceof DbUnavailable)) throw err;
    svg = badgeSvg({ message: "unavailable" });
    cache = "public, s-maxage=300";
  }
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": cache,
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
