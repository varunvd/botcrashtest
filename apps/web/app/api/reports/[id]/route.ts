import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/server/config";
import { errorResponse } from "@/lib/server/http";
import { deleteShare, getShare } from "@/lib/server/reports";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Public JSON of a shared report. Shared reports never change, so the CDN may cache them. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const s = await getShare(id);
    if (!s)
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: { "cache-control": "public, s-maxage=60" } },
      );
    return NextResponse.json(s.report, {
      headers: { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await ctx.params;
    if (!(await deleteShare(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
    revalidatePath(`/r/${id}`);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
