import { sql } from "@/server/db";
import { ApiError, b64, route } from "@/server/http";

/** Public: open a share link (counts one view). POST so link-preview bots don't burn views. */
export const POST = route<{ id: string }>(async ({ params }) => {
  const id = b64(params.id, "id", 16, 32);
  const [row] = await sql<{ data: string; expires_at: Date; max_views: number | null; views: number; name: string }[]>`
    update keyward.shares s set views = s.views + 1
    from keyward.accounts a
    where s.id = ${id} and a.id = s.account_id and not s.revoked and s.expires_at > now()
      and (s.max_views is null or s.views < s.max_views)
    returning s.data, s.expires_at, s.max_views, s.views, a.name`;
  if (!row) {
    const [any] = await sql`select 1 from keyward.shares where id = ${id}`;
    throw any
      ? new ApiError(410, "expired", "This link has expired, reached its view limit, or was revoked by the sender.")
      : new ApiError(404, "not_found", "This link doesn't exist.");
  }
  return { data: row.data, expiresAt: row.expires_at.toISOString(), viewsLeft: row.max_views == null ? null : row.max_views - row.views };
}, { auth: false });
