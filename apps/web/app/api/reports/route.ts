import { NextResponse } from "next/server";
import { authConfigured, sameOrigin } from "@/lib/server/config";
import { errorResponse } from "@/lib/server/http";
import { createShare, LIMITS, listShares, prepareShare, ShareRejected } from "@/lib/server/reports";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Share a report. Requires sign-in; the report is redacted again here before it is stored. */
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!authConfigured()) throw new ShareRejected("Sharing isn't set up on this server.", 501);
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in with GitHub to share." }, { status: 401 });
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > LIMITS.maxBytes * 3) throw new ShareRejected("This report is too large to share.", 413);
    const body = (await req.json().catch(() => null)) as {
      report?: unknown;
      includePrompt?: boolean;
      includeConversations?: boolean;
    } | null;
    if (!body?.report) throw new ShareRejected("No report given.");
    const { report, json } = prepareShare(body.report, {
      includePrompt: body.includePrompt === true,
      includeConversations: body.includeConversations === true,
    });
    const id = await createShare(user, report, json);
    return NextResponse.json({ id, path: `/r/${id}` }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

/** The signed-in user's shared reports (their history). */
export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in to see your history." }, { status: 401 });
    return NextResponse.json(
      { reports: await listShares(user.id) },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (err) {
    return errorResponse(err);
  }
}
