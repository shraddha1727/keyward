import { hashAuthKey, newAccountId } from "@/server/auth";
import { sql } from "@/server/db";
import { ApiError, b64, email, int, route, sealed, str, type AccountRow } from "@/server/http";
import { MAX_ITER, MIN_ITER, session } from "@/server/session";

export const POST = route(async ({ body }) => {
  const e = email(body.email);
  const name = str(typeof body.name === "string" ? body.name.trim() : body.name, "name", { min: 1, max: 80 });
  const salt = b64(body.salt, "salt", 22, 64);
  const iterations = int(body.iterations, "iterations", MIN_ITER, MAX_ITER);
  const authKey = b64(body.authKey, "authKey", 43, 43);
  const wrapped = sealed(body.wrappedVaultKey, "wrappedVaultKey", 200);
  const hash = await hashAuthKey(authKey);
  const rows = await sql<AccountRow[]>`
    insert into keyward.accounts (id, email, name, salt, iterations, auth_hash, wrapped_vault_key)
    values (${newAccountId()}, ${e}, ${name}, ${salt}, ${iterations}, ${hash}, ${wrapped})
    on conflict (email) do nothing returning *`;
  if (!rows[0]) throw new ApiError(409, "exists", "An account with this email already exists. Sign in instead.");
  return session(rows[0]);
}, { auth: false });
