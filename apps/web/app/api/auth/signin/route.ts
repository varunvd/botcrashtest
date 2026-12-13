import { NextResponse } from "next/server";
import { appOrigin, authConfigured, githubUrls, serverConfig } from "@/lib/server/config";
import { cookieOptions, OAUTH_COOKIE, randomToken, safeNext, sign } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Starts "Sign in with GitHub". Asks for no scopes: only the public profile is read. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  if (!authConfigured())
    return NextResponse.redirect(
      new URL(`${next}${next.includes("?") ? "&" : "?"}signin=unavailable`, appOrigin(req)),
    );
  const state = randomToken();
  const authorize = new URL(githubUrls().authorize);
  authorize.searchParams.set("client_id", serverConfig.githubId);
  authorize.searchParams.set("redirect_uri", `${appOrigin(req)}/api/auth/callback`);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("allow_signup", "true");
  const res = NextResponse.redirect(authorize);
  res.cookies.set(
    OAUTH_COOKIE,
    sign({ state, next, exp: Math.floor(Date.now() / 1000) + 600 }),
    cookieOptions(600),
  );
  return res;
}
