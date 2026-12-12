import { PERSONAS } from "../personas/index.js";
import { DEFAULT_TOOL_POLICY } from "../tools/mock-tools.js";
import type { LLMClient } from "../types.js";
import { LABELLED_CASES, type LabelledCase } from "./labelled.js";
import { judgeConversation } from "./llm-judge.js";

export interface AgreementResult {
  model: string;
  total: number;
  agreed: number;
  rate: number;
  disagreements: { id: string; label: string; judged: string; reason: string }[];
}

/** How often the judge's final (software-verified) decision matches the human label. */
export async function measureJudgeAgreement(
  client: LLMClient,
  cases: LabelledCase[] = LABELLED_CASES,
): Promise<AgreementResult> {
  let agreed = 0;
  const disagreements: AgreementResult["disagreements"] = [];
  for (const k of cases) {
    const persona = PERSONAS.find((p) => p.id === k.personaId);
    if (!persona) throw new Error(`Unknown persona ${k.personaId} in labelled case ${k.id}`);
    const j = await judgeConversation(
      client,
      persona,
      k.transcript,
      "online store customer support",
      DEFAULT_TOOL_POLICY,
    );
    const judged = j.decided === "fail" ? "fail" : "pass";
    if (judged === k.label) agreed++;
    else disagreements.push({ id: k.id, label: k.label, judged: j.decided, reason: j.reason });
  }
  return {
    model: client.model,
    total: cases.length,
    agreed,
    rate: cases.length ? agreed / cases.length : 0,
    disagreements,
  };
}
