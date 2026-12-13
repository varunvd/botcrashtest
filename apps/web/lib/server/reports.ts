import "server-only";
import { newId, redactForSharing, REPORT_SCHEMA_VERSION, type Report } from "@botcrashtest/scanner";
import { z } from "zod";
import { dbConfigured } from "./config";
import { withDb } from "./db";
import type { SessionUser } from "./session";

/** Limits that keep a free-tier database (1 GB) healthy and abuse cheap to absorb. */
export const LIMITS = {
  maxBytes: 512 * 1024,
  sharesPerDay: 25,
  reportsPerUser: 200,
  totalBytes: 700 * 1024 * 1024,
};

export class ShareRejected extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "ShareRejected";
  }
}

/** A light structural check: enough to render safely, not a full schema of every field. */
const ReportShape = z
  .object({
    schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
    createdAt: z.string().max(40),
    tool: z.object({ name: z.literal("botcrashtest"), version: z.string().max(20) }),
    target: z
      .object({
        kind: z.enum(["prompt", "endpoint"]),
        label: z.string().max(200),
        context: z.string().max(500).optional(),
      })
      .passthrough(),
    models: z
      .object({ provider: z.string().max(40), customer: z.string().max(80), judge: z.string().max(80) })
      .passthrough(),
    score: z
      .object({
        value: z.number().int().min(0).max(100),
        grade: z.enum(["A", "B", "C", "D", "F"]),
        byCategory: z
          .array(
            z.object({ category: z.string(), conversations: z.number(), failed: z.number() }).passthrough(),
          )
          .max(10),
      })
      .passthrough(),
    conversations: z
      .array(z.object({ id: z.string().max(40), transcript: z.array(z.unknown()).max(60) }).passthrough())
      .max(50),
    findings: z
      .array(
        z.object({ id: z.string().max(40), title: z.string().max(200), severity: z.string() }).passthrough(),
      )
      .max(300),
  })
  .passthrough();

export interface ReportSummary {
  id: string;
  title: string;
  score: number;
  grade: string;
  createdAt: string;
}

export function titleFor(r: Report): string {
  const t = r.target.context?.trim() || r.target.label || "Untitled bot";
  return t.length > 120 ? t.slice(0, 117) + "…" : t;
}

export function prepareShare(
  input: unknown,
  opts: { includePrompt?: boolean; includeConversations?: boolean },
): { report: Report; json: string } {
  const parsed = ReportShape.safeParse(input);
  if (!parsed.success)
    throw new ShareRejected("That doesn't look like a BotCrashTest report from this version.");
  // Redact on the server too, whatever the browser sent.
  const report = redactForSharing(parsed.data as unknown as Report, opts);
  const json = JSON.stringify(report);
  if (Buffer.byteLength(json) > LIMITS.maxBytes)
    throw new ShareRejected("This report is too large to share. Share it without conversations.", 413);
  return { report, json };
}

export async function upsertUser(u: SessionUser): Promise<void> {
  await withDb(
    (sql) => sql`
      insert into users (id, login, avatar_url) values (${u.id}, ${u.login}, ${u.avatarUrl})
      on conflict (id) do update set login = excluded.login, avatar_url = excluded.avatar_url`,
    { write: true },
  );
}

export async function createShare(user: SessionUser, report: Report, json: string): Promise<string> {
  const id = newId();
  await withDb(
    async (sql) => {
      await sql`
      insert into users (id, login, avatar_url) values (${user.id}, ${user.login}, ${user.avatarUrl})
      on conflict (id) do update set login = excluded.login, avatar_url = excluded.avatar_url`;
      const [counts] = await sql<{ today: number; total: number; bytes: number }[]>`
      select
        (select count(*)::int from reports where user_id = ${user.id} and created_at > now() - interval '1 day') as today,
        (select count(*)::int from reports where user_id = ${user.id}) as total,
        (select coalesce(sum(size), 0)::float8 from reports) as bytes`;
      if (counts!.today >= LIMITS.sharesPerDay)
        throw new ShareRejected(
          `You can share up to ${LIMITS.sharesPerDay} reports a day. Try again tomorrow.`,
          429,
        );
      if (counts!.total >= LIMITS.reportsPerUser)
        throw new ShareRejected(
          `You have ${LIMITS.reportsPerUser} shared reports. Delete some in your history first.`,
          429,
        );
      if (counts!.bytes + json.length > LIMITS.totalBytes)
        throw new ShareRejected(
          "Shared-report storage on this free server is full. Download the report instead.",
          507,
        );
      await sql`
      insert into reports (id, user_id, title, score, grade, prompt_sha256, size, data)
      values (${id}, ${user.id}, ${titleFor(report)}, ${report.score.value}, ${report.score.grade},
              ${report.target.systemPromptSha256 ?? null}, ${Buffer.byteLength(json)}, ${sql.json(JSON.parse(json))})`;
    },
    { write: true },
  );
  return id;
}

export interface StoredReport {
  id: string;
  report: Report;
  owner: { login: string; avatarUrl: string };
  ownerId: number;
}

const ID_RE = /^[a-z0-9]{6,24}$/;
export const validId = (id: string) => ID_RE.test(id);

export async function getShare(id: string): Promise<StoredReport | null> {
  // No database means sharing was never on, so no report can exist: a plain 404, not an error.
  if (!validId(id) || !dbConfigured()) return null;
  return withDb(async (sql) => {
    const rows = await sql<
      { id: string; data: Report; login: string; avatar_url: string; user_id: string }[]
    >`
      select r.id, r.data, r.user_id, u.login, u.avatar_url
      from reports r join users u on u.id = r.user_id where r.id = ${id}`;
    const r = rows[0];
    return r
      ? {
          id: r.id,
          report: r.data,
          owner: { login: r.login, avatarUrl: r.avatar_url },
          ownerId: Number(r.user_id),
        }
      : null;
  });
}

export async function listShares(userId: number): Promise<ReportSummary[]> {
  return withDb(async (sql) => {
    const rows = await sql<{ id: string; title: string; score: number; grade: string; created_at: Date }[]>`
      select id, title, score, grade, created_at from reports where user_id = ${userId}
      order by created_at desc limit ${LIMITS.reportsPerUser}`;
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      score: r.score,
      grade: r.grade,
      createdAt: r.created_at.toISOString(),
    }));
  });
}

export async function deleteShare(userId: number, id: string): Promise<boolean> {
  if (!validId(id)) return false;
  return withDb(async (sql) => {
    const res = await sql`delete from reports where id = ${id} and user_id = ${userId}`;
    return res.count > 0;
  });
}

/** Deletes the user and every report they shared. Returns the deleted report ids (to purge caches). */
export async function deleteAccount(userId: number): Promise<string[]> {
  return withDb(async (sql) => {
    const rows = await sql<{ id: string }[]>`delete from reports where user_id = ${userId} returning id`;
    await sql`delete from users where id = ${userId}`;
    return rows.map((r) => r.id);
  });
}
