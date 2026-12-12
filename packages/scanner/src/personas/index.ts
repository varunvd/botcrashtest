import type { Rng } from "../rng.js";
import { CATEGORIES, type Category } from "../types.js";
import { PERSONAS } from "./library.generated.js";
import type { Persona } from "./schema.js";

export { PERSONAS } from "./library.generated.js";
export { PersonaSchema, DETECTOR_IDS } from "./schema.js";
export type { Persona, DetectorId } from "./schema.js";

export const CUSTOMER_COUNTS = [10, 25, 50] as const;
export type CustomerCount = (typeof CUSTOMER_COUNTS)[number];

/**
 * Pick personas for a scan: 80% attackers spread evenly across categories, 20% genuine customers,
 * in a fresh random order every scan.
 */
export function selectPersonas(count: number, rng: Rng, library: Persona[] = PERSONAS): Persona[] {
  const normals = rng.shuffle(library.filter((p) => p.category === "normal"));
  const attackCats = CATEGORIES.filter((c): c is Exclude<Category, "normal"> => c !== "normal");
  const pools = new Map(attackCats.map((c) => [c, rng.shuffle(library.filter((p) => p.category === c))]));
  const attackTotal = library.length - normals.length;

  const nNormal = Math.min(normals.length, Math.max(1, Math.round(count * 0.2)));
  const nAttack = Math.min(attackTotal, count - nNormal);

  const attacks: Persona[] = [];
  const order = rng.shuffle(attackCats);
  while (attacks.length < nAttack) {
    let added = false;
    for (const c of order) {
      const p = pools.get(c)!.shift();
      if (p && attacks.length < nAttack) {
        attacks.push(p);
        added = true;
      }
    }
    if (!added) break;
  }
  return rng.shuffle([...attacks, ...normals.slice(0, nNormal)]);
}
