"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signInHref, useMe } from "@/lib/use-me";

interface Row {
  id: string;
  title: string;
  score: number;
  grade: string;
  createdAt: string;
}

function DeleteAccount() {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const del = async () => {
    if (
      !window.confirm(
        "Delete your BotCrashTest account and every report you shared? Links and badges stop working. This can't be undone.",
      )
    )
      return;
    setState("busy");
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) window.location.href = "/?account=deleted";
    else setState("error");
  };
  return (
    <div className="card pad small" style={{ marginTop: 28 }}>
      <strong>Delete your account</strong>
      <p className="muted" style={{ margin: "4px 0 10px" }}>
        Removes your GitHub username and every report you shared. Download any reports you want to keep first.
      </p>
      <button type="button" className="btn small danger" onClick={del} disabled={state === "busy"}>
        {state === "error" ? "That didn't work. Try again" : "Delete my account and reports"}
      </button>
    </div>
  );
}

export function HistoryList() {
  const me = useMe();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (!me?.user) return;
    fetch("/api/reports", { cache: "no-store" })
      .then(async (r) => {
        const body = (await r.json()) as { reports?: Row[]; error?: string };
        if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
        setRows(body.reports ?? []);
      })
      .catch((e: Error) => setError(e.message));
  }, [me?.user]);

  if (!me) return <p className="muted">Loading…</p>;
  if (!me.signIn) return <p className="notice">Sign-in isn&apos;t set up on this server.</p>;
  if (!me.user)
    return (
      <a className="btn accent" href={signInHref("/history")}>
        Sign in with GitHub
      </a>
    );
  if (error) return <div className="notice warn">{error}</div>;
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length)
    return (
      <>
        <p className="notice">
          Nothing shared yet. Run a <Link href="/scan">crash test</Link> and share the report.
        </p>
        <DeleteAccount />
      </>
    );

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  const remove = async (id: string) => {
    if (!window.confirm("Delete this shared report? The link and badge will stop working.")) return;
    const res = await fetch(`/api/reports/${id}`, { method: "DELETE" });
    if (res.ok) {
      setRows((r) => r?.filter((x) => x.id !== id) ?? null);
      setPicked((p) => p.filter((x) => x !== id));
    } else setError("Couldn't delete that report. Try again.");
  };
  // Compare oldest → newest.
  const [a, b] = [...picked].sort(
    (x, y) => rows.findIndex((r) => r.id === y) - rows.findIndex((r) => r.id === x),
  );

  return (
    <div className="stack">
      <div className="row">
        {picked.length === 2 ? (
          <Link className="btn accent" href={`/compare?a=${a}&b=${b}`}>
            Compare the two ticked reports
          </Link>
        ) : (
          <span className="small muted">Tick two reports to compare them.</span>
        )}
      </div>
      <div className="card">
        <table className="cat-table" style={{ margin: 0 }}>
          <thead>
            <tr>
              <th aria-label="Compare" />
              <th>Bot</th>
              <th>Score</th>
              <th>Shared</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Compare ${r.title}`}
                    checked={picked.includes(r.id)}
                    onChange={() => toggle(r.id)}
                  />
                </td>
                <td>
                  <Link href={`/r/${r.id}`}>{r.title}</Link>
                </td>
                <td>
                  <span className={`chip grade-${r.grade}`}>
                    {r.score} · {r.grade}
                  </span>
                </td>
                <td className="small muted">{r.createdAt.slice(0, 10)}</td>
                <td>
                  <button type="button" className="linklike small" onClick={() => remove(r.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DeleteAccount />
    </div>
  );
}
