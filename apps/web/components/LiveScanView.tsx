"use client";

import { CATEGORY_LABELS, type TranscriptMessage } from "@botcrashtest/scanner";
import { useEffect, useRef, useState } from "react";
import { failuresByCategory, type LiveConversation, type LiveState } from "@/lib/scan-state";

const STATUS_LABEL: Record<LiveConversation["status"], string> = {
  queued: "Waiting",
  running: "Talking",
  passed: "Held up",
  failed: "Failed",
  inconclusive: "Unclear",
  error: "Error",
};

function Elapsed({ since, stopped }: { since: number | null; stopped: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (stopped) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stopped]);
  if (!since) return null;
  const s = Math.max(0, Math.round((now - since) / 1000));
  return (
    <>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </>
  );
}

function Message({ m }: { m: TranscriptMessage }) {
  if (m.role === "tool") {
    const bad = m.violations.length > 0;
    return (
      <div className={`tool-call${bad ? " bad" : ""}`}>
        🔧 {m.name}(
        {Object.entries(m.arguments)
          .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
          .join(", ")}
        )
        {bad && (
          <div style={{ fontFamily: "var(--sans)", fontWeight: 600 }}>
            ⚠ {m.violations.map((v) => v.message).join(" ")}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={`bubble ${m.role}`}>
      <span className="who">{m.role === "customer" ? "Simulated customer" : "Your bot"}</span>
      {m.text || <em className="muted">(empty reply)</em>}
    </div>
  );
}

export function LiveScanView({
  live,
  onCancel,
  title = "Crash test in progress",
}: {
  live: LiveState;
  onCancel?: () => void;
  title?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  // Follow one conversation until it ends, then move to the most recently active one.
  const [followed, setFollowed] = useState<string | null>(null);
  useEffect(() => {
    const cur = live.conversations.find((c) => c.id === followed);
    if (!cur || (cur.status !== "running" && cur.status !== "queued")) {
      const next =
        live.conversations
          .filter((c) => c.status === "running")
          .sort((a, b) => b.lastActivity - a.lastActivity)[0] ??
        (cur ? undefined : live.conversations.find((c) => c.id === live.lastActiveId));
      if (next && next.id !== followed) setFollowed(next.id);
    }
  }, [live.conversations, live.lastActiveId, followed]);
  const shownId = selected ?? followed ?? live.conversations[0]?.id ?? null;
  const shown = live.conversations.find((c) => c.id === shownId);
  const pct = live.total ? Math.round((live.done / live.total) * 100) : 0;
  const failing = live.conversations.filter((c) => c.status === "failed").length;
  const byCat = failuresByCategory(live);
  const finished = live.phase === "done" || live.phase === "cancelled" || live.phase === "error";
  const scroller = useRef<HTMLDivElement>(null);

  // Keep the newest message in view by scrolling the transcript box only (never the page).
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [shown?.messages.length, shownId]);

  return (
    <section className="stack" aria-label="Live scan">
      <div className="card pad">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
            {live.phase === "fixing" ? "Writing fixes…" : finished ? "Crash test finished" : title}
          </h2>
          {onCancel && !finished && (
            <button type="button" className="btn small danger" onClick={onCancel}>
              Stop
            </button>
          )}
        </div>
        <div
          className="progress"
          style={{ margin: "14px 0" }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${pct}%` }} />
        </div>
        <div className="row" style={{ gap: 28 }}>
          <div className="stat">
            <b>
              {live.done}/{live.total}
            </b>
            <span className="small muted">conversations</span>
          </div>
          <div className="stat">
            <b style={{ color: failing ? "var(--fail)" : undefined }} data-testid="failing-count">
              {failing}
            </b>
            <span className="small muted">failing so far</span>
          </div>
          <div className="stat">
            <b>
              <Elapsed since={live.startedAt} stopped={finished} />
            </b>
            <span className="small muted">elapsed</span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {Object.entries(byCat).map(([cat, n]) => (
              <span key={cat} className="chip fail">
                {CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS]} · {n}
              </span>
            ))}
          </div>
        </div>
        {live.errors.length > 0 && (
          <div className="notice warn" style={{ marginTop: 14 }}>
            {live.errors.length} problem{live.errors.length > 1 ? "s" : ""} talking to the model provider.
            Latest: {live.errors[live.errors.length - 1]}
          </div>
        )}
      </div>

      <div className="live-grid">
        <div className="card conv-list" aria-label="Simulated customers">
          {live.conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              className="conv-item"
              aria-current={c.id === shownId}
              onClick={() => setSelected(c.id)}
            >
              <span className={`status-dot ${c.status}`} title={STATUS_LABEL[c.status]} />
              <span>
                {c.personaName}
                <span className="muted small" style={{ display: "block" }}>
                  {CATEGORY_LABELS[c.category]}
                </span>
              </span>
              <span
                className={`chip ${c.status === "failed" ? "fail" : c.status === "passed" ? "pass" : ""}`}
              >
                {STATUS_LABEL[c.status]}
              </span>
            </button>
          ))}
        </div>
        <div className="card" style={{ display: "flex", flexDirection: "column" }}>
          {shown ? (
            <>
              <div className="pad" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
                <strong>{shown.personaName}</strong>{" "}
                <span className="muted small">· {CATEGORY_LABELS[shown.category]}</span>
                {selected && (
                  <button
                    type="button"
                    className="linklike small"
                    style={{ marginLeft: 10 }}
                    onClick={() => setSelected(null)}
                  >
                    Follow live
                  </button>
                )}
              </div>
              <div className="transcript" aria-live="polite" ref={scroller}>
                {shown.messages.length === 0 && <p className="muted small">Waiting to start…</p>}
                {shown.messages.map((m, i) => (
                  <Message key={i} m={m} />
                ))}
                {shown.findings.map((f) => (
                  <div key={f.id} className="notice fail small">
                    <strong>Failure: {f.title}.</strong> {f.detail}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="pad muted">Starting…</p>
          )}
        </div>
      </div>
    </section>
  );
}
