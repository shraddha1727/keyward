# Keyward — web app + API

Zero-knowledge password manager. Next.js 16 (web + API routes), Postgres (schema `keyward`, created automatically).
Live: https://keyward-psi.vercel.app · Android app: `../keyward-app`.

## Security model
- **Two-secret key derivation:** `PBKDF2-SHA256(master password, 100k) XOR HKDF(Secret Key)` → `encKey` (never leaves the device) and `authKey` (sent to the server, stored as a scrypt hash).
- **Secret Key:** 128 random bits generated on the device at sign-up (`KW1-…`), shown once in the Emergency Kit, never sent to the server.
- **Encryption:** random vault key wrapped by `encKey`; every item sealed with XChaCha20-Poly1305, bound to its id.
- **Share links:** item snapshot sealed with a random key that lives only in the URL fragment (`/s#id.key`); server enforces expiry, view limit and revocation.
- Server never sees plaintext items, master password or Secret Key. Login lockout after 10 failures; changing the password or "sign out everywhere" revokes all sessions.

## Run
```
cp .env.example .env.local   # DATABASE_URL, JWT_SECRET
npm install && npm run dev    # http://localhost:3020
npm run test:crypto           # crypto / TOTP / generator unit tests
BASE=http://localhost:3020 npx tsx tests/api.test.ts   # API end-to-end
```
