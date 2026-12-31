/** RFC 6238 TOTP (SHA1/256/512, 6–8 digits). Accepts otpauth:// URIs or a bare base32 secret. */
import { hmac } from "@noble/hashes/hmac.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";

export type Totp = { secret: Uint8Array; digits: number; period: number; algorithm: "SHA1" | "SHA256" | "SHA512"; issuer?: string; account?: string };

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input: string): Uint8Array | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  if (!s || /[^A-Z2-7]/.test(s)) return null;
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of s) {
    buf = (buf << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 255);
    }
  }
  return out.length ? new Uint8Array(out) : null;
}

function dec(x: string) {
  try {
    return decodeURIComponent(x.replace(/\+/g, " "));
  } catch {
    return x;
  }
}

export function parseTotp(raw: string | undefined): Totp | null {
  if (!raw) return null;
  const v = raw.trim();
  if (/^otpauth:\/\//i.test(v)) {
    // manual parse: React Native's URL lacks searchParams/host
    const m = /^otpauth:\/\/([^/?#]+)\/([^?#]*)(?:\?([^#]*))?/i.exec(v);
    if (!m || m[1].toLowerCase() !== "totp") return null;
    const q = new Map<string, string>();
    for (const kv of (m[3] ?? "").split("&")) {
      if (!kv) continue;
      const i = kv.indexOf("=");
      const k = dec(i < 0 ? kv : kv.slice(0, i)).toLowerCase();
      if (!q.has(k)) q.set(k, dec(i < 0 ? "" : kv.slice(i + 1)));
    }
    const secret = base32Decode(q.get("secret") ?? "");
    if (!secret) return null;
    const alg = (q.get("algorithm") ?? "SHA1").toUpperCase();
    const digits = Number(q.get("digits") ?? 6);
    const period = Number(q.get("period") ?? 30);
    const label = dec(m[2]);
    const [lIssuer, lAccount] = label.includes(":") ? [label.slice(0, label.indexOf(":")), label.slice(label.indexOf(":") + 1).trim()] : [undefined, label];
    return {
      secret,
      algorithm: alg === "SHA256" || alg === "SHA512" ? alg : "SHA1",
      digits: digits >= 6 && digits <= 8 ? digits : 6,
      period: period >= 10 && period <= 120 ? period : 30,
      issuer: q.get("issuer") ?? lIssuer,
      account: lAccount || undefined,
    };
  }
  const secret = base32Decode(v);
  return secret ? { secret, algorithm: "SHA1", digits: 6, period: 30 } : null;
}

export function totpCode(t: Totp, now = Date.now()): { code: string; remaining: number } {
  const counter = Math.floor(now / 1000 / t.period);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 255;
    c = Math.floor(c / 256);
  }
  const h = hmac(t.algorithm === "SHA256" ? sha256 : t.algorithm === "SHA512" ? sha512 : sha1, t.secret, msg);
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  const code = String(bin % 10 ** t.digits).padStart(t.digits, "0");
  const remaining = t.period - (Math.floor(now / 1000) % t.period);
  return { code, remaining };
}

/** "123456" -> "123 456" */
export const groupCode = (c: string) => (c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c);
