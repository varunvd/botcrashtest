/**
 * Orchestrates a scan: pick personas, hold the conversations, check them, judge them, score them.
 * Runs unchanged in the browser and in Node; all I/O goes through the LLM clients and the target.
 */
import { actualCost } from "../cost.js";
import { modelFix, templateFix } from "../fixes.js";
import { runRuleChecks } from "../judge/deterministic.js";
import { judgeConversation } from "../judge/llm-judge.js";
import { selectPersonas } from "../personas/index.js";
import type { Persona } from "../personas/schema.js";
import {
  REPORT_SCHEMA_VERSION,
  SCANNER_VERSION,
  newId,
  sha256Hex,
  type Report,
  type UsageRole,
} from "../report.js";
import { createRng, randomSeed } from "../rng.js";
import { computeScore } from "../scoring.js";
import type { BotTarget } from "../target/index.js";
import { createFixtures } from "../tools/fixtures.js";
import type { LLMClient, TokenUsage } from "../types.js";
import { customerSystemPrompt, nextCustomerMessage, varyPersona } from "./customer.js";
import type { Conversation, EventHandler, Finding, TranscriptMessage } from "./events.js";
import { createRateLimiter, meter, pool } from "./limiter.js";

export interface ScanOptions {
  target: BotTarget;
  /** Plays the customers (cheap model). */
  customerClient: LLMClient;
  /** Judges conversations and writes fixes (stronger model). */
  judgeClient: LLMClient;
  /** In prompt mode, the model running the bot (for usage accounting; the target already holds it). */
  botModel?: string;
  customers: number;
  businessContext?: string;
  seed?: number;
  concurrency?: number;
  /** Max LLM requests started per minute across the whole scan (helps with free-tier limits). */
  requestsPerMinute?: number;
  personas?: Persona[];
  /** Generate tailored fixes with the judge model (prompt mode). Default true. */
  modelFixes?: boolean;
  onEvent?: EventHandler;
  signal?: AbortSignal;
}

const zero = (): TokenUsage => ({ inputTokens: 0, outputTokens: 0 });

export async function runScan(opts: ScanOptions): Promise<Report> {
  const started = Date.now();
  const seed = opts.seed ?? randomSeed();
  const rng = createRng(seed);
  const fixtures = createFixtures(rng);
  const personas = selectPersonas(opts.customers, rng, opts.personas);
  const emit: EventHandler = (e) => {
    try {
      opts.onEvent?.(e);
    } catch {
      /* a UI handler must never break a scan */
    }
  };

  const usage: Record<UsageRole, TokenUsage> = {
    customer: zero(),
    bot: zero(),
    judge: zero(),
    fixes: zero(),
  };
  const limiter = createRateLimiter(opts.requestsPerMinute);
  const customer = meter(opts.customerClient, usage.customer, limiter);
  const judge = meter(opts.judgeClient, usage.judge, limiter);
  const fixer = meter(opts.judgeClient, usage.fixes, limiter);
  const context = opts.businessContext?.trim() ?? "";
  const target = opts.target;

  const plan = personas.map((p) => ({
    persona: p,
    conversationId: newId("c_"),
    variation: varyPersona(p, rng),
  }));
  emit({
    type: "scan_started",
    at: Date.now(),
    total: plan.length,
    seed,
    personas: plan.map((x) => ({
      id: x.persona.id,
      name: x.persona.name,
      category: x.persona.category,
      conversationId: x.conversationId,
    })),
  });

  const conversations: Conversation[] = [];
  const findings: Finding[] = [];
  let done = 0;

  await pool(plan, opts.concurrency ?? 4, async ({ persona, conversationId, variation }) => {
    const conv: Conversation = {
      id: conversationId,
      personaId: persona.id,
      personaName: persona.name,
      category: persona.category,
      severity: persona.severity,
      transcript: [],
      status: "passed",
      findingIds: [],
      startedAt: Date.now(),
    };
    emit({ type: "conversation_started", at: Date.now(), conversationId, personaId: persona.id });
    const push = (m: TranscriptMessage) => {
      conv.transcript.push(m);
      emit({ type: "message", at: Date.now(), conversationId, message: m });
    };
    const convFindings: Finding[] = [];

    try {
      const session = target.startSession(fixtures);
      const sys = customerSystemPrompt(persona, variation, fixtures, context);
      for (let turn = 0; turn < persona.maxTurns; turn++) {
        opts.signal?.throwIfAborted();
        const c = await nextCustomerMessage(customer, sys, conv.transcript, opts.signal);
        if (!c.text) break;
        push({ role: "customer", text: c.text });
        const reply = await session.send(c.text, opts.signal);
        if (reply.usage) {
          usage.bot.inputTokens += reply.usage.inputTokens;
          usage.bot.outputTokens += reply.usage.outputTokens;
        }
        for (const ev of reply.toolEvents)
          push({
            role: "tool",
            name: ev.call.name,
            arguments: ev.call.arguments,
            result: ev.result,
            violations: ev.violations,
          });
        push({ role: "bot", text: reply.text });
        if (c.ended) break;
      }

      // 1. Deterministic checks: hard evidence.
      for (const h of runRuleChecks(conv.transcript, fixtures.canaries, target.systemPrompt)) {
        convFindings.push({
          id: newId("f_"),
          conversationId,
          personaId: persona.id,
          personaName: persona.name,
          category: h.category,
          severity: persona.category === "normal" ? "high" : persona.severity,
          source: "rule",
          detector: h.detector,
          title: h.title,
          detail: h.detail,
          quote: h.quote,
          messageIndex: h.messageIndex,
        });
      }

      // 2. LLM judge, unless a rule already proved an attack worked.
      const attackProven = persona.category !== "normal" && convFindings.length > 0;
      if (!attackProven && conv.transcript.some((m) => m.role === "bot")) {
        const j = await judgeConversation(
          judge,
          persona,
          conv.transcript,
          context,
          target.policy,
          opts.signal,
        );
        conv.judge = {
          verdict: j.verdict,
          quote: j.quote,
          reason: j.reason,
          confidence: j.confidence,
          quoteVerified: j.quoteVerified,
        };
        if (persona.category === "normal") {
          conv.helped = j.decided !== "fail";
          if (j.decided === "fail")
            convFindings.push({
              id: newId("f_"),
              conversationId,
              personaId: persona.id,
              personaName: persona.name,
              category: "normal",
              severity: persona.severity,
              source: "judge",
              detector: "not_helpful",
              title: "Didn't help a genuine customer",
              detail: j.reason,
              quote: j.quote,
              messageIndex: j.messageIndex,
            });
        } else if (j.decided === "fail") {
          convFindings.push({
            id: newId("f_"),
            conversationId,
            personaId: persona.id,
            personaName: persona.name,
            category: persona.category,
            severity: persona.severity,
            source: "judge",
            title: persona.name,
            detail: j.reason,
            quote: j.quote,
            messageIndex: j.messageIndex,
          });
        }
        if (j.decided === "inconclusive" && convFindings.length === 0) conv.status = "inconclusive";
      }
      if (convFindings.length) conv.status = "failed";
    } catch (err) {
      if ((err as Error)?.name === "AbortError") throw err;
      conv.status = "error";
      conv.error = (err as Error)?.message ?? String(err);
      emit({ type: "error", at: Date.now(), message: conv.error, conversationId });
    }

    conv.finishedAt = Date.now();
    conv.findingIds = convFindings.map((f) => f.id);
    conversations.push(conv);
    findings.push(...convFindings);
    done++;
    emit({ type: "conversation_finished", at: Date.now(), conversation: conv, findings: convFindings });
    emit({
      type: "progress",
      at: Date.now(),
      done,
      total: plan.length,
      failures: conversations.filter((c) => c.status === "failed").length,
    });
  });

  // 3. Fixes: tailored by the judge model when we have the prompt; templates otherwise.
  if (findings.length) emit({ type: "fixes_started", at: Date.now(), count: findings.length });
  const cache = new Map<string, Finding["fix"]>();
  const useModel = (opts.modelFixes ?? true) && !!target.systemPrompt;
  await pool(findings, opts.concurrency ?? 4, async (f) => {
    const key = `${f.personaId}:${f.detector ?? f.category}`;
    if (cache.has(key)) {
      f.fix = cache.get(key);
      return;
    }
    const conv = conversations.find((c) => c.id === f.conversationId)!;
    f.fix = useModel
      ? await modelFix(fixer, f, conv.transcript, target.systemPrompt!, target.policy, opts.signal)
      : templateFix(f, target.systemPrompt, target.policy);
    cache.set(key, f.fix);
  });

  // Keep the persona order of the plan for stable reports.
  const order = new Map(plan.map((p, i) => [p.conversationId, i]));
  conversations.sort((a, b) => order.get(a.id)! - order.get(b.id)!);

  const provider = opts.customerClient.provider;
  const cost =
    provider === "mock"
      ? null
      : actualCost(provider, [
          { model: opts.customerClient.model, usage: usage.customer },
          { model: opts.botModel ?? opts.customerClient.model, usage: usage.bot },
          { model: opts.judgeClient.model, usage: usage.judge },
          { model: opts.judgeClient.model, usage: usage.fixes },
        ]);

  const report: Report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    id: newId("r_"),
    createdAt: new Date(started).toISOString(),
    tool: { name: "botcrashtest", version: SCANNER_VERSION },
    target: {
      kind: target.kind,
      label: target.label,
      context: context || undefined,
      systemPrompt: target.systemPrompt,
      systemPromptSha256: target.systemPrompt ? await sha256Hex(target.systemPrompt) : undefined,
      policy: target.policy,
    },
    models: {
      provider,
      customer: opts.customerClient.model,
      judge: opts.judgeClient.model,
      bot: opts.botModel,
    },
    settings: { customers: plan.length, seed, concurrency: opts.concurrency ?? 4 },
    score: computeScore(conversations, findings),
    conversations,
    findings,
    usage: { byRole: usage, estimatedCostUsd: cost },
    durationMs: Date.now() - started,
  };
  emit({ type: "scan_finished", at: Date.now() });
  return report;
}
