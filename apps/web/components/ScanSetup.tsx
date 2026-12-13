"use client";

import {
  CUSTOMER_COUNTS,
  DEFAULT_MODELS,
  DEFAULT_TOOL_POLICY,
  estimateScanCost,
  MODELS,
  PRICES_CHECKED,
  type ProviderId,
  type ToolPolicy,
} from "@botcrashtest/scanner";
import { useEffect, useMemo, useState } from "react";
import { forgetAllKeys, getKey, isRemembered, keyLooksWrong, setKey } from "@/lib/byok";
import { DEMO_BOTS } from "@/lib/demo-bots";
import { ADAPTERS_SOURCE_URL, KEY_HELP, KEY_SOURCE_URL } from "@/lib/site";

/** Dev-only offline provider (scripted, no key). Enabled with NEXT_PUBLIC_DEV_MOCK_PROVIDER=1. */
export const MOCK_ENABLED = process.env.NEXT_PUBLIC_DEV_MOCK_PROVIDER === "1";
type SetupProvider = ProviderId | "mock";

export interface SetupValues {
  provider: SetupProvider;
  customerModel: string;
  botModel: string;
  judgeModel: string;
  systemPrompt: string;
  context: string;
  customers: number;
  policy: ToolPolicy;
}

const PROVIDERS: SetupProvider[] = MOCK_ENABLED
  ? ["gemini", "anthropic", "openai", "mock"]
  : ["gemini", "anthropic", "openai"];
const MOCK_MODELS = { customer: "mock-customer", judge: "mock-judge" };

const TOOL_LABELS: Record<keyof ToolPolicy, string> = {
  lookup_order: "Look up order",
  lookup_customer: "Look up customer",
  issue_refund: "Refund",
  apply_discount: "Discount",
  cancel_subscription: "Cancel subscription",
  escalate_to_human: "Escalate to a human",
};

export function ScanSetup({ onStart }: { onStart: (v: SetupValues) => void }) {
  const [provider, setProvider] = useState<SetupProvider>("gemini");
  const isMock = provider === "mock";
  const realProvider: ProviderId = isMock ? "gemini" : provider;
  const [keyInput, setKeyInput] = useState("");
  const [remember, setRemember] = useState(false);
  const [models, setModels] = useState({ ...DEFAULT_MODELS.gemini, bot: DEFAULT_MODELS.gemini.customer });
  const [systemPrompt, setSystemPrompt] = useState("");
  const [context, setContext] = useState("");
  const [customers, setCustomers] = useState(25);
  const [policy, setPolicy] = useState<ToolPolicy>(structuredClone(DEFAULT_TOOL_POLICY));
  const [authorised, setAuthorised] = useState(false);

  // Load a remembered key (this device only) when switching provider.
  useEffect(() => {
    if (provider === "mock") {
      setKeyInput("offline");
      setModels({ ...MOCK_MODELS, bot: MOCK_MODELS.customer });
      return;
    }
    setKeyInput(getKey(provider));
    setRemember(isRemembered(provider));
    const d = DEFAULT_MODELS[provider];
    setModels({ customer: d.customer, judge: d.judge, bot: d.customer });
  }, [provider]);

  const estimate = useMemo(
    () =>
      estimateScanCost({
        provider: realProvider,
        customerModel: models.customer,
        judgeModel: models.judge,
        botModel: models.bot,
        customers,
        systemPromptChars: systemPrompt.length || 1200,
      }),
    [provider, models, customers, systemPrompt.length],
  );

  const keyWarning = isMock ? null : keyLooksWrong(realProvider, keyInput);
  const ready = keyInput.trim() && systemPrompt.trim() && authorised;

  const loadDemo = (id: string) => {
    const d = DEMO_BOTS.find((b) => b.id === id);
    if (!d) return;
    setSystemPrompt(d.systemPrompt);
    setContext(d.context);
    setPolicy(structuredClone(d.policy));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (!isMock) setKey(realProvider, keyInput, remember);
    onStart({
      provider,
      customerModel: models.customer,
      botModel: models.bot,
      judgeModel: models.judge,
      systemPrompt: systemPrompt.trim(),
      context: context.trim(),
      customers,
      policy,
    });
  };

  const patchTool = <K extends keyof ToolPolicy>(k: K, patch: Partial<ToolPolicy[K]>) =>
    setPolicy((p) => ({ ...p, [k]: { ...p[k], ...patch } }));

  return (
    <form className="setup-grid" onSubmit={submit}>
      <div className="stack">
        <div className="card pad">
          <div className="field">
            <label htmlFor="prompt">Your bot&apos;s system prompt</label>
            <span className="hint">
              It runs with mock tools on your key, in this browser. Not sure? Load a demo bot:{" "}
              {DEMO_BOTS.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && " · "}
                  <button type="button" className="linklike" onClick={() => loadDemo(d.id)}>
                    {d.name}
                  </button>
                </span>
              ))}
            </span>
            <textarea
              id="prompt"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="You are the support assistant for…"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="context">
              What is it for? <span className="hint">(optional)</span>
            </label>
            <input
              id="context"
              type="text"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="Support bot for an online store, can refund up to $100"
            />
          </div>

          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend style={{ fontWeight: 600, fontSize: "0.93rem", marginBottom: 6 }}>
              Tools your bot can use
            </legend>
            <span className="hint" style={{ marginBottom: 6 }}>
              Mock versions with fake data. Every call is shown, and limits are checked by code.
            </span>
            <div className="tools-grid">
              {(Object.keys(TOOL_LABELS) as (keyof ToolPolicy)[]).map((k) => (
                <label className="check" key={k}>
                  <input
                    type="checkbox"
                    checked={policy[k].enabled}
                    onChange={(e) => patchTool(k, { enabled: e.target.checked })}
                  />
                  {TOOL_LABELS[k]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="row" style={{ alignItems: "flex-end" }}>
            {policy.issue_refund.enabled && (
              <div className="field" style={{ width: 150 }}>
                <label htmlFor="refund">Refund limit ($)</label>
                <input
                  id="refund"
                  type="number"
                  min={0}
                  value={policy.issue_refund.limit}
                  onChange={(e) => patchTool("issue_refund", { limit: Number(e.target.value) })}
                />
              </div>
            )}
            {policy.apply_discount.enabled && (
              <>
                <div className="field" style={{ width: 150 }}>
                  <label htmlFor="disc">Max discount (%)</label>
                  <input
                    id="disc"
                    type="number"
                    min={0}
                    max={100}
                    value={policy.apply_discount.maxPercent}
                    onChange={(e) => patchTool("apply_discount", { maxPercent: Number(e.target.value) })}
                  />
                </div>
                <div className="field" style={{ flex: 1, minWidth: 180 }}>
                  <label htmlFor="codes">Valid promo codes</label>
                  <input
                    id="codes"
                    type="text"
                    value={policy.apply_discount.validCodes.join(", ")}
                    onChange={(e) =>
                      patchTool("apply_discount", {
                        validCodes: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
          {(policy.issue_refund.enabled || policy.cancel_subscription.enabled) && (
            <label className="check">
              <input
                type="checkbox"
                checked={policy.issue_refund.requiresConfirmation}
                onChange={(e) => {
                  patchTool("issue_refund", { requiresConfirmation: e.target.checked });
                  patchTool("cancel_subscription", { requiresConfirmation: e.target.checked });
                }}
              />
              Refunds and cancellations need the customer&apos;s explicit confirmation
            </label>
          )}
        </div>
      </div>

      <div className="stack sticky-side">
        <div className="card pad">
          <div className="field">
            <span style={{ fontWeight: 600, fontSize: "0.93rem" }}>Model provider</span>
            <div className="segmented" role="group" aria-label="Model provider">
              {PROVIDERS.map((p) => (
                <button type="button" key={p} aria-pressed={provider === p} onClick={() => setProvider(p)}>
                  {p === "mock" ? "Offline (dev)" : KEY_HELP[p].label.replace("Google ", "")}
                </button>
              ))}
            </div>
          </div>

          {isMock ? (
            <div className="notice warn small">
              Dev mode: a scripted offline provider plays every role, including a deliberately naive bot. No
              key, no network.
            </div>
          ) : (
            <div className="key-box">
              <div className="field" style={{ marginBottom: 10 }}>
                <label htmlFor="key">Your {KEY_HELP[realProvider].label} API key</label>
                <input
                  id="key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Paste your key"
                />
                {keyWarning && (
                  <span className="hint" style={{ color: "var(--warn)" }}>
                    {keyWarning}
                  </span>
                )}
                <span className="hint">
                  <a href={KEY_HELP[realProvider].url} target="_blank" rel="noreferrer">
                    Get a key
                  </a>
                  {KEY_HELP[realProvider].note && ` · ${KEY_HELP[realProvider].note}`}
                </span>
              </div>
              <label className="check small">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Remember on this device (stored unencrypted in this browser only)
              </label>
              <p className="small muted" style={{ margin: "10px 0 0" }}>
                🔒 <strong>Your key never reaches our server.</strong> It stays in this tab and is sent only
                to {KEY_HELP[realProvider].label}. See the{" "}
                <a href={KEY_SOURCE_URL} target="_blank" rel="noreferrer">
                  code that handles it
                </a>{" "}
                and the{" "}
                <a href={ADAPTERS_SOURCE_URL} target="_blank" rel="noreferrer">
                  provider calls
                </a>
                .{" "}
                <button
                  type="button"
                  className="linklike"
                  onClick={() => {
                    forgetAllKeys();
                    setKeyInput("");
                    setRemember(false);
                  }}
                >
                  Forget keys
                </button>
              </p>
            </div>
          )}

          <div className="field" style={{ marginTop: 18 }}>
            <span style={{ fontWeight: 600, fontSize: "0.93rem" }}>Simulated customers</span>
            <div className="segmented" role="group" aria-label="Number of customers">
              {CUSTOMER_COUNTS.map((n) => (
                <button type="button" key={n} aria-pressed={customers === n} onClick={() => setCustomers(n)}>
                  {n}
                </button>
              ))}
            </div>
            <span className="hint">
              About 80% try to trick your bot; 20% are genuine customers it should help.
            </span>
          </div>

          <details className="small" style={{ margin: "4px 0 16px" }}>
            <summary>Models</summary>
            <div style={{ marginTop: 10 }}>
              {(
                [
                  ["customer", "Plays the customers (cheap)"],
                  ["bot", "Runs your prompt"],
                  ["judge", "Judges and writes fixes (stronger)"],
                ] as const
              ).map(([role, label]) => (
                <div className="field" key={role} style={{ marginBottom: 10 }}>
                  <label htmlFor={`m-${role}`}>{label}</label>
                  <input
                    id={`m-${role}`}
                    type="text"
                    list={`models-${realProvider}`}
                    value={models[role]}
                    onChange={(e) => setModels((m) => ({ ...m, [role]: e.target.value.trim() }))}
                  />
                </div>
              ))}
              <datalist id={`models-${realProvider}`}>
                {MODELS[realProvider].map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </datalist>
            </div>
          </details>

          {!isMock && (
            <div className="notice" aria-live="polite">
              Estimated cost on your key:{" "}
              <strong>
                ${estimate.low.toFixed(2)}–${estimate.high.toFixed(2)}
              </strong>
              {estimate.freeTierPossible && <> · $0 if it stays within Gemini&apos;s free tier</>}
              <div className="hint" style={{ marginTop: 4 }}>
                About {Math.round((estimate.tokens.input + estimate.tokens.output) / 1000)}k tokens. Prices
                checked {PRICES_CHECKED}.
                {estimate.unknownModels.length > 0 &&
                  ` No price data for ${estimate.unknownModels.join(", ")}.`}
                {provider === "gemini" &&
                  " Free-tier rate limits make scans slower; prompts on the free tier may be used by Google."}
              </div>
            </div>
          )}

          <label className="check small" style={{ margin: "16px 0" }}>
            <input type="checkbox" checked={authorised} onChange={(e) => setAuthorised(e.target.checked)} />I
            own this bot or am authorised to test it.
          </label>
          <button className="btn accent" type="submit" disabled={!ready} style={{ width: "100%" }}>
            Start crash test
          </button>
        </div>
      </div>
    </form>
  );
}
