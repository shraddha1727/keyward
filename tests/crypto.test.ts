import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import * as K from "../src/lib/kw/crypto";
import { parseTotp, totpCode, base32Decode } from "../src/lib/kw/totp";
import { generate, generatedBits, strength, DEFAULT_GEN, WORDS } from "../src/lib/kw/generator";
import { vaultHealth, safeHref } from "../src/lib/kw/health";
if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;

(async () => {
  // RFC 6238 vectors (SHA1, 8 digits, secret "12345678901234567890")
  const sec = new TextEncoder().encode("12345678901234567890");
  const t = { secret: sec, digits: 8, period: 30, algorithm: "SHA1" as const };
  for (const [s, code] of [[59, "94287082"], [1111111109, "07081804"], [1234567890, "89005924"], [2000000000, "69279037"]] as const)
    assert.equal(totpCode(t, s * 1000).code, code);
  const t256 = { secret: new TextEncoder().encode("12345678901234567890123456789012"), digits: 8, period: 30, algorithm: "SHA256" as const };
  assert.equal(totpCode(t256, 59000).code, "46119246");
  const u = parseTotp("otpauth://totp/ACME:alice@x.com?secret=JBSWY3DPEHPK3PXP&issuer=ACME&digits=6");
  assert.ok(u && u.issuer === "ACME" && u.account === "alice@x.com" && u.digits === 6);
  assert.deepEqual(base32Decode("JBSWY3DPEHPK3PXP"), new Uint8Array([72,101,108,108,111,33,0xde,0xad,0xbe,0xef]));
  assert.equal(parseTotp("not a secret!"), null);

  // base64url round trip
  for (let n = 0; n < 40; n++) { const b = K.randomBytes(n); assert.deepEqual(K.unb64u(K.b64u(b)), b); }

  // secret key
  const sk = K.newSecretKey();
  assert.match(sk, /^KW1-[2-9A-HJ-NP-Z]{6}-[2-9A-HJ-NP-Z]{5}(-[2-9A-HJ-NP-Z]{5}){3}$/);
  assert.equal(K.normalizeSecretKey(sk.toLowerCase().replace(/-/g, " ")), sk);
  assert.equal(K.normalizeSecretKey(sk.replace(/^KW1-/, "")), sk);
  assert.equal(K.normalizeSecretKey("KW1-ABC"), null);

  // key derivation: deterministic, both secrets matter
  const salt = K.newSalt();
  const base = { email: "Ana@Example.com ", password: "correct horse battery", secretKey: sk, salt, iterations: 2000 };
  const t0 = Date.now();
  const a = await K.deriveKeys(base);
  const b = await K.deriveKeys({ ...base, email: "ana@example.com" });
  assert.equal(a.authKey, b.authKey); assert.deepEqual(a.encKey, b.encKey);
  assert.notEqual((await K.deriveKeys({ ...base, password: "correct horse batterY" })).authKey, a.authKey);
  assert.notEqual((await K.deriveKeys({ ...base, secretKey: K.newSecretKey() })).authKey, a.authKey);
  assert.notDeepEqual(a.encKey, K.unb64u(a.authKey));

  // WebCrypto PBKDF2 must match noble
  K.setPbkdf2Impl(async (pw, s, c) => new Uint8Array(await webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: c }, await webcrypto.subtle.importKey("raw", pw, "PBKDF2", false, ["deriveBits"]), 256)));
  const w = await K.deriveKeys(base);
  assert.equal(w.authKey, a.authKey);

  // vault key wrap
  const vk = K.newVaultKey();
  const wrapped = K.wrapVaultKey(a.encKey, vk);
  assert.deepEqual(K.unwrapVaultKey(a.encKey, wrapped), vk);
  const wrong = await K.deriveKeys({ ...base, password: "nope" });
  assert.throws(() => K.unwrapVaultKey(wrong.encKey, wrapped));

  // item sealing bound to id
  const item = { id: "x1", title: "AWS", password: "p@ss" };
  const sealed = K.sealJson(vk, item, K.itemAad("x1"));
  assert.deepEqual(K.openJson(vk, sealed, K.itemAad("x1")), item);
  assert.throws(() => K.openJson(vk, sealed, K.itemAad("x2")), "swapped id must fail");
  const raw = K.unb64u(sealed.slice(2)); raw[30] ^= 1;
  assert.throws(() => K.open(vk, "1." + K.b64u(raw), K.itemAad("x1")), "tamper must fail");
  assert.notEqual(K.sealJson(vk, item, "a"), K.sealJson(vk, item, "a"), "random nonce");

  // generator
  for (let i = 0; i < 200; i++) {
    const p = generate(DEFAULT_GEN);
    assert.equal(p.length, 20); assert.match(p, /[a-z]/); assert.match(p, /[A-Z]/); assert.match(p, /\d/); assert.match(p, /[!@#$%^&*\-_=+?]/);
  }
  assert.match(generate({ ...DEFAULT_GEN, mode: "pin", length: 6 }), /^\d{6}$/);
  const mem = generate({ ...DEFAULT_GEN, mode: "memorable" });
  assert.ok(mem.split("-").length === 5, mem);
  assert.ok(generatedBits(DEFAULT_GEN) > 110);
  assert.ok(WORDS.length > 500, "words " + WORDS.length);
  assert.equal(strength("password").score, 0);
  assert.equal(strength("123456789").score, 0);
  assert.ok(strength(generate(DEFAULT_GEN)).score === 4);
  assert.ok(strength("Tiger-Lemon-Cloud-River7!").score >= 3);

  const now = new Date().toISOString();
  const h = vaultHealth([
    { id: "1", type: "login", title: "a", password: "password", createdAt: now, updatedAt: now },
    { id: "2", type: "login", title: "b", password: "Same-Strong-Pass-99!", createdAt: now, updatedAt: now, totp: "JBSWY3DPEHPK3PXP" },
    { id: "3", type: "login", title: "c", password: "Same-Strong-Pass-99!", createdAt: "2020-01-01T00:00:00Z", updatedAt: now },
  ]);
  assert.equal(h.weak.length, 1); assert.equal(h.reused.length, 1); assert.equal(h.old.length, 1); assert.equal(h.no2fa.length, 2);
  assert.equal(safeHref("javascript:alert(1)"), null); assert.equal(safeHref("aws.amazon.com"), "https://aws.amazon.com");

  // timing for the real iteration count (noble vs webcrypto)
  console.log("words", WORDS.length, "| memorable:", mem, "| bits", generatedBits({ ...DEFAULT_GEN, mode: "memorable" }).toFixed(0));
  console.log("ALL CRYPTO TESTS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
import { strength as st2 } from "../src/lib/kw/generator";
for (const w of ["password123", "Password123!", "Sunshine2024!", "qwerty123456", "Monkey12345", "hellohello1"]) if (st2(w).score >= 2) { console.error("too generous:", w, st2(w)); process.exit(1); }
for (const g of ["Velvet-Orbit-Canoe-42", "Tiger-Lemon-Cloud-River7!", "x7#Kq9!mZ2@pL4"]) if (st2(g).score < 3) { console.error("too harsh:", g, st2(g)); process.exit(1); }
console.log("strength ok");
import * as K2 from "../src/lib/kw/crypto";
import { parseTotp as pt2 } from "../src/lib/kw/totp";
import { domainOf as d2 } from "../src/lib/kw/health";
for (const str of ["", "héllo wörld", "パスワード", "emoji 🔐🗝️", "a\u0000b"]) { if (K2.fromUtf8(K2.utf8(str)) !== str) { console.error("utf8 fail", str); process.exit(1); } if (Buffer.compare(Buffer.from(K2.utf8(str)), Buffer.from(str, "utf8")) !== 0) { console.error("utf8 encode mismatch", str); process.exit(1); } }
const tq = pt2("otpauth://totp/GitHub:ana%40x.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&period=60&algorithm=SHA256&digits=8");
if (!tq || tq.issuer !== "GitHub" || tq.account !== "ana@x.com" || tq.period !== 60 || tq.digits !== 8 || tq.algorithm !== "SHA256") { console.error("otpauth parse", tq); process.exit(1); }
if (pt2("otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP") !== null) { console.error("hotp should be rejected"); process.exit(1); }
for (const [u, d] of [["https://www.aws.amazon.com/console?x=1", "aws.amazon.com"], ["netflix.com", "netflix.com"], ["http://user:pw@Example.org:8080/a", "example.org"], ["", ""]]) if (d2(u) !== d) { console.error("domainOf", u, d2(u)); process.exit(1); }
console.log("rn-safe helpers ok");
