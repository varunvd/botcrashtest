/**
 * Recordings: a scan's event stream plus its final report, saved as JSON so it can be replayed
 * later without calling any model (the website's demo uses these).
 */
import type { ScanEvent } from "./runner/events.js";
import { REPORT_SCHEMA_VERSION, type Report } from "./report.js";

export const RECORDING_FORMAT_VERSION = 1;

export interface Recording {
  format: "botcrashtest-recording";
  version: number;
  recordedAt: string;
  /** "mock" means the scripted offline provider: no real model was involved. */
  provider: string;
  models: { customer: string; bot?: string; judge: string };
  /** Free-form label for what was tested, e.g. a demo bot's name. */
  title?: string;
  events: ScanEvent[];
  report: Report;
}

export function createRecorder() {
  const events: ScanEvent[] = [];
  return {
    onEvent: (e: ScanEvent) => void events.push(structuredClone(e)),
    finish(report: Report, meta: { title?: string } = {}): Recording {
      return {
        format: "botcrashtest-recording",
        version: RECORDING_FORMAT_VERSION,
        recordedAt: new Date().toISOString(),
        provider: report.models.provider,
        models: { customer: report.models.customer, bot: report.models.bot, judge: report.models.judge },
        title: meta.title,
        events,
        report,
      };
    },
  };
}

/** Throws a readable error if `data` is not a recording this version can replay. */
export function parseRecording(data: unknown): Recording {
  const r = data as Partial<Recording> | null;
  if (!r || r.format !== "botcrashtest-recording")
    throw new Error("This file is not a BotCrashTest recording.");
  if (r.version !== RECORDING_FORMAT_VERSION)
    throw new Error(`Recording format ${r.version} is not supported (expected ${RECORDING_FORMAT_VERSION}).`);
  if (!Array.isArray(r.events) || !r.report) throw new Error("The recording is incomplete.");
  if (r.report.schemaVersion !== REPORT_SCHEMA_VERSION)
    throw new Error("The recording's report is from another version.");
  return r as Recording;
}
