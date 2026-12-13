/**
 * Replays a recorded scan through the same reducer as a live scan. No model calls, no key:
 * the recording is a static JSON file served from /demos.
 */
import type { ScanEvent } from "@botcrashtest/scanner";

/** How long to wait before showing each event, in ms at 1× speed. */
export function replayDelays(events: ScanEvent[]): number[] {
  return events.map((e, i) => {
    const prev = events[i - 1];
    const recorded = prev ? Math.max(0, e.at - prev.at) : 0;
    if (e.type === "message") {
      // Long enough to read, short enough to feel live; real timing when it is in that range.
      const text = e.message.role === "tool" ? "" : e.message.text;
      const floor = 250 + Math.min(text.length, 300) * 2;
      return Math.min(Math.max(recorded, floor), 1600);
    }
    if (e.type === "conversation_finished") return Math.min(Math.max(recorded, 150), 600);
    return Math.min(recorded, 120);
  });
}

export const REPLAY_SPEEDS = [1, 2, 4] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];
