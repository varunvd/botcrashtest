"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInHref, useMe } from "@/lib/use-me";

export function AccountMenu() {
  const me = useMe();
  const path = usePathname();
  if (!me?.signIn) return null;
  if (!me.user)
    return (
      <a href={signInHref(path)} className="nav-signin">
        Sign in
      </a>
    );
  return (
    <span className="row" style={{ gap: 12 }}>
      <Link href="/history">History</Link>
      <form method="post" action="/api/auth/signout" style={{ display: "inline" }}>
        <button type="submit" className="linklike" title={`Signed in as ${me.user.login}`}>
          {me.user.avatarUrl ? (
            <img
              src={me.user.avatarUrl}
              alt=""
              width={22}
              height={22}
              style={{ borderRadius: 11, verticalAlign: "middle", marginRight: 6 }}
            />
          ) : null}
          Sign out
        </button>
      </form>
    </span>
  );
}
