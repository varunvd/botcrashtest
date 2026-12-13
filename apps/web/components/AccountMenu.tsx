"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchMe, hasSignedInHint, signInHref, type Me } from "@/lib/use-me";

/**
 * Header account links. Signed-out visitors (almost everyone) cause no server call at all: the
 * profile is only fetched when the "signed in" hint cookie is present.
 */
export function AccountMenu({ signInEnabled }: { signInEnabled: boolean }) {
  const path = usePathname();
  const [user, setUser] = useState<Me["user"]>(null);
  useEffect(() => {
    if (!signInEnabled || !hasSignedInHint()) return;
    let live = true;
    void fetchMe().then((m) => live && setUser(m.user));
    return () => {
      live = false;
    };
  }, [signInEnabled]);

  if (!signInEnabled) return null;
  if (!user)
    return (
      <a href={signInHref(path)} className="nav-signin">
        Sign in
      </a>
    );
  return (
    <span className="row" style={{ gap: 12 }}>
      <Link href="/history">History</Link>
      <form method="post" action="/api/auth/signout" style={{ display: "inline" }}>
        <button type="submit" className="linklike" title={`Signed in as ${user.login}`}>
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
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
