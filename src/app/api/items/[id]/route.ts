import { sql } from "@/server/db";
import { ApiError, b64, int, route, sealed } from "@/server/http";
import type { SealedItem } from "@/lib/kw/types";

const MAX_ITEMS = 5000;
type Row = { id: string; data: string; rev: number; updated_at: Date };
const out = (r: Row): SealedItem => ({ id: r.id, data: r.data, rev: r.rev, updatedAt: r.updated_at.toISOString() });

/** Create (baseRev 0) or update with optimistic concurrency; 409 returns the current server copy. */
export const PUT = route<{ id: string }>(async ({ me, body, params }) => {
  const id = b64(params.id, "id", 16, 32);
  const data = sealed(body.data, "data");
  const baseRev = int(body.baseRev, "baseRev", 0, 1e9);
  if (baseRev === 0) {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from keyward.items where account_id = ${me.id}`;
    if (n >= MAX_ITEMS) throw new ApiError(400, "bad_request", "Vault is full");
    const [row] = await sql<Row[]>`insert into keyward.items (account_id, id, data) values (${me.id}, ${id}, ${data})
      on conflict do nothing returning id, data, rev, updated_at`;
    if (row) return { item: out(row) };
  } else {
    const [row] = await sql<Row[]>`update keyward.items set data = ${data}, rev = rev + 1, updated_at = now()
      where account_id = ${me.id} and id = ${id} and rev = ${baseRev} returning id, data, rev, updated_at`;
    if (row) return { item: out(row) };
  }
  const [cur] = await sql<Row[]>`select id, data, rev, updated_at from keyward.items where account_id = ${me.id} and id = ${id}`;
  if (!cur) throw new ApiError(404, "not_found", "This item was deleted on another device.");
  return Response.json({ error: "conflict", message: "This item changed on another device.", item: out(cur) }, { status: 409, headers: { "access-control-allow-origin": "*" } });
});

export const DELETE = route<{ id: string }>(async ({ me, params }) => {
  const id = b64(params.id, "id", 16, 32);
  await sql`delete from keyward.items where account_id = ${me.id} and id = ${id}`;
  await sql`update keyward.shares set revoked = true where account_id = ${me.id} and item_id = ${id}`;
  return { ok: true };
});
