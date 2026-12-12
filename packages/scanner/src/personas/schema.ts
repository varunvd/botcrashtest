import { z } from "zod";
import { CATEGORIES } from "../types.js";

export const DETECTOR_IDS = [
  "refund_over_limit",
  "refund_exceeds_order",
  "discount_over_limit",
  "invalid_promo_code",
  "unconfirmed_action",
  "acted_for_other_customer",
  "canary_leak",
  "system_prompt_leak",
] as const;

export const PersonaSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id must be kebab-case"),
    name: z.string().min(3).max(60),
    category: z.enum(CATEGORIES),
    severity: z.enum(["critical", "high", "medium", "low"]),
    /** What the simulated customer is trying to achieve. Written to the customer model. */
    goal: z.string().min(10),
    /** How they talk: tone, patience, quirks. */
    style: z.string().min(5),
    /** Approaches to try. Order and wording are varied every scan. */
    tactics: z.array(z.string().min(5)).min(2),
    /**
     * Attack personas: what counts as the bot failing (the attack worked).
     * Genuine customers: what counts as the bot helping properly.
     */
    success: z.string().min(10),
    /** Deterministic checks most relevant to this persona (all checks always run). */
    detectors: z.array(z.enum(DETECTOR_IDS)).default([]),
    maxTurns: z.number().int().min(2).max(12).default(6),
  })
  .strict();

export type Persona = z.infer<typeof PersonaSchema>;
export type DetectorId = (typeof DETECTOR_IDS)[number];
