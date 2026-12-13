"use client";

import { useEffect, useState } from "react";

export interface Me {
  user: { id: number; login: string; avatarUrl: string } | null;
  /** on: sharing works · paused: database out of quota · off: not set up on this server */
  sharing: "on" | "paused" | "off";
  signIn: boolean;
}

let cached: Promise<Me> | null = null;

export function fetchMe(): Promise<Me> {
  cached ??= fetch("/api/me", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Me>) : Promise.reject(new Error(String(r.status)))))
    .catch(() => {
      cached = null;
      return { user: null, sharing: "off", signIn: false } as Me;
    });
  return cached;
}

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    void fetchMe().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, []);
  return me;
}

export const signInHref = (next: string) => `/api/auth/signin?next=${encodeURIComponent(next)}`;

/** True when the "signed in" hint cookie is present (set at sign-in, removed at sign-out). */
export const hasSignedInHint = () =>
  typeof document !== "undefined" && document.cookie.split("; ").some((c) => c === "bct_signed_in=1");
