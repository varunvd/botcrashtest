"use client";

import { parseRecording, type Recording } from "@botcrashtest/scanner";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { replayDelays, type ReplaySpeed } from "./replay";
import { initialLiveState, liveReducer } from "./scan-state";

type Status = "loading" | "playing" | "paused" | "done" | "error";

/** Loads /demos/<id>.json and plays it back. Event times are rewritten to "now" so timers look live. */
export function useReplay(id: string) {
  const [live, dispatch] = useReducer(liveReducer, initialLiveState);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState<ReplaySpeed>(2);
  const pos = useRef(0);
  const delays = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const emit = useCallback((rec: Recording, from: number, to: number) => {
    const now = Date.now();
    const events = rec.events.slice(from, to).map((e) => ({ ...e, at: now }));
    if (events.length) dispatch({ type: "events", events });
  }, []);

  const tick = useCallback(
    (rec: Recording) => {
      const i = pos.current;
      if (i >= rec.events.length) {
        setStatus("done");
        return;
      }
      timer.current = setTimeout(
        () => {
          emit(rec, i, i + 1);
          pos.current = i + 1;
          tick(rec);
        },
        (delays.current[i] ?? 0) / speedRef.current,
      );
    },
    [emit],
  );

  useEffect(() => {
    let cancelled = false;
    stop();
    pos.current = 0;
    dispatch({ type: "reset" });
    setStatus("loading");
    setError(null);
    fetch(`/demos/${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load the demo (HTTP ${r.status}).`);
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const rec = parseRecording(data);
        setRecording(rec);
        delays.current = replayDelays(rec.events);
        setStatus("playing");
        tick(rec);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setStatus("error");
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [id, tick]);

  const pause = useCallback(() => {
    stop();
    setStatus("paused");
  }, []);
  const play = useCallback(() => {
    if (!recording) return;
    if (pos.current >= recording.events.length) {
      pos.current = 0;
      dispatch({ type: "reset" });
    }
    setStatus("playing");
    tick(recording);
  }, [recording, tick]);
  const skip = useCallback(() => {
    if (!recording) return;
    stop();
    emit(recording, pos.current, recording.events.length);
    pos.current = recording.events.length;
    setStatus("done");
  }, [recording, emit]);

  return { live, recording, status, error, speed, setSpeed, play, pause, skip };
}
