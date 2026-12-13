import "server-only";
import postgres from "postgres";
import { dbConfigured, serverConfig } from "./config";

/**
 * Postgres access with graceful degradation. When the free-tier database runs out of quota (or is
 * unreachable) the site keeps working: scans run in the browser anyway, and sharing/history show a
 * friendly "temporarily unavailable" message instead of failing.
 */
export type DbProblem = "disabled" | "quota" | "unavailable";

export class DbUnavailable extends Error {
  constructor(
    public reason: DbProblem,
    cause?: unknown,
  ) {
    super(
      reason === "disabled"
        ? "Sharing isn't set up on this server."
        : reason === "quota"
          ? "Sharing is paused: the free database has reached its monthly limit. Download the report instead."
          : "The database is unreachable right now. Download the report instead, or try again later.",
      { cause },
    );
    this.name = "DbUnavailable";
  }
}

/** Neon and Postgres errors that mean "out of quota or resources". */
export function classifyDbError(err: unknown): DbProblem | null {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code ?? "";
  const msg = e?.message ?? "";
  if (/^53/.test(code) || /quota|size limit|exceeded the|compute time|data transfer/i.test(msg))
    return "quota";
  if (
    /^(08|57P0)/.test(code) ||
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|CONNECT_TIMEOUT|connection (terminated|closed)|getaddrinfo/i.test(
      code + " " + msg,
    )
  )
    return "unavailable";
  return null;
}

/** After a quota error, skip writes for a while instead of hammering an exhausted database. */
const QUOTA_COOLDOWN_MS = 60_000;
let quotaUntil = 0;
export const quotaPaused = () => Date.now() < quotaUntil;
export function resetDbStateForTests() {
  quotaUntil = 0;
}

type Sql = ReturnType<typeof postgres>;
let sql: Sql | null = null;
let migrated: Promise<void> | null = null;

function client(): Sql {
  if (!dbConfigured()) throw new DbUnavailable("disabled");
  sql ??= postgres(serverConfig.databaseUrl, {
    max: Number(process.env.DATABASE_POOL_MAX) || 3,
    idle_timeout: 20,
    connect_timeout: 8,
    prepare: false, // works with Neon's pooled (pgbouncer) endpoint
    onnotice: () => {},
  });
  return sql;
}

const SCHEMA = `
create table if not exists users (
  id bigint primary key,
  login text not null,
  avatar_url text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists reports (
  id text primary key,
  user_id bigint not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  title text not null,
  score int not null,
  grade text not null,
  prompt_sha256 text,
  size int not null,
  data jsonb not null
);
create index if not exists reports_user_created on reports (user_id, created_at desc);
`;

/** Runs `fn` with a migrated connection, translating infrastructure errors into DbUnavailable. */
export async function withDb<T>(fn: (sql: Sql) => Promise<T>, opts: { write?: boolean } = {}): Promise<T> {
  if (opts.write && quotaPaused()) throw new DbUnavailable("quota");
  const s = client();
  try {
    migrated ??= s.unsafe(SCHEMA).then(() => undefined);
    await migrated.catch((err) => {
      migrated = null;
      throw err;
    });
    return await fn(s);
  } catch (err) {
    const problem = classifyDbError(err);
    if (!problem) throw err;
    if (problem === "quota") quotaUntil = Date.now() + QUOTA_COOLDOWN_MS;
    throw new DbUnavailable(problem, err);
  }
}

export function dbStatus(): "ok" | "disabled" | "quota" {
  if (!dbConfigured()) return "disabled";
  return quotaPaused() ? "quota" : "ok";
}
