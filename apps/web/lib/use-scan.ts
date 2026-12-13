"use client";

import { runScan, type Report, type ScanEvent, type ScanOptions } from "@botcrashtest/scanner";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialLiveState, liveReducer } from "./scan-state";

/** Runs a scan in this tab and exposes live state, batching events so the UI stays smooth. */
export function useScan() {
  const [live, dispatch] = useReducer(liveReducer, initialLiveState);
  const [report, setReport] = useState<Report | null>(null);
  const queue = useRef<ScanEvent[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const abort = useRef<AbortController | null>(null);

  const flush = useCallback(() => {
    if (!queue.current.length) return;
    const events = queue.current;
    queue.current = [];
    dispatch({ type: "events", events });
  }, []);

  useEffect(() => () => abort.current?.abort(), []);

  // Warn before leaving the page mid-scan.
  useEffect(() => {
    if (live.phase !== "running" && live.phase !== "fixing") return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [live.phase]);

  const start = useCallback(
    async (opts: Omit<ScanOptions, "onEvent" | "signal">) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setReport(null);
      dispatch({ type: "reset" });
      timer.current = setInterval(flush, 120);
      try {
        const r = await runScan({ ...opts, signal: ac.signal, onEvent: (e) => queue.current.push(e) });
        flush();
        setReport(r);
        dispatch({ type: "phase", phase: "done" });
        return r;
      } catch (err) {
        flush();
        if ((err as Error)?.name === "AbortError") dispatch({ type: "phase", phase: "cancelled" });
        else dispatch({ type: "phase", phase: "error", error: (err as Error)?.message ?? String(err) });
        return null;
      } finally {
        if (timer.current) clearInterval(timer.current);
      }
    },
    [flush],
  );

  const cancel = useCallback(() => abort.current?.abort(), []);
  const reset = useCallback(() => {
    abort.current?.abort();
    setReport(null);
    dispatch({ type: "reset" });
  }, []);

  return { live, report, start, cancel, reset };
}
