import { checkAuthKey, hashAuthKey } from "@/server/auth";
import { sql } from "@/server/db";
import { ApiError, b64, int, route, sealed, type AccountRow } from "@/server/http";
import { MAX_ITER, MIN_ITER, session } from "@/server/session";

/** Change master password: client re-derives keys and re-wraps the (unchanged) vault key. Signs out other devices. */
export const POST = route(async ({ me, body }) => {
  const authKey = b64(body.authKey, "authKey", 43, 43);
  if (!(await checkAuthKey(authKey, me.auth_hash))) throw new ApiError(403, "bad_credentials", "Current master password is incorrect.");
  const salt = b64(body.salt, "salt", 22, 64);
  const iterations = int(body.iterations, "iterations", MIN_ITER, MAX_ITER);
  const hash = await hashAuthKey(b64(body.newAuthKey, "newAuthKey", 43, 43));
  const wrapped = sealed(body.wrappedVaultKey, "wrappedVaultKey", 200);
  const [row] = await sql<AccountRow[]>`
    update keyward.accounts set salt = ${salt}, iterations = ${iterations}, auth_hash = ${hash}, wrapped_vault_key = ${wrapped},
      token_version = token_version + 1, password_changed_at = now()
    where id = ${me.id} returning *`;
  return session(row);
});
