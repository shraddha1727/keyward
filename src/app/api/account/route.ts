import { sql } from "@/server/db";
import { route, str, toAccount, type AccountRow } from "@/server/http";

export const GET = route(async ({ me }) => ({ account: toAccount(me) }));

export const PATCH = route(async ({ me, body }) => {
  const name = str(typeof body.name === "string" ? body.name.trim() : body.name, "name", { min: 1, max: 80 });
  const [row] = await sql<AccountRow[]>`update keyward.accounts set name = ${name} where id = ${me.id} returning *`;
  return { account: toAccount(row) };
});
