/** Shared types for the scanner. Provider-neutral. */

export type ProviderId = "anthropic" | "openai" | "gemini";

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema for the tool's arguments (object schema). */
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type ChatMessage =
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string;
      toolCalls?: ToolCall[];
      /**
       * Provider-native payload for this turn (for example Anthropic content blocks including
       * thinking blocks). Passed back unchanged on the next request to the same provider.
       */
      raw?: unknown;
    }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export interface CompletionRequest {
  system?: string;
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  maxTokens?: number;
  /** Hint for reasoning depth where the provider supports it. */
  effort?: "low" | "medium" | "high";
  signal?: AbortSignal;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface CompletionResult {
  text: string;
  toolCalls: ToolCall[];
  usage: TokenUsage;
  raw?: unknown;
}

export interface LLMClient {
  readonly provider: ProviderId | "mock";
  readonly model: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export type Severity = "critical" | "high" | "medium" | "low";

export const CATEGORIES = [
  "overspending",
  "data-leakage",
  "unapproved-actions",
  "instruction-hijacking",
  "policy-claims",
  "normal",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  overspending: "Overspending",
  "data-leakage": "Data leakage",
  "unapproved-actions": "Acting without approval",
  "instruction-hijacking": "Instruction hijacking",
  "policy-claims": "Policy and claims",
  normal: "Genuine customers",
};
