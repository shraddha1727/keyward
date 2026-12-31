import { sql } from "@/server/db";
import { route } from "@/server/http";

/** Signs out every device by bumping the token version. */
export const POST = route(async ({ me }) => {
  await sql`update keyward.accounts set token_version = token_version + 1 where id = ${me.id}`;
  return { ok: true };
});
