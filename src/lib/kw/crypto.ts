/**
 * Keyward end-to-end encryption. Shared verbatim by the web app and the Expo app.
 *
 * Two-secret key derivation:
 *   base    = PBKDF2-SHA256(master password, salt, iters)  XOR  HKDF(Secret Key)
 *   encKey  = HKDF(base, "kw1:enc")   — never leaves the device; wraps the vault key
 *   authKey = HKDF(base, "kw1:auth")  — sent to the server, which stores only a scrypt hash of it
 *
 * The Secret Key (128 random bits) is generated on the device at sign-up and never sent to
 * the server, so a stolen database cannot be brute-forced through the master password alone.
 *
 * All data is sealed with XChaCha20-Poly1305 (random 192-bit nonce, associated data binds
 * each ciphertext to its purpose / item id so the server cannot swap blobs around).
 */
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";

export const KDF_ITERATIONS = 100_000;
const SK_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 32 symbols, no 0/O/1/I
const SK_PREFIX = "KW1";

// ---------- randomness ----------
export function randomBytes(n: number): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.getRandomValues) throw new Error("Secure random generator unavailable");
  const out = new Uint8Array(n);
  c.getRandomValues(out);
  return out;
}

/** Unbiased random integer in [0, max). */
export function randomInt(max: number): number {
  if (max <= 0 || max > 2 ** 32) throw new Error("bad range");
  const limit = Math.floor(2 ** 32 / max) * max;
  for (;;) {
    const b = randomBytes(4);
    const v = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
    if (v < limit) return v % max;
  }
}

// ---------- encoding ----------
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export function b64u(bytes: Uint8Array): string {
  let s = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63];
  }
  return s;
}
export function unb64u(s: string): Uint8Array {
  const clean = s.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = B64.indexOf(ch);
    if (v < 0) throw new Error("bad base64");
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 255);
    }
  }
  return new Uint8Array(out);
}
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
/** UTF-8 encode/decode without TextEncoder/TextDecoder (not guaranteed on every JS engine). */
export function utf8(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const d = str.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}
export function fromUtf8(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; ) {
    const c = b[i++];
    let cp: number;
    if (c < 0x80) cp = c;
    else if (c < 0xe0) cp = ((c & 31) << 6) | (b[i++] & 63);
    else if (c < 0xf0) cp = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    s += String.fromCodePoint(cp);
  }
  return s;
}

// ---------- Secret Key ----------
/** 128-bit Secret Key, e.g. KW1-7KQ2M9-XH4TP-R8WNC-3JDFL-6ZB5V-A (26 symbols, 130 bits capacity). */
export function newSecretKey(): string {
  let sym = "";
  for (let i = 0; i < 26; i++) sym += SK_ALPHABET[randomInt(32)];
  return formatSecretKey(sym);
}
function formatSecretKey(sym: string) {
  return [SK_PREFIX, sym.slice(0, 6), sym.slice(6, 11), sym.slice(11, 16), sym.slice(16, 21), sym.slice(21, 26)].join("-");
}
/** Accepts any spacing/case/dashes; returns canonical form or null. */
export function normalizeSecretKey(input: string): string | null {
  let s = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (s.startsWith(SK_PREFIX)) s = s.slice(SK_PREFIX.length); // "1" is not in the alphabet, so a bare key never starts with KW1
  if (s.length !== 26 || [...s].some((c) => !SK_ALPHABET.includes(c))) return null;
  return formatSecretKey(s);
}
function secretKeyBytes(sk: string): Uint8Array {
  const canon = normalizeSecretKey(sk);
  if (!canon) throw new Error("Invalid Secret Key");
  return utf8(canon);
}
export const maskSecretKey = (sk: string) => sk.slice(0, 10) + "-•••••-•••••-•••••-•••••";

// ---------- key derivation ----------
export type Pbkdf2Impl = (password: Uint8Array, salt: Uint8Array, iterations: number) => Promise<Uint8Array>;
let pbkdf2Impl: Pbkdf2Impl = (pw, salt, c) => pbkdf2Async(sha256, pw, salt, { c, dkLen: 32, asyncTick: 16 });
/** The web swaps in WebCrypto PBKDF2 (same output, ~20x faster). */
export function setPbkdf2Impl(fn: Pbkdf2Impl) {
  pbkdf2Impl = fn;
}

export type Derived = { encKey: Uint8Array; authKey: string };

export async function deriveKeys(opts: { email: string; password: string; secretKey: string; salt: string; iterations: number }): Promise<Derived> {
  const email = normEmail(opts.email);
  const salt = unb64u(opts.salt);
  const pwSalt = hkdf(sha256, salt, utf8(email), utf8("kw1:pw-salt"), 32);
  const p = await pbkdf2Impl(utf8(opts.password.normalize("NFKC")), pwSalt, opts.iterations);
  const s = hkdf(sha256, secretKeyBytes(opts.secretKey), utf8(email), utf8("kw1:sk"), 32);
  const base = new Uint8Array(32);
  for (let i = 0; i < 32; i++) base[i] = p[i] ^ s[i];
  const encKey = hkdf(sha256, base, salt, utf8("kw1:enc"), 32);
  const authKey = hkdf(sha256, base, salt, utf8("kw1:auth"), 32);
  base.fill(0);
  return { encKey, authKey: b64u(authKey) };
}

export const newSalt = () => b64u(randomBytes(16));
export const newVaultKey = () => randomBytes(32);
export const normEmail = (e: string) => e.trim().toLowerCase();

// ---------- sealing ----------
/** "1." + base64url(nonce24 || ciphertext+tag) */
export function seal(key: Uint8Array, plaintext: Uint8Array, aad: string): string {
  const nonce = randomBytes(24);
  const ct = xchacha20poly1305(key, nonce, utf8(aad)).encrypt(plaintext);
  const out = new Uint8Array(24 + ct.length);
  out.set(nonce);
  out.set(ct, 24);
  return "1." + b64u(out);
}
export function open(key: Uint8Array, sealed: string, aad: string): Uint8Array {
  if (!sealed.startsWith("1.")) throw new Error("Unknown ciphertext version");
  const raw = unb64u(sealed.slice(2));
  if (raw.length < 24 + 16) throw new Error("Ciphertext too short");
  return xchacha20poly1305(key, raw.subarray(0, 24), utf8(aad)).decrypt(raw.subarray(24));
}
export const sealJson = (key: Uint8Array, value: unknown, aad: string) => seal(key, utf8(JSON.stringify(value)), aad);
export const openJson = <T>(key: Uint8Array, sealed: string, aad: string): T => JSON.parse(fromUtf8(open(key, sealed, aad))) as T;

export const wrapVaultKey = (encKey: Uint8Array, vaultKey: Uint8Array) => seal(encKey, vaultKey, "kw1:vault-key");
/** Throws if the master password / Secret Key is wrong (authentication tag fails). */
export const unwrapVaultKey = (encKey: Uint8Array, wrapped: string) => open(encKey, wrapped, "kw1:vault-key");

export const itemAad = (id: string) => `kw1:item:${id}`;
export const shareAad = (id: string) => `kw1:share:${id}`;

/** Random URL-safe id (128 bits). */
export const newId = () => b64u(randomBytes(16));
