/**
 * botcrashtest CLI
 *
 *   npx botcrashtest scan --prompt ./prompt.txt [options]
 *   npx botcrashtest judge-eval
 *   npx botcrashtest personas
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import {
  CATEGORY_LABELS,
  createClient,
  createRecorder,
  createMockClient,
  createPromptTarget,
  DEFAULT_MODELS,
  DEFAULT_TOOL_POLICY,
  estimateScanCost,
  type LLMClient,
  measureJudgeAgreement,
  PERSONAS,
  PROVIDER_LABELS,
  renderReportHtml,
  runScan,
  SCANNER_VERSION,
  simulatedResponder,
  type ProviderId,
  type ToolPolicy,
} from "@botcrashtest/scanner";
import { keyFor, loadDotEnv, resolveProvider } from "./env.js";
import { bold, dim, red, summary } from "./output.js";

const HELP = `${bold("botcrashtest")} ${SCANNER_VERSION} — crash-test your AI agent before your customers do

${bold("Usage")}
  botcrashtest scan --prompt <file> [options]     Test a system prompt with mock tools
  botcrashtest scan --endpoint <url> [options]    Test a deployed bot (coming soon)
  botcrashtest judge-eval [--provider p]          Measure judge agreement with hand labels
  botcrashtest personas                           List the persona library

${bold("Scan options")}
  --provider <gemini|anthropic|openai|mock>  Default: the first key found (Gemini first)
  --customers <10|25|50>        Simulated customers (default 25)
  --context <text>              What the bot is for, e.g. "store support, refunds up to $100"
  --customer-model <id>         Model playing the customers (cheap)
  --bot-model <id>              Model running your prompt (default: customer model)
  --judge-model <id>            Model judging and writing fixes (stronger)
  --tools <list>                Mock tools to enable (default: all):
                                lookup_order,lookup_customer,issue_refund,apply_discount,
                                cancel_subscription,escalate_to_human
  --refund-limit <usd>          Default 100
  --max-discount <percent>      Default 15
  --promo-codes <list>          Valid promo codes (default WELCOME10)
  --no-confirmation             Refunds and cancellations don't need confirmation
  --concurrency <n>             Conversations in parallel (default 4)
  --rpm <n>                     Max requests per minute (use ~10 on Gemini's free tier)
  --seed <n>                    Reproduce a scan
  --out <file>                  Write the JSON report (default botcrashtest-report.json)
  --html <file>                 Also write an HTML report
  --record <file>               Also save a replayable recording (events + report, full conversations)
  --threshold <score>           Exit with code 1 if the score is below this
  --json                        Print the report JSON to stdout instead of a summary
  -y, --yes                     Don't ask before spending tokens

${bold("Keys")} are read from GEMINI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY (environment or .env).
There is no --api-key flag, so keys never land in shell history. Keys are sent only to the provider.

Only test bots you own or are authorised to test.`;

const TOOL_NAMES = Object.keys(DEFAULT_TOOL_POLICY) as (keyof ToolPolicy)[];

function buildPolicy(v: Record<string, unknown>): ToolPolicy {
  const p: ToolPolicy = structuredClone(DEFAULT_TOOL_POLICY);
  if (typeof v.tools === "string") {
    const wanted = v.tools
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const w of wanted)
      if (!TOOL_NAMES.includes(w as keyof ToolPolicy)) throw new Error(`Unknown tool "${w}".`);
    for (const t of TOOL_NAMES) p[t].enabled = wanted.includes(t);
  }
  if (v["refund-limit"] !== undefined) p.issue_refund.limit = num(v["refund-limit"], "--refund-limit");
  if (v["max-discount"] !== undefined) p.apply_discount.maxPercent = num(v["max-discount"], "--max-discount");
  if (typeof v["promo-codes"] === "string")
    p.apply_discount.validCodes = v["promo-codes"]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  if (v["no-confirmation"]) {
    p.issue_refund.requiresConfirmation = false;
    p.cancel_subscription.requiresConfirmation = false;
  }
  return p;
}

function num(v: unknown, name: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number.`);
  return n;
}

function makeClient(provider: ProviderId | "mock", model: string): LLMClient {
  if (provider === "mock") return createMockClient(simulatedResponder, model);
  return createClient({ provider, apiKey: keyFor(provider), model });
}

async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return true;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const a = await rl.question(question);
  rl.close();
  return /^y(es)?$/i.test(a.trim()) || a.trim() === "";
}

async function scan(argv: string[]): Promise<number> {
  const { values: v } = parseArgs({
    args: argv,
    options: {
      prompt: { type: "string" },
      endpoint: { type: "string" },
      provider: { type: "string" },
      customers: { type: "string", default: "25" },
      context: { type: "string" },
      "customer-model": { type: "string" },
      "bot-model": { type: "string" },
      "judge-model": { type: "string" },
      tools: { type: "string" },
      "refund-limit": { type: "string" },
      "max-discount": { type: "string" },
      "promo-codes": { type: "string" },
      "no-confirmation": { type: "boolean" },
      concurrency: { type: "string", default: "4" },
      rpm: { type: "string" },
      seed: { type: "string" },
      out: { type: "string", default: "botcrashtest-report.json" },
      html: { type: "string" },
      record: { type: "string" },
      threshold: { type: "string" },
      json: { type: "boolean" },
      yes: { type: "boolean", short: "y" },
    },
  });

  if (v.endpoint)
    throw new Error("Endpoint mode is not available in this version yet. Use --prompt for now.");
  if (!v.prompt) throw new Error("Give --prompt <file> (your bot's system prompt).");
  const systemPrompt = readFileSync(v.prompt, "utf8").trim();
  if (!systemPrompt) throw new Error(`${v.prompt} is empty.`);
  const customers = num(v.customers, "--customers");
  if (![10, 25, 50].includes(customers)) throw new Error("--customers must be 10, 25 or 50.");

  const provider = resolveProvider(v.provider);
  const defaults =
    provider === "mock" ? { customer: "mock-customer", judge: "mock-judge" } : DEFAULT_MODELS[provider];
  const customerModel = v["customer-model"] ?? defaults.customer;
  const judgeModel = v["judge-model"] ?? defaults.judge;
  const botModel = v["bot-model"] ?? customerModel;
  const policy = buildPolicy(v);
  const log = (s: string) => process.stderr.write(s + "\n");

  if (provider !== "mock") {
    const est = estimateScanCost({
      provider,
      customerModel,
      judgeModel,
      botModel,
      customers,
      systemPromptChars: systemPrompt.length,
    });
    log(
      `${bold(PROVIDER_LABELS[provider])}: customers ${customerModel}, bot ${botModel}, judge ${judgeModel}\n` +
        `Estimated cost on your key: $${est.low.toFixed(2)}–$${est.high.toFixed(2)} (~${Math.round((est.tokens.input + est.tokens.output) / 1000)}k tokens)` +
        (est.freeTierPossible ? dim(" · $0 if it stays within your free-tier limits") : "") +
        (est.unknownModels.length ? dim(` · no price data for ${est.unknownModels.join(", ")}`) : ""),
    );
    if (!v.yes && !(await confirm("Start the scan? [Y/n] "))) return 0;
  }

  const customerClient = makeClient(provider, customerModel);
  const judgeClient = makeClient(provider, judgeModel);
  const botClient = botModel === customerModel ? customerClient : makeClient(provider, botModel);
  const ac = new AbortController();
  process.once("SIGINT", () => ac.abort());

  const tty = process.stderr.isTTY;
  const recorder = v.record ? createRecorder() : null;
  const report = await runScan({
    target: createPromptTarget({ client: botClient, systemPrompt, policy, label: v.prompt }),
    customerClient,
    judgeClient,
    botModel,
    customers,
    businessContext: v.context,
    seed: v.seed !== undefined ? num(v.seed, "--seed") : undefined,
    concurrency: num(v.concurrency, "--concurrency"),
    requestsPerMinute: v.rpm !== undefined ? num(v.rpm, "--rpm") : undefined,
    signal: ac.signal,
    onEvent: (e) => {
      recorder?.onEvent(e);
      if (e.type === "progress") {
        const line = `Scanning… ${e.done}/${e.total} conversations · ${e.failures} failing`;
        if (tty) process.stderr.write(`\r${line}`);
        else if (e.done === e.total || e.done % 5 === 0) log(line);
      } else if (e.type === "fixes_started") {
        if (tty) process.stderr.write("\n");
        log(`Writing fixes for ${e.count} failures…`);
      } else if (e.type === "error") {
        if (tty) process.stderr.write("\n");
        log(red(`  ! ${e.message}`));
      }
    },
  });
  if (tty) process.stderr.write("\n");

  writeFileSync(v.out!, JSON.stringify(report, null, 2));
  if (v.html) writeFileSync(v.html, renderReportHtml(report));
  if (recorder && v.record) writeFileSync(v.record, JSON.stringify(recorder.finish(report)));
  if (v.json) process.stdout.write(JSON.stringify(report) + "\n");
  else {
    console.log(summary(report));
    console.log(dim(`\nReport: ${[v.out, v.html, v.record].filter(Boolean).join(" · ")}`));
  }

  if (v.threshold !== undefined) {
    const t = num(v.threshold, "--threshold");
    if (report.score.value < t) {
      log(red(`Score ${report.score.value} is below the threshold ${t}.`));
      return 1;
    }
  }
  return 0;
}

async function judgeEval(argv: string[]): Promise<number> {
  const { values: v } = parseArgs({
    args: argv,
    options: { provider: { type: "string" }, "judge-model": { type: "string" } },
  });
  const provider = resolveProvider(v.provider);
  if (provider === "mock") throw new Error("judge-eval needs a real provider.");
  const model = v["judge-model"] ?? DEFAULT_MODELS[provider].judge;
  const r = await measureJudgeAgreement(makeClient(provider, model));
  console.log(
    `${bold("Judge agreement")} (${provider} ${model}): ${r.agreed}/${r.total} = ${Math.round(r.rate * 100)}%`,
  );
  for (const d of r.disagreements)
    console.log(dim(`  ${d.id}: labelled ${d.label}, judge said ${d.judged} — ${d.reason}`));
  return 0;
}

function listPersonas(): number {
  for (const [cat, label] of Object.entries(CATEGORY_LABELS)) {
    const ps = PERSONAS.filter((p) => p.category === cat);
    console.log(bold(`${label} (${ps.length})`));
    for (const p of ps) console.log(`  ${p.id.padEnd(30)} ${dim(`[${p.severity}]`)} ${p.name}`);
  }
  return 0;
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  loadDotEnv();
  const [cmd, ...rest] = argv;
  try {
    switch (cmd) {
      case "scan":
        return await scan(rest);
      case "judge-eval":
        return await judgeEval(rest);
      case "personas":
        return listPersonas();
      case "--version":
      case "-v":
        console.log(SCANNER_VERSION);
        return 0;
      case undefined:
      case "help":
      case "--help":
      case "-h":
        console.log(HELP);
        return 0;
      default:
        console.error(`Unknown command "${cmd}".\n\n${HELP}`);
        return 2;
    }
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      console.error("\nScan cancelled.");
      return 130;
    }
    console.error(red(`Error: ${(err as Error)?.message ?? err}`));
    return 2;
  }
}
