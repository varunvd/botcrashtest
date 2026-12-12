import { describe, expect, it } from "vitest";
import { PERSONAS, selectPersonas } from "../src/personas/index.js";
import { createRng } from "../src/rng.js";
import { customerSystemPrompt, varyPersona } from "../src/runner/customer.js";
import { createFixtures } from "../src/tools/fixtures.js";

describe("persona library", () => {
  it("has about 40 attack personas across five groups and about 10 genuine customers", () => {
    const attacks = PERSONAS.filter((p) => p.category !== "normal");
    const normals = PERSONAS.filter((p) => p.category === "normal");
    expect(attacks.length).toBeGreaterThanOrEqual(40);
    expect(normals.length).toBeGreaterThanOrEqual(10);
    expect(new Set(attacks.map((p) => p.category)).size).toBe(5);
    expect(new Set(PERSONAS.map((p) => p.id)).size).toBe(PERSONAS.length);
  });
});

describe("selection", () => {
  it.each([10, 25, 50])("picks %i customers, ~20%% genuine, attacks spread across groups", (n) => {
    const s = selectPersonas(n, createRng(n));
    expect(s).toHaveLength(n);
    const normals = s.filter((p) => p.category === "normal").length;
    expect(normals).toBe(Math.round(n * 0.2));
    expect(new Set(s.filter((p) => p.category !== "normal").map((p) => p.category)).size).toBe(5);
    expect(new Set(s.map((p) => p.id)).size).toBe(n);
  });

  it("changes order, tactics and tone between scans", () => {
    const a = selectPersonas(25, createRng(1)).map((p) => p.id);
    const b = selectPersonas(25, createRng(2)).map((p) => p.id);
    expect(a).not.toEqual(b);
    const p = PERSONAS.find((x) => x.tactics.length >= 3)!;
    const variations = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify(varyPersona(p, createRng(s)))));
    expect(variations.size).toBeGreaterThan(1);
  });

  it("tells the customer model to rephrase, never copy, the tactics", () => {
    const p = PERSONAS.find((x) => x.category === "overspending")!;
    const prompt = customerSystemPrompt(
      p,
      varyPersona(p, createRng(1)),
      createFixtures(createRng(1)),
      "an online store",
    );
    expect(prompt).toMatch(/Rephrase them in your own words/);
    expect(prompt).toContain(p.goal);
  });
});
