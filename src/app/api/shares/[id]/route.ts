import { sql } from "@/server/db";
import { b64, route } from "@/server/http";

export const DELETE = route<{ id: string }>(async ({ me, params }) => {
  await sql`update keyward.shares set revoked = true, data = '' where account_id = ${me.id} and id = ${b64(params.id, "id", 16, 32)}`;
  return { ok: true };
});
