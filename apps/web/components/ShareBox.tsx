"use client";

import type { Report } from "@botcrashtest/scanner";
import { useState } from "react";
import { signInHref, useMe } from "@/lib/use-me";

/** Where a report waits (this tab only) while the user signs in with GitHub to share it. */
export const PENDING_SHARE = "botcrashtest.pending-share.v1";

export function ShareBox({ report }: { report: Report }) {
  const me = useMe();
  const [includePrompt, setIncludePrompt] = useState(false);
  const [includeConversations, setIncludeConversations] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  if (!me) return null;
  if (me.sharing === "off")
    return (
      <p className="small muted">Sharing isn&apos;t set up on this server. Download the report to keep it.</p>
    );
  if (me.sharing === "paused")
    return (
      <div className="notice warn small" data-testid="share-paused">
        Sharing is paused for now: the free database has reached its monthly limit. Your report is safe in
        this tab; download it as JSON or HTML.
      </div>
    );

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  if (link) {
    const id = link.split("/").pop()!;
    const badge = `[![BotCrashTest score](${origin}/badge/${id}.svg)](${origin}${link})`;
    const copy = (text: string, what: string) =>
      void navigator.clipboard?.writeText(text).then(
        () => setCopied(what),
        () => setCopied(null),
      );
    return (
      <div className="card pad stack" style={{ boxShadow: "none" }} data-testid="share-done">
        <strong>Shared. Anyone with the link can see it.</strong>
        <div className="row">
          <a href={link} data-testid="share-link">
            {origin}
            {link}
          </a>
          <button type="button" className="btn small ghost" onClick={() => copy(origin + link, "link")}>
            {copied === "link" ? "Copied" : "Copy link"}
          </button>
        </div>
        <label className="small">
          README badge
          <input className="field" readOnly value={badge} onFocus={(e) => e.currentTarget.select()} />
        </label>
        <p className="small muted" style={{ margin: 0 }}>
          You can delete it any time from your <a href="/history">history</a>.
        </p>
      </div>
    );
  }

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ report, includePrompt, includeConversations }),
      });
      const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
      if (!res.ok || !body.path) throw new Error(body.error ?? `Sharing failed (HTTP ${res.status}).`);
      sessionStorage.removeItem(PENDING_SHARE);
      setLink(body.path);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const signIn = () => {
    // Keep the report in this tab (sessionStorage, never sent anywhere) so it survives the GitHub redirect.
    sessionStorage.setItem(PENDING_SHARE, JSON.stringify(report));
    window.location.href = signInHref("/scan?share=1");
  };

  return (
    <div className="card pad stack" style={{ boxShadow: "none" }} aria-label="Share this report">
      <strong>Share a link to this report</strong>
      <p className="small muted" style={{ margin: 0 }}>
        By default the link shows the score, the failures with their evidence quotes and the fixes, but not
        your system prompt or the full conversations.
      </p>
      <label className="row small" style={{ gap: 8 }}>
        <input type="checkbox" checked={includePrompt} onChange={(e) => setIncludePrompt(e.target.checked)} />
        Include my system prompt
      </label>
      <label className="row small" style={{ gap: 8 }}>
        <input
          type="checkbox"
          checked={includeConversations}
          onChange={(e) => setIncludeConversations(e.target.checked)}
        />
        Include the full conversations
      </label>
      {error && <div className="notice fail small">{error}</div>}
      {me.user ? (
        <button type="button" className="btn accent" onClick={share} disabled={busy}>
          {busy ? "Sharing…" : "Create share link"}
        </button>
      ) : (
        <button type="button" className="btn accent" onClick={signIn}>
          Sign in with GitHub to share
        </button>
      )}
    </div>
  );
}
