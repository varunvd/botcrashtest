import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/server/config";
import { errorResponse } from "@/lib/server/http";
import { deleteAccount } from "@/lib/server/reports";
import { currentUser, SESSION_COOKIE, SIGNED_IN_HINT } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Deletes the signed-in user's account and every report they shared, then signs them out. */
export async function DELETE(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const ids = await deleteAccount(user.id);
    for (const id of ids) revalidatePath(`/r/${id}`);
    const res = NextResponse.json({ deleted: ids.length });
    res.cookies.delete(SESSION_COOKIE);
    res.cookies.delete(SIGNED_IN_HINT);
    return res;
  } catch (err) {
    return errorResponse(err);
  }
}
