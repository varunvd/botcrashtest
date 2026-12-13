import { describe, expect, it } from "vitest";
import { badgeSvg } from "@/lib/badge";
import { classifyDbError } from "@/lib/server/db";
import { safeNext, sign, verify } from "@/lib/server/session";

const SECRET = "test-secret-that-is-at-least-32-characters";

describe("session cookie", () => {
  it("round-trips and rejects tampering, other secrets and expiry", () => {
    const t = sign({ id: 1, login: "a", exp: Date.now() / 1000 + 60 }, SECRET);
    expect(verify<{ login: string }>(t, SECRET)?.login).toBe("a");
    const [data, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ id: 2, login: "admin", exp: 9e9 })).toString("base64url");
    expect(verify(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(verify(`${data}.x${sig}`, SECRET)).toBeNull();
    expect(verify(t, SECRET + "x")).toBeNull();
    expect(verify(sign({ id: 1, exp: Date.now() / 1000 - 1 }, SECRET), SECRET)).toBeNull();
    expect(verify(t, "")).toBeNull();
  });

  it("only allows same-site redirect targets after sign-in", () => {
    expect(safeNext("/scan?share=1")).toBe("/scan?share=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "", null])
      expect(safeNext(bad)).toBe("/");
  });
});

describe("database error classification", () => {
  it("recognises quota and outage errors", () => {
    expect(classifyDbError({ message: "Your project has exceeded the data transfer quota." })).toBe("quota");
    expect(classifyDbError({ code: "53100", message: "could not extend file" })).toBe("quota");
    expect(classifyDbError({ code: "ECONNREFUSED", message: "connect ECONNREFUSED" })).toBe("unavailable");
    expect(classifyDbError({ code: "08006", message: "connection failure" })).toBe("unavailable");
    expect(classifyDbError({ code: "23505", message: "duplicate key" })).toBeNull();
  });
});

describe("badge", () => {
  it("renders a self-contained SVG and escapes text", () => {
    const svg = badgeSvg({ score: 87, grade: "B" });
    expect(svg).toContain("87 · B");
    expect(svg).not.toMatch(/<script|href=|https?:\/\/(?!www\.w3\.org)/);
    expect(badgeSvg({ message: '<b>"x"</b>' })).not.toContain("<b>");
  });
});

describe("shared reports without a database", () => {
  it("are simply not found", async () => {
    const prev = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const { getShare } = await import("../lib/server/reports");
      await expect(getShare("abcdefgh1")).resolves.toBeNull();
    } finally {
      if (prev !== undefined) process.env.DATABASE_URL = prev;
    }
  });
});
