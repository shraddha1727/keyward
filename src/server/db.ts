import "server-only";
import postgres from "postgres";

declare global {
  var __kwSql: ReturnType<typeof postgres> | undefined;
}

export const sql =
  globalThis.__kwSql ??
  postgres(process.env.DATABASE_URL!, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} });
if (process.env.NODE_ENV !== "production") globalThis.__kwSql = sql;

let ready: Promise<void> | null = null;

/** Creates the `keyward` schema on first use (idempotent). Holds only ciphertext + auth metadata. */
export function ensureSchema() {
  ready ??= (async () => {
    await sql`create schema if not exists keyward`;
    await sql`create table if not exists keyward.accounts (
      id text primary key,
      email text not null unique,
      name text not null,
      salt text not null,
      iterations int not null,
      auth_hash text not null,
      wrapped_vault_key text not null,
      token_version int not null default 1,
      failed_logins int not null default 0,
      locked_until timestamptz,
      created_at timestamptz not null default now(),
      password_changed_at timestamptz not null default now()
    )`;
    await sql`create table if not exists keyward.items (
      account_id text not null references keyward.accounts(id) on delete cascade,
      id text not null,
      data text not null,
      rev int not null default 1,
      updated_at timestamptz not null default now(),
      primary key (account_id, id)
    )`;
    await sql`create table if not exists keyward.shares (
      id text primary key,
      account_id text not null references keyward.accounts(id) on delete cascade,
      item_id text not null,
      data text not null,
      expires_at timestamptz not null,
      max_views int,
      views int not null default 0,
      revoked boolean not null default false,
      created_at timestamptz not null default now()
    )`;
    await sql`create index if not exists shares_account on keyward.shares(account_id, created_at desc)`;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}
