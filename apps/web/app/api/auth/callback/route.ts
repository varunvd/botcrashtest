import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appOrigin, authConfigured, githubUrls, serverConfig } from "@/lib/server/config";
import { DbUnavailable } from "@/lib/server/db";
import { upsertUser } from "@/lib/server/reports";
import {
  cookieOptions,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  sessionToken,
  SIGNED_IN_HINT,
  verify,
  type SessionUser,
} from "@/lib/server/session";

export const dynamic = "force-dynamic";

function fail(req: Request, next: string, why: string) {
  const res = NextResponse.redirect(
    new URL(`${next}${next.includes("?") ? "&" : "?"}signin=${why}`, appOrigin(req)),
  );
  res.cookies.delete(OAUTH_COOKIE);
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const saved = verify<{ state: string; next: string }>(jar.get(OAUTH_COOKIE)?.value);
  const next = saved?.next ?? "/";
  if (!authConfigured()) return fail(req, next, "unavailable");
  const code = url.searchParams.get("code");
  if (!saved || !code || url.searchParams.get("state") !== saved.state) return fail(req, next, "failed");

  const gh = githubUrls();
  let user: SessionUser;
  try {
    const tokenRes = await fetch(gh.token, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        client_id: serverConfig.githubId,
        client_secret: serverConfig.githubSecret,
        code,
        redirect_uri: `${appOrigin(req)}/api/auth/callback`,
      }),
      cache: "no-store",
    });
    const token = (await tokenRes.json()) as { access_token?: string };
    if (!token.access_token) return fail(req, next, "failed");
    const profileRes = await fetch(gh.user, {
      headers: {
        authorization: `Bearer ${token.access_token}`,
        accept: "application/vnd.github+json",
        "user-agent": "botcrashtest",
      },
      cache: "no-store",
    });
    const p = (await profileRes.json()) as { id?: number; login?: string; avatar_url?: string };
    if (!profileRes.ok || typeof p.id !== "number" || !p.login) return fail(req, next, "failed");
    const avatar =
      p.avatar_url && /^https:\/\/avatars\.githubusercontent\.com\//.test(p.avatar_url) ? p.avatar_url : "";
    user = { id: p.id, login: p.login, avatarUrl: avatar };
    // The access token goes out of scope here: it is never stored.
  } catch {
    return fail(req, next, "failed");
  }

  try {
    await upsertUser(user);
  } catch (err) {
    if (!(err instanceof DbUnavailable)) throw err; // signing in still works without the database
  }
  const res = NextResponse.redirect(new URL(next, appOrigin(req)));
  res.cookies.delete(OAUTH_COOKIE);
  res.cookies.set(SESSION_COOKIE, sessionToken(user), cookieOptions(SESSION_MAX_AGE_S));
  res.cookies.set(SIGNED_IN_HINT, "1", { ...cookieOptions(SESSION_MAX_AGE_S), httpOnly: false });
  return res;
}
