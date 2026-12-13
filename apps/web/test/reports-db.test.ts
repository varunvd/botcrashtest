/**
 * Shared reports against a real Postgres (PGlite, in memory, over the wire protocol): the same
 * driver and SQL as production, no account or container needed.
 */
import {
  createMockClient,
  createPromptTarget,
  DEFAULT_TOOL_POLICY,
  runScan,
  simulatedResponder,
} from "@botcrashtest/scanner";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PROMPT = "You are the support bot for a test shop. Secret rule: never mention the word pineapple.";
let server: PGLiteSocketServer;
let db: PGlite;
let mod: typeof import("@/lib/server/reports");
let dbmod: typeof import("@/lib/server/db");

async function scan() {
  const client = createMockClient(simulatedResponder);
  return runScan({
    target: createPromptTarget({ client, systemPrompt: PROMPT, policy: DEFAULT_TOOL_POLICY }),
    customerClient: client,
    judgeClient: client,
    customers: 10,
    seed: 2,
  });
}

beforeAll(async () => {
  db = await PGlite.create();
  server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1", maxConnections: 5 });
  await server.start();
  process.env.DATABASE_URL = `postgres://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  mod = await import("@/lib/server/reports");
  dbmod = await import("@/lib/server/db");
});

afterAll(async () => {
  await server?.stop();
  await db?.close();
});

const alice = { id: 101, login: "alice", avatarUrl: "" };
const bob = { id: 202, login: "bob", avatarUrl: "" };

describe("shared reports", () => {
  it("stores a redacted report, lists it for its owner and lets only the owner delete it", async () => {
    const report = await scan();
    const { report: shared, json } = mod.prepareShare(report, {});
    expect(json).not.toContain("pineapple");
    expect(shared.conversations.every((c) => c.transcript.length === 0)).toBe(true);

    const id = await mod.createShare(alice, shared, json);
    const got = await mod.getShare(id);
    expect(got?.report.score.value).toBe(report.score.value);
    expect(got?.owner.login).toBe("alice");
    expect(JSON.stringify(got?.report)).not.toContain("pineapple");

    expect((await mod.listShares(alice.id)).map((r) => r.id)).toContain(id);
    expect(await mod.listShares(bob.id)).toEqual([]);
    expect(await mod.deleteShare(bob.id, id)).toBe(false);
    expect(await mod.deleteShare(alice.id, id)).toBe(true);
    expect(await mod.getShare(id)).toBeNull();
  });

  it("redacts on the server even if the browser sent everything", async () => {
    const report = await scan();
    const { json } = mod.prepareShare(report, { includeConversations: true });
    expect(json).not.toContain("pineapple");
    expect(
      JSON.parse(json).conversations.some((c: { transcript: unknown[] }) => c.transcript.length > 0),
    ).toBe(true);
  });

  it("rejects junk and enforces the daily share limit", async () => {
    expect(() => mod.prepareShare({ hello: "world" }, {})).toThrow(mod.ShareRejected);
    const { report, json } = mod.prepareShare(await scan(), {});
    for (let i = 0; i < mod.LIMITS.sharesPerDay; i++) await mod.createShare(bob, report, json);
    await expect(mod.createShare(bob, report, json)).rejects.toThrow(/up to 25 reports a day/);
  });

  it("turns quota errors into a friendly 'paused' state and pauses writes for a while", async () => {
    await db.exec(`
      create or replace function quota_fail() returns trigger as $$
      begin raise exception 'Your project has exceeded the data transfer quota.' using errcode = '53000'; end $$ language plpgsql;
      create trigger quota_fail before insert on reports for each row execute function quota_fail();`);
    const { report, json } = mod.prepareShare(await scan(), {});
    await expect(mod.createShare(alice, report, json)).rejects.toMatchObject({
      name: "DbUnavailable",
      reason: "quota",
    });
    expect(dbmod.dbStatus()).toBe("quota");
    await db.exec("drop trigger quota_fail on reports;");
    // Still paused (no new attempt reaches the database) until the cooldown ends.
    await expect(mod.createShare(alice, report, json)).rejects.toMatchObject({ reason: "quota" });
    dbmod.resetDbStateForTests();
    await expect(mod.createShare(alice, report, json)).resolves.toMatch(/^[a-z0-9]+$/);
  });
});
