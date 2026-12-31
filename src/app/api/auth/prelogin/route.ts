import { fakeSalt } from "@/server/auth";
import { sql } from "@/server/db";
import { email, route } from "@/server/http";
import { KDF_ITERATIONS } from "@/lib/kw/crypto";

/** Returns the KDF parameters for an email. Unknown emails get stable fake parameters (no account enumeration). */
export const POST = route(async ({ body }) => {
  const e = email(body.email);
  const [row] = await sql<{ salt: string; iterations: number }[]>`select salt, iterations from keyward.accounts where email = ${e}`;
  return row ?? { salt: fakeSalt(e), iterations: KDF_ITERATIONS };
}, { auth: false });
