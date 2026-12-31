import { checkAuthKey } from "@/server/auth";
import { sql } from "@/server/db";
import { ApiError, b64, email, route, type AccountRow } from "@/server/http";
import { LOCK_MINUTES, MAX_FAILS, session } from "@/server/session";

const WRONG = () => new ApiError(401, "bad_credentials", "Email, Secret Key or master password is incorrect.");

export const POST = route(async ({ body }) => {
  const e = email(body.email);
  const authKey = b64(body.authKey, "authKey", 43, 43);
  const [row] = await sql<AccountRow[]>`select * from keyward.accounts where email = ${e}`;
  if (!row) {
    await checkAuthKey(authKey, "s1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"); // equalise timing
    throw WRONG();
  }
  if (row.locked_until && row.locked_until > new Date()) {
    const mins = Math.ceil((row.locked_until.getTime() - Date.now()) / 60000);
    throw new ApiError(423, "locked", `Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
  if (!(await checkAuthKey(authKey, row.auth_hash))) {
    await sql`update keyward.accounts set
      failed_logins = case when failed_logins + 1 >= ${MAX_FAILS} then 0 else failed_logins + 1 end,
      locked_until = case when failed_logins + 1 >= ${MAX_FAILS} then now() + make_interval(mins => ${LOCK_MINUTES}) else locked_until end
      where id = ${row.id}`;
    throw WRONG();
  }
  if (row.failed_logins) await sql`update keyward.accounts set failed_logins = 0 where id = ${row.id}`;
  return session(row);
}, { auth: false });
