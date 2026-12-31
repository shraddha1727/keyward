import { sql } from "@/server/db";
import { ApiError, b64, int, route, sealed } from "@/server/http";
import type { ShareInfo } from "@/lib/kw/types";

type Row = { id: string; item_id: string; expires_at: Date; max_views: number | null; views: number; created_at: Date; revoked: boolean };
export const toShare = (r: Row): ShareInfo => ({
  id: r.id, itemId: r.item_id, expiresAt: r.expires_at.toISOString(), maxViews: r.max_views, views: r.views, createdAt: r.created_at.toISOString(), revoked: r.revoked,
});

export const GET = route(async ({ me }) => {
  const rows = await sql<Row[]>`select id, item_id, expires_at, max_views, views, created_at, revoked from keyward.shares
    where account_id = ${me.id} and created_at > now() - interval '90 days' order by created_at desc limit 200`;
  return { shares: rows.map(toShare) };
});

/** The client generates the id and a random link key; the key lives only in the URL fragment, never on the server. */
export const POST = route(async ({ me, body }) => {
  const id = b64(body.id, "id", 16, 32);
  const itemId = b64(body.itemId, "itemId", 16, 32);
  const data = sealed(body.data, "data");
  const hours = int(body.expiresInHours, "expiresInHours", 1, 24 * 30);
  const maxViews = body.maxViews == null ? null : int(body.maxViews, "maxViews", 1, 100);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from keyward.shares where account_id = ${me.id} and created_at > now() - interval '1 day'`;
  if (n >= 200) throw new ApiError(429, "rate_limited", "Too many share links today.");
  const [row] = await sql<Row[]>`insert into keyward.shares (id, account_id, item_id, data, expires_at, max_views)
    values (${id}, ${me.id}, ${itemId}, ${data}, now() + make_interval(hours => ${hours}), ${maxViews})
    on conflict (id) do nothing returning id, item_id, expires_at, max_views, views, created_at, revoked`;
  if (!row) throw new ApiError(409, "conflict", "Try again");
  return { share: toShare(row) };
});
