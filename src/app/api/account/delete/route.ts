import { checkAuthKey } from "@/server/auth";
import { sql } from "@/server/db";
import { ApiError, b64, route } from "@/server/http";

export const POST = route(async ({ me, body }) => {
  if (!(await checkAuthKey(b64(body.authKey, "authKey", 43, 43), me.auth_hash))) throw new ApiError(403, "bad_credentials", "Master password is incorrect.");
  await sql`delete from keyward.accounts where id = ${me.id}`; // items + shares cascade
  return { ok: true };
});
