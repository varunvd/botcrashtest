import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { serverConfig } from "./config";

/**
 * A signed session cookie holding only the public GitHub profile. The GitHub access token is used
 * once during sign-in to read the profile and is never stored.
 */
export interface SessionUser {
  id: number;
  login: string;
  avatarUrl: string;
}

export const SESSION_COOKIE = "bct_session";
export const OAUTH_COOKIE = "bct_oauth";
/** Readable by the page; only says "signed in", so pages skip the /api/me call for everyone else. */
export const SIGNED_IN_HINT = "bct_signed_in";
const MAX_AGE_S = 30 * 24 * 3600;

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const mac = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function sign(payload: object, secret = serverConfig.authSecret): string {
  const data = b64(JSON.stringify(payload));
  return `${data}.${mac(data, secret)}`;
}

export function verify<T>(token: string | undefined, secret = serverConfig.authSecret): T | null {
  if (!token || !secret) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = Buffer.from(mac(data, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString()) as T & { exp?: number };
    if (typeof p.exp === "number" && p.exp < Date.now() / 1000) return null;
    return p;
  } catch {
    return null;
  }
}

export const randomToken = () => randomBytes(24).toString("base64url");

export function sessionToken(user: SessionUser): string {
  return sign({ ...user, exp: Math.floor(Date.now() / 1000) + MAX_AGE_S });
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});
export const SESSION_MAX_AGE_S = MAX_AGE_S;

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const p = verify<SessionUser & { exp: number }>(jar.get(SESSION_COOKIE)?.value);
  return p ? { id: p.id, login: p.login, avatarUrl: p.avatarUrl } : null;
}

/** Only same-site relative paths are allowed as post-sign-in destinations. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}
