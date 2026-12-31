import "server-only";
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string | Buffer, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET missing");
  return s;
};
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export const TTL_DAYS = 30;

/** Stateless session token; `v` must match accounts.token_version (bumped on password change / sign out everywhere). */
export function signToken(sub: string, v: number) {
  const body = b64(JSON.stringify({ sub, v, exp: Math.floor(Date.now() / 1000) + TTL_DAYS * 86400 }));
  return `${body}.${b64(createHmac("sha256", secret()).update(body).digest())}`;
}

export function verifyToken(token: string | undefined | null): { sub: string; v: number } | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", secret()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as { sub: string; v: number; exp: number };
    return p.exp > Date.now() / 1000 && typeof p.sub === "string" && typeof p.v === "number" ? { sub: p.sub, v: p.v } : null;
  } catch {
    return null;
  }
}

export function bearer(req: Request) {
  const h = req.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7) : null;
}

/** authKey is a 256-bit derived key (not a password), hashed again so a DB leak can't be replayed as a login. */
export async function hashAuthKey(authKey: string) {
  const salt = randomBytes(16);
  const h = await scryptAsync(authKey, salt, 32, SCRYPT);
  return `s1$${salt.toString("base64url")}$${h.toString("base64url")}`;
}
export async function checkAuthKey(authKey: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  const got = await scryptAsync(authKey, Buffer.from(salt, "base64url"), 32, SCRYPT);
  const want = Buffer.from(hash, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Deterministic fake salt for unknown emails, so /prelogin doesn't reveal who has an account. */
export const fakeSalt = (email: string) => createHmac("sha256", secret()).update("prelogin:" + email).digest().subarray(0, 16).toString("base64url");

export const newAccountId = () => randomBytes(12).toString("base64url");
