"use client";

import {
  createMockClient,
  createPromptTarget,
  simulatedResponder,
  type LLMClient,
} from "@botcrashtest/scanner";
import { useState } from "react";
import { LiveScanView } from "@/components/LiveScanView";
import { ReportView } from "@/components/ReportView";
import { ScanSetup, type SetupValues } from "@/components/ScanSetup";
import { createBrowserClient } from "@/lib/byok";
import { useScan } from "@/lib/use-scan";

/** Dev-only: add network-like latency to the offline provider so the live view can be checked. */
function withLatency(client: LLMClient, ms = 450): LLMClient {
  return {
    ...client,
    complete: async (req) => {
      await new Promise((r) => setTimeout(r, ms * (0.5 + Math.random())));
      return client.complete(req);
    },
  };
}

export function ScanApp() {
  const { live, report, start, cancel, reset } = useScan();
  const [setupError, setSetupError] = useState<string | null>(null);

  const onStart = (v: SetupValues) => {
    setSetupError(null);
    try {
      const make = (model: string): LLMClient =>
        v.provider === "mock"
          ? withLatency(createMockClient(simulatedResponder, model))
          : createBrowserClient(v.provider, model);
      const customerClient = make(v.customerModel);
      const judgeClient = make(v.judgeModel);
      const botClient = v.botModel === v.customerModel ? customerClient : make(v.botModel);
      const freeTier = v.provider === "gemini";
      void start({
        target: createPromptTarget({
          client: botClient,
          systemPrompt: v.systemPrompt,
          policy: v.policy,
          label: "System prompt",
        }),
        customerClient,
        judgeClient,
        botModel: v.botModel,
        customers: v.customers,
        businessContext: v.context,
        // Gemini's free tier allows few requests per minute; go gently there.
        concurrency: freeTier ? 2 : 4,
        requestsPerMinute: freeTier ? 12 : undefined,
      });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSetupError((err as Error).message);
    }
  };

  if (live.phase === "idle") {
    return (
      <>
        {setupError && (
          <div className="notice fail" style={{ marginBottom: 16 }}>
            {setupError}
          </div>
        )}
        <ScanSetup onStart={onStart} />
      </>
    );
  }

  return (
    <div className="stack">
      {report ? (
        <ReportView
          report={report}
          actions={
            <button type="button" className="btn small ghost" onClick={reset}>
              New scan
            </button>
          }
        />
      ) : (
        live.phase !== "running" &&
        live.phase !== "fixing" && (
          <div className={`notice ${live.phase === "error" ? "fail" : "warn"}`}>
            {live.phase === "cancelled"
              ? "Scan stopped."
              : `The scan failed: ${live.errors[live.errors.length - 1] ?? "unknown error"}`}{" "}
            <button type="button" className="linklike" onClick={reset}>
              Start again
            </button>
          </div>
        )
      )}
      {report ? (
        <details className="card pad">
          <summary>Replay the conversations</summary>
          <div style={{ marginTop: 14 }}>
            <LiveScanView live={live} />
          </div>
        </details>
      ) : (
        <LiveScanView live={live} onCancel={cancel} />
      )}
    </div>
  );
}
