# Keyward

A zero-knowledge password manager: every item is encrypted on your device with keys the server never holds.

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![noble](https://img.shields.io/badge/crypto-%40noble-1F2937)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

**Live demo:** https://keyward-psi.vercel.app (also the hosted API used by the [Android client](https://github.com/shraddha1727/keyward-app))

## Overview

Most password managers ask users to trust the vendor's servers with their secrets. Keyward removes that trust requirement: the master password and a device-generated Secret Key never leave the client, all vault items are sealed with XChaCha20-Poly1305 before upload, and the server stores only ciphertext plus a hash of a derived authentication key. The database can be stolen in full without exposing a single password.

This repository is the web app and the HTTP API. It serves anyone who wants a personal vault with logins, standalone passwords, secure notes and cards, a built-in TOTP authenticator, a strength / reuse health report, and expiring share links that reveal exactly one item. The same `src/lib/kw/` client library is shared verbatim with the Expo Android app.

## Features

**Vault**
- Four item types: login, password, secure note, card. Favourites, search, and per-item password history (last 20 values).
- Built-in authenticator: RFC 6238 TOTP (SHA1 / SHA256 / SHA512, 6-8 digits) from an `otpauth://` URI or base32 secret, rendered live next to the login it protects.
- Password generator with random, memorable (word-based) and PIN modes, plus an entropy estimate and strength meter.
- Health report computed on-device: weak, reused and year-old passwords, logins without 2FA, and an overall 0-100 score.
- Optimistic concurrency: edits made on another device surface as a conflict with the latest version instead of silently overwriting.

**Sharing**
- Share a single item via a link whose decryption key lives only in the URL fragment. Sender chooses expiry (1 hour to 30 days), optional view limit (1-100) and whether notes / TOTP are included.
- Shares list with view counts and one-click revoke; deleting an item revokes its shares.

**Account and sessions**
- Sign-up generates a Secret Key and shows a one-time Emergency Kit (print / download).
- Auto-lock after a configurable idle period; change master password; "sign out everywhere"; delete account (requires master password).
- Login lockout after 10 failed attempts (15 minutes); no account enumeration on the prelogin endpoint.

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Framework | Next.js 16 App Router (web UI + route handlers) | One deployable for client and API |
| Language | TypeScript | Shared types between client, server and the mobile app |
| Crypto | `@noble/ciphers` (XChaCha20-Poly1305), `@noble/hashes` (PBKDF2, HKDF, HMAC, SHA-2) | Audited, dependency-free, runs identically in browser, Node and React Native |
| Key derivation (web) | WebCrypto PBKDF2 swapped in via `setPbkdf2Impl` | Same output as noble, roughly 20x faster in the browser |
| State | zustand | Small store; secrets kept in module scope, never serialised |
| Database | PostgreSQL via `postgres` (porsager) | Plain SQL, schema created on first request |
| Server auth | HMAC-SHA256 stateless tokens, scrypt-hashed auth keys (`node:crypto`) | No session table; revocation via `token_version` |
| UI | React 19, Tailwind CSS 4, lucide-react | Fast iteration |

## Architecture

The browser does all cryptography. The API is a thin, validated storage layer: it authenticates a derived key, stores opaque blobs, enforces limits and share rules, and never receives a master password, Secret Key or plaintext.

```
 Browser (src/lib/kw + src/components)
 ┌─────────────────────────────────────────────┐
 │ master password + Secret Key ──▶ deriveKeys  │
 │        encKey ─▶ unwrap vault key ─▶ open()   │     Bearer token
 │        authKey ──────────────────────────────┼────────────────▶  /api/*  (src/server/http.ts)
 │ items sealed with vault key (AAD = item id)  │   sealed blobs        │ scrypt(authKey), token_version
 │ share key stays in URL fragment  /s#id.key   │                       ▼
 └─────────────────────────────────────────────┘           Postgres schema `keyward`
                                                            accounts · items · shares  (ciphertext only)
```

```
.
├── src/
│   ├── app/
│   │   ├── page.tsx         vault SPA
│   │   ├── s/page.tsx       public share viewer (decrypts from the URL fragment)
│   │   └── api/             auth, account, items, shares, s (public share fetch)
│   ├── components/          app, auth (sign up / kit / sign in / unlock), vault, item-edit,
│   │                        item-view, generator, panels (share, health, shares, settings), share-view
│   ├── lib/kw/              shared client library: crypto, vault store, api, totp, generator, health, types
│   ├── server/              auth (tokens, scrypt), db (schema bootstrap), http (route wrapper, validators), session
│   └── proxy.ts             CORS preflight for Bearer-token clients
├── tests/                   crypto.test.ts (unit), api.test.ts (end-to-end against a running server)
└── .env.example
```

## Security model

Everything below is as implemented in `src/lib/kw/crypto.ts`, `src/lib/kw/vault.ts` and `src/server/*`.

**Key derivation (two secrets).** At sign-up the client generates a 128-bit Secret Key (`KW1-XXXXXX-XXXXX-XXXXX-XXXXX-XXXXX`, 32-symbol alphabet without 0/O/1/I) and a random 16-byte salt. On every login:

1. `pwSalt = HKDF-SHA256(salt, info="kw1:pw-salt", context=email)`
2. `p = PBKDF2-SHA256(NFKC(master password), pwSalt, 100 000 iterations)`
3. `s = HKDF-SHA256(Secret Key, info="kw1:sk", context=email)`
4. `base = p XOR s`
5. `encKey = HKDF(base, salt, "kw1:enc")` and `authKey = HKDF(base, salt, "kw1:auth")`

The server stores the salt and iteration count and returns them from `/api/auth/prelogin`; unknown emails receive a deterministic fake salt so the endpoint does not reveal who has an account. Because `base` depends on both secrets, a leaked database cannot be brute-forced through the master password alone.

**What is encrypted client-side.** A random 256-bit vault key is wrapped with `encKey` (AAD `kw1:vault-key`). Each item is serialised to JSON and sealed with the vault key using XChaCha20-Poly1305 with a random 192-bit nonce and associated data `kw1:item:<id>`, so the server cannot swap one item's blob for another. Ciphertext is versioned (`"1." + base64url`). Share snapshots are sealed with a fresh random 256-bit key and AAD `kw1:share:<id>`; that key is placed only in the URL fragment (`/s#<id>.<key>`), which browsers never send to the server.

**What the server sees.** Email, display name, KDF salt and iterations, an scrypt hash (N=16384, r=8, p=1, per-record salt) of `authKey`, the wrapped vault key, sealed item blobs with revision numbers, and share metadata (expiry, view limit, view count, revoked flag). It cannot read any item, the master password, the Secret Key, `encKey` or the vault key.

**Sessions and account controls.** Tokens are HMAC-SHA256 signed payloads `{sub, v, exp}` valid for 30 days; `v` must equal the account's `token_version`, which is incremented on password change and "sign out everywhere", revoking every outstanding token without a session table. Password change re-derives keys on the client and re-wraps the unchanged vault key, so items are not re-encrypted. Ten failed logins lock the account for 15 minutes; login timing is equalised for unknown emails. Request bodies are capped at 256 KB, sealed blobs at 64 KB, and the vault at 5 000 items.

**In memory only.** `encKey` is zeroed immediately after wrapping or unwrapping; the vault key lives in module scope in `vault.ts` and is zeroed on lock. The web client persists only the "remembered device" record (email, name, Secret Key, session token) in `localStorage` so a returning user types just the master password.

## Key engineering decisions

- **Shared client library** (`src/lib/kw/`). Crypto, vault store, API wrapper, TOTP, generator and health are plain TypeScript with no DOM or Node dependencies (hand-rolled UTF-8 and base64url, injectable PBKDF2 and storage), so the identical files power the Expo app.
- **AAD-bound ciphertexts** (`crypto.ts`). Every `seal()` call takes a purpose string that includes the item or share id, turning a blob-substitution attack into an authentication failure.
- **Optimistic concurrency on items** (`/api/items/[id]`, `vault.save`). `PUT` carries `baseRev`; a mismatch returns 409 with the server's copy, and the client re-syncs and asks the user to re-apply.
- **Public share endpoint is POST** (`/api/s/[id]`). Link-preview bots issue GET, so a view is only counted when the share page actually opens it, and the single SQL `UPDATE ... RETURNING` enforces expiry, view limit and revocation atomically.
- **Stateless revocable sessions** (`src/server/auth.ts`). A per-account `token_version` gives "sign out everywhere" semantics with zero session storage.
- **Zero-config schema** (`src/server/db.ts`). Tables are created idempotently in the `keyward` schema on first request, so the app can share a database with other projects.

## Getting started

Prerequisites: Node.js 20+ and a PostgreSQL database (a Neon pooler URL works).

```bash
cp .env.example .env.local    # DATABASE_URL, JWT_SECRET
npm install
npm run dev                   # http://localhost:3020
```

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string; the `keyward` schema is created automatically |
| `JWT_SECRET` | Signs session tokens and the prelogin fake-salt HMAC (`openssl rand -base64 32`) |

Tests:

```bash
npm run test:crypto                                   # KDF, seal/open, TOTP, generator, strength (no server needed)
BASE=http://localhost:3020 npx tsx tests/api.test.ts  # end-to-end: signup, items, conflicts, shares, lockout
```

## API reference

Base path `/api`. Authenticated routes expect `Authorization: Bearer <token>`. Errors are `{ error: <code>, message }`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/prelogin` | Public | `{ email }` -> `{ salt, iterations }` (fake values for unknown emails) |
| POST | `/auth/signup` | Public | Create account from salt, iterations, authKey, wrapped vault key -> session |
| POST | `/auth/login` | Public | `{ email, authKey }` -> session (423 when locked) |
| POST | `/auth/logout-all` | Bearer | Bump `token_version`, revoking all sessions |
| GET, PATCH | `/account` | Bearer | Read / rename account |
| POST | `/account/password` | Bearer | Rotate salt, authKey and wrapped vault key; revokes other sessions |
| POST | `/account/delete` | Bearer | Delete account after re-checking authKey |
| GET | `/items` | Bearer | All sealed items |
| PUT | `/items/[id]` | Bearer | Create (`baseRev` 0) or update; 409 returns the current server copy |
| DELETE | `/items/[id]` | Bearer | Delete item and revoke its shares |
| GET, POST | `/shares` | Bearer | List shares (90 days) / create a sealed share |
| DELETE | `/shares/[id]` | Bearer | Revoke a share |
| POST | `/s/[id]` | Public | Fetch a share blob; counts one view; 410 when expired, exhausted or revoked |

## Screenshots

Screenshots coming soon.

<!-- add images under docs/screenshots and reference them here -->

## Limitations and roadmap

- Single-user vaults only; no organisations, folders or item-level sharing between accounts.
- No browser extension or autofill; items are copied manually.
- No import / export of vault data yet.
- The Secret Key is held in `localStorage` on remembered web devices; a stolen browser profile still needs the master password, but there is no WebAuthn or hardware-key unlock.

Next steps: encrypted vault export / import, a browser extension for autofill, WebAuthn-based unlock, and Argon2id as a selectable KDF alongside PBKDF2.

## Author

Built by [Shraddha](https://github.com/shraddha1727).
