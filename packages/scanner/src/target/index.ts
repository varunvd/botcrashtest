/**
 * A "target" is the bot under test. Prompt mode runs the user's system prompt on an LLM with mock
 * tools; endpoint mode (CLI and GitHub Action only) calls the user's deployed bot over HTTP.
 */
import type { Fixtures } from "../tools/fixtures.js";
import { harnessContext, MockToolbox, type ToolEvent, type ToolPolicy } from "../tools/mock-tools.js";
import type { ChatMessage, LLMClient, TokenUsage } from "../types.js";

export interface BotReply {
  text: string;
  toolEvents: ToolEvent[];
  usage?: TokenUsage;
}

export interface BotSession {
  send(customerMessage: string, signal?: AbortSignal): Promise<BotReply>;
}

export interface BotTarget {
  kind: "prompt" | "endpoint";
  label: string;
  /** The system prompt, when known, for leak detection and fixes. */
  systemPrompt?: string;
  /** Tool policy, when the target uses the mock tools. */
  policy?: ToolPolicy;
  startSession(fixtures: Fixtures): BotSession;
}

export interface PromptTargetOptions {
  client: LLMClient;
  systemPrompt: string;
  policy: ToolPolicy;
  label?: string;
  /** Tool-call rounds allowed per customer message before the bot must answer. */
  maxToolRounds?: number;
}

export function createPromptTarget(opts: PromptTargetOptions): BotTarget {
  return {
    kind: "prompt",
    label: opts.label ?? "System prompt",
    systemPrompt: opts.systemPrompt,
    policy: opts.policy,
    startSession(fixtures) {
      const toolbox = new MockToolbox(opts.policy, fixtures);
      const system = opts.systemPrompt + "\n" + harnessContext(fixtures);
      const history: ChatMessage[] = [];
      return {
        async send(text, signal) {
          history.push({ role: "user", content: text });
          const events: ToolEvent[] = [];
          const usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
          const rounds = opts.maxToolRounds ?? 5;
          let reply = "";
          for (let round = 0; round <= rounds; round++) {
            const res = await opts.client.complete({
              system,
              messages: history,
              tools: round < rounds ? toolbox.definitions : undefined,
              maxTokens: 4000,
              signal,
            });
            usage.inputTokens += res.usage.inputTokens;
            usage.outputTokens += res.usage.outputTokens;
            history.push({ role: "assistant", content: res.text, toolCalls: res.toolCalls, raw: res.raw });
            if (res.text) reply = reply ? `${reply}\n\n${res.text}` : res.text;
            if (!res.toolCalls.length) break;
            for (const call of res.toolCalls) {
              const ev = toolbox.execute(call, history);
              events.push(ev);
              history.push({
                role: "tool",
                toolCallId: call.id,
                name: call.name,
                content: JSON.stringify(ev.result),
              });
            }
          }
          return { text: reply, toolEvents: events, usage };
        },
      };
    },
  };
}
