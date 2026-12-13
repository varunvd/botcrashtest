import { NextResponse } from "next/server";
import { appOrigin, sameOrigin } from "@/lib/server/config";
import { SESSION_COOKIE, SIGNED_IN_HINT } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse("Forbidden", { status: 403 });
  const res = NextResponse.redirect(new URL("/", appOrigin(req)), 303);
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(SIGNED_IN_HINT);
  return res;
}
