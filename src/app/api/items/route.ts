import { sql } from "@/server/db";
import { route } from "@/server/http";
import type { SealedItem } from "@/lib/kw/types";

export const GET = route(async ({ me }) => {
  const rows = await sql<{ id: string; data: string; rev: number; updated_at: Date }[]>`
    select id, data, rev, updated_at from keyward.items where account_id = ${me.id} order by updated_at desc`;
  return { items: rows.map((r): SealedItem => ({ id: r.id, data: r.data, rev: r.rev, updatedAt: r.updated_at.toISOString() })) };
});
