import "server-only";
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { bearer, verifyToken } from "./auth";
import { ensureSchema, sql } from "./db";
import type { Account, ErrorCode } from "@/lib/kw/types";

export class ApiError extends Error {
  constructor(public status: number, public code: ErrorCode, message: string) {
    super(message);
  }
}
export const bad = (message: string) => new ApiError(400, "bad_request", message);

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "cache-control": "no-store", ...CORS } });

export type AccountRow = {
  id: string; email: string; name: string; salt: string; iterations: number; auth_hash: string;
  wrapped_vault_key: string; token_version: number; failed_logins: number; locked_until: Date | null;
  created_at: Date; password_changed_at: Date;
};

export const toAccount = (r: AccountRow): Account => ({
  id: r.id, email: r.email, name: r.name, createdAt: r.created_at.toISOString(), passwordChangedAt: r.password_changed_at.toISOString(),
});

const MAX_BODY = 256 * 1024;

export function route<P = Record<string, string>>(
  handler: (ctx: { req: Request; me: AccountRow; body: Record<string, unknown>; params: P }) => Promise<unknown>,
  { auth = true } = {},
) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    await connection(); // always dynamic
    try {
      await ensureSchema();
      let me = null as unknown as AccountRow;
      if (auth) {
        const t = verifyToken(bearer(req));
        if (!t) throw new ApiError(401, "unauthorized", "Please sign in");
        const [row] = await sql<AccountRow[]>`select * from keyward.accounts where id = ${t.sub}`;
        if (!row || row.token_version !== t.v) throw new ApiError(401, "unauthorized", "Your session ended. Please sign in again.");
        me = row;
      }
      let body: Record<string, unknown> = {};
      if (req.method !== "GET" && req.method !== "DELETE") {
        const text = await req.text();
        if (text.length > MAX_BODY) throw new ApiError(413 as number, "bad_request", "Request too large");
        if (text) {
          try {
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
            else throw new Error();
          } catch {
            throw bad("Invalid JSON");
          }
        }
      }
      const out = await handler({ req, me, body, params: await ctx.params });
      return out instanceof Response ? out : json(out);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.code, message: e.message }, e.status);
      console.error(e);
      return json({ error: "server_error", message: "Something went wrong. Try again." }, 500);
    }
  };
}

// ---------- validators ----------
export function str(v: unknown, name: string, { min = 1, max = 200 } = {}): string {
  if (typeof v !== "string" || v.length < min || v.length > max) throw bad(`Invalid ${name}`);
  return v;
}
export function int(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw bad(`Invalid ${name}`);
  return v;
}
export const B64U = /^[A-Za-z0-9_-]+$/;
export function b64(v: unknown, name: string, min: number, max: number): string {
  const s = str(v, name, { min, max });
  if (!B64U.test(s)) throw bad(`Invalid ${name}`);
  return s;
}
/** Sealed blob: "1." + base64url, bounded size. */
export function sealed(v: unknown, name: string, max = 64 * 1024): string {
  const s = str(v, name, { min: 56, max });
  if (!s.startsWith("1.") || !B64U.test(s.slice(2))) throw bad(`Invalid ${name}`);
  return s;
}
export function email(v: unknown): string {
  const s = str(v, "email", { min: 3, max: 254 }).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw bad("Enter a valid email address");
  return s;
}
