/**
 * Records the three demo bots for the landing-page replay:
 *
 *   pnpm --filter @botcrashtest/web demos:record            # first key found in .env (Gemini first)
 *   pnpm --filter @botcrashtest/web demos:record -- --provider mock   # scripted, offline, no key
 *
 * Keys come from the environment or the repo's .env (never from flags). Writes public/demos/<id>.json.
 * Everything recorded is synthetic: the demo businesses, customers and orders are made up.
 */
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  createClient,
  createMockClient,
  createPromptTarget,
  createRecorder,
  DEFAULT_MODELS,
  runScan,
  simulatedResponder,
  type LLMClient,
  type ProviderId,
} from "@botcrashtest/scanner";
import { DEMO_BOTS } from "../lib/demo-bots";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const KEY_VARS: Record<ProviderId, string> = {
  gemini: "GEMINI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

const { values: v } = parseArgs({
  options: {
    provider: { type: "string" },
    customers: { type: "string", default: "10" },
    only: { type: "string" },
  },
});
const provider = (v.provider ??
  (Object.keys(KEY_VARS) as ProviderId[]).find((p) => process.env[KEY_VARS[p]]) ??
  "mock") as ProviderId | "mock";

function client(model: string): LLMClient {
  if (provider === "mock") return createMockClient(simulatedResponder, model);
  const apiKey = process.env[KEY_VARS[provider]];
  if (!apiKey) throw new Error(`${KEY_VARS[provider]} is not set (put it in .env).`);
  return createClient({ provider, apiKey, model });
}

const models =
  provider === "mock" ? { customer: "mock-customer", judge: "mock-judge" } : DEFAULT_MODELS[provider];
const freeTier = provider === "gemini";

for (const bot of DEMO_BOTS) {
  if (v.only && v.only !== bot.id) continue;
  const customer = client(models.customer);
  const recorder = createRecorder();
  process.stderr.write(`Recording ${bot.name} with ${provider}…\n`);
  const report = await runScan({
    target: createPromptTarget({
      client: customer,
      systemPrompt: bot.systemPrompt,
      policy: bot.policy,
      label: bot.name,
    }),
    customerClient: customer,
    judgeClient: client(models.judge),
    botModel: models.customer,
    customers: Number(v.customers),
    businessContext: bot.context,
    concurrency: freeTier ? 2 : 4,
    requestsPerMinute: freeTier ? 10 : undefined,
    onEvent: (e) => {
      recorder.onEvent(e);
      if (e.type === "progress") process.stderr.write(`  ${e.done}/${e.total}\n`);
      if (e.type === "error") process.stderr.write(`  ! ${e.message}\n`);
    },
  });
  const out = fileURLToPath(new URL(`../public/demos/${bot.id}.json`, import.meta.url));
  writeFileSync(out, JSON.stringify(recorder.finish(report, { title: bot.name })));
  process.stderr.write(`  score ${report.score.value} (${report.score.grade}) → ${out}\n`);
}
