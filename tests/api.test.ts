import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import * as K from "../src/lib/kw/crypto";
import { useVault, openShare, blankItem, setShareOrigin } from "../src/lib/kw/vault";
import { api, ApiErr } from "../src/lib/kw/api";
if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;
K.setPbkdf2Impl(async (pw, s, c) => new Uint8Array(await webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: c }, await webcrypto.subtle.importKey("raw", pw, "PBKDF2", false, ["deriveBits"]), 256)));
const BASE = process.env.BASE ?? "http://localhost:3020";
const rej = async (p: Promise<unknown>, status: number) => { try { await p; assert.fail("expected " + status); } catch (e) { assert.ok(e instanceof ApiErr, String(e)); assert.equal((e as ApiErr).status, status, (e as Error).message); } };

(async () => {
  let saved: any = null;
  const storage = { load: async () => saved, save: async (d: any) => { saved = d; } };
  const V = useVault;
  await V.getState().init({ base: BASE, storage });
  setShareOrigin(BASE);
  const email = `qa+${Date.now()}@keyward.test`;
  const sk = K.newSecretKey();
  const t0 = Date.now();
  await V.getState().signUp({ email, name: "QA Tester", password: "Tiger-Lemon-Cloud-9!", secretKey: sk });
  console.log("signup ms", Date.now() - t0);
  assert.equal(V.getState().status, "unlocked");
  await rej(V.getState().signUp({ email, name: "dup", password: "x", secretKey: sk }), 409);

  // create items
  const a = { ...blankItem("login"), title: "AWS", username: "ana@x.com", password: "Old-Pass-123!", url: "aws.amazon.com", totp: "JBSWY3DPEHPK3PXP", notes: "root acct" };
  const sa = await V.getState().save(a);
  assert.equal(sa.rev, 1);
  const sb = await V.getState().save({ ...blankItem("note"), title: "Wifi", notes: "pw: hunter2" });
  const sa2 = await V.getState().save({ ...sa, password: "New-Pass-456!" });
  assert.equal(sa2.rev, 2); assert.equal(sa2.passwordHistory?.[0].value, "Old-Pass-123!");

  // server only holds ciphertext
  const raw = await api<{ items: { data: string }[] }>("/items");
  assert.equal(raw.items.length, 2);
  for (const r of raw.items) { assert.ok(!r.data.includes("AWS") && !r.data.includes("hunter2")); }

  // stale rev -> conflict
  await rej(api(`/items/${sa.id}`, { method: "PUT", body: { data: raw.items[0].data, baseRev: 1 } }), 409);

  // share link
  const link = await V.getState().share(sa2, { hours: 24, maxViews: 2, include: { notes: false, totp: true } });
  const frag = link.split("#")[1];
  const o1 = await openShare(frag);
  assert.equal(o1.item.title, "AWS"); assert.equal(o1.item.password, "New-Pass-456!"); assert.equal(o1.item.notes, undefined); assert.equal(o1.item.sharedBy, "QA Tester"); assert.equal(o1.viewsLeft, 1);
  await openShare(frag);
  await rej(openShare(frag), 410); // view limit
  await rej(openShare(frag.split(".")[0] + "." + K.b64u(K.randomBytes(32))), 410);
  const link2 = await V.getState().share(sa2, { hours: 1, maxViews: null, include: { notes: true, totp: true } });
  const f2 = link2.split("#")[1];
  await rej(openShare(f2.split(".")[0] + "." + K.b64u(K.randomBytes(32))), 400); // wrong key -> can't decrypt
  await V.getState().loadShares(); assert.equal(V.getState().shares.length, 2);
  await V.getState().revokeShare(f2.split(".")[0]);
  await rej(openShare(f2), 410);
  await rej(openShare("AAAAAAAAAAAAAAAAAAAAAA.AAAA"), 404);

  // lock / unlock
  V.getState().lock(); assert.equal(V.getState().status, "locked"); assert.equal(V.getState().items.length, 0);
  await rej(V.getState().unlock("wrong password"), 401);
  await V.getState().unlock("Tiger-Lemon-Cloud-9!");
  assert.equal(V.getState().items.length, 2);
  assert.equal(V.getState().items.find(i => i.id === sb.id)?.notes, "pw: hunter2");

  // sign in on a "new device" needs the secret key
  let saved2: any = null;
  const other = { load: async () => saved2, save: async (d: any) => { saved2 = d; } };
  const oldTokenBefore = saved.token;
  await V.getState().init({ base: BASE, storage: other });
  await rej(V.getState().signIn({ email, secretKey: K.newSecretKey(), password: "Tiger-Lemon-Cloud-9!" }), 401);
  await V.getState().signIn({ email: email.toUpperCase(), secretKey: sk.replace(/-/g, "").toLowerCase(), password: "Tiger-Lemon-Cloud-9!" });
  assert.equal(V.getState().items.length, 2);

  // change password -> old sessions die, new password works, items intact
  await V.getState().changePassword("Tiger-Lemon-Cloud-9!", "Brand-New-Master-77");
  const r = await fetch(BASE + "/api/items", { headers: { authorization: "Bearer " + oldTokenBefore } });
  assert.equal(r.status, 401);
  V.getState().lock();
  await rej(V.getState().unlock("Tiger-Lemon-Cloud-9!"), 401);
  await V.getState().unlock("Brand-New-Master-77");
  assert.equal(V.getState().items.length, 2);

  // prelogin doesn't reveal accounts
  const p1 = await api<{ salt: string; iterations: number }>("/auth/prelogin", { body: { email: "nobody-" + Date.now() + "@x.com" }, auth: false });
  assert.ok(p1.salt.length >= 22 && p1.iterations === 100000);

  // validation
  await rej(api("/items/short", { method: "PUT", body: { data: "x", baseRev: 0 } }), 400);
  await rej(api("/auth/login", { body: { email: "bad", authKey: "x" }, auth: false }), 400);

  // delete account
  await V.getState().deleteAccount("Brand-New-Master-77");
  assert.equal(V.getState().status, "welcome");
  await rej(openShare(frag), 404);
  console.log("ALL API TESTS PASSED");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
