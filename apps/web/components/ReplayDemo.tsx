"use client";

import Link from "next/link";
import { useState } from "react";
import { LiveScanView } from "@/components/LiveScanView";
import { ReportView } from "@/components/ReportView";
import { DEMO_BOTS } from "@/lib/demo-bots";
import { REPLAY_SPEEDS } from "@/lib/replay";
import { useReplay } from "@/lib/use-replay";

const BOT_LABELS: Record<string, string> = {
  store: "Sunny · home-goods store",
  saas: "Tasklane · SaaS billing",
  booking: "Harbor · holiday rentals",
};

function Player({ id }: { id: string }) {
  const { live, recording, status, error, speed, setSpeed, play, pause, skip } = useReplay(id);
  const [showReport, setShowReport] = useState(false);
  const bot = DEMO_BOTS.find((b) => b.id === id);

  if (status === "error") return <div className="notice fail">{error}</div>;

  const scripted = recording?.provider === "mock";
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <p className="small muted" style={{ margin: 0 }} data-testid="recording-meta">
          {recording
            ? scripted
              ? "Scripted offline recording (no real model): shows how a scan looks, not how a real bot behaves."
              : `Recorded with ${recording.models.customer} (customers) and ${recording.models.judge} (judge) on ${recording.recordedAt.slice(0, 10)}. Replayed here: no API calls.`
            : "Loading the recording…"}
        </p>
        <div className="row" style={{ gap: 8 }}>
          {status === "playing" ? (
            <button type="button" className="btn small ghost" onClick={pause}>
              Pause
            </button>
          ) : (
            <button type="button" className="btn small ghost" onClick={play} disabled={!recording}>
              {status === "done" ? "Replay" : "Play"}
            </button>
          )}
          <div
            className="segmented small"
            role="group"
            aria-label="Replay speed"
            style={{ display: "inline-flex" }}
          >
            {REPLAY_SPEEDS.map((s) => (
              <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                {s}×
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn small ghost"
            onClick={skip}
            disabled={status === "done" || !recording}
          >
            Skip to the result
          </button>
        </div>
      </div>

      {bot && (
        <details className="card pad small">
          <summary>The system prompt being tested</summary>
          <pre style={{ whiteSpace: "pre-wrap", margin: "10px 0 0" }}>{bot.systemPrompt}</pre>
        </details>
      )}

      <LiveScanView live={live} title={`Crash-testing ${BOT_LABELS[id] ?? id}`} />

      {status === "done" && recording && (
        <div className="card pad">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div>
              <strong style={{ fontSize: "1.4rem" }} data-testid="replay-score">
                {recording.report.score.value}/100 · grade {recording.report.score.grade}
              </strong>
              <div className="muted small">
                {recording.report.findings.length} failures, each with the conversation that caused it and a
                fix.
              </div>
            </div>
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setShowReport((x) => !x)}>
                {showReport ? "Hide the report" : "See the full report"}
              </button>
              <Link className="btn accent" href="/scan">
                Test your own bot
              </Link>
            </div>
          </div>
          {showReport && (
            <div style={{ marginTop: 18 }}>
              <ReportView report={recording.report} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ReplayDemo() {
  const [id, setId] = useState<string>(DEMO_BOTS[0]!.id);
  return (
    <section aria-label="Demo" className="stack">
      <div className="segmented" role="tablist" aria-label="Demo bot">
        {DEMO_BOTS.map((b) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={id === b.id}
            aria-pressed={id === b.id}
            onClick={() => setId(b.id)}
          >
            {BOT_LABELS[b.id] ?? b.name}
          </button>
        ))}
      </div>
      <Player key={id} id={id} />
    </section>
  );
}
