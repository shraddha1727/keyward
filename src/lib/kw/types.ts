/**
 * Keyward data model + HTTP API contract. Shared by web and the Expo app.
 * Base URL: https://<deployment> (local http://localhost:3020). Auth: `Authorization: Bearer <token>`.
 *
 * The server only ever sees: email, display name, KDF salt/iterations, a hash of authKey,
 * the wrapped vault key and sealed item/share blobs. It cannot read any item.
 *
 *  POST   /api/auth/prelogin   { email }                                        -> { salt, iterations }
 *  POST   /api/auth/signup     { email, name, salt, iterations, authKey, wrappedVaultKey } -> Session
 *  POST   /api/auth/login      { email, authKey }                               -> Session
 *  POST   /api/auth/logout-all                                                  -> { ok }   (revokes every session)
 *  GET    /api/account                                                          -> { account }
 *  PATCH  /api/account         { name }                                         -> { account }
 *  POST   /api/account/password { authKey, salt, iterations, newAuthKey, wrappedVaultKey } -> Session
 *  POST   /api/account/delete  { authKey }                                      -> { ok }
 *  GET    /api/items                                                            -> { items: SealedItem[] }
 *  PUT    /api/items/:id       { data, baseRev }   (baseRev 0 = create)         -> { item }  | 409 { item: current }
 *  DELETE /api/items/:id                                                        -> { ok }
 *  GET    /api/shares                                                           -> { shares: ShareInfo[] }
 *  POST   /api/shares          { id, itemId, data, expiresInHours, maxViews }   -> { share }
 *  DELETE /api/shares/:id                                                       -> { ok }  (revoke)
 *  POST   /api/s/:id           (public, no auth; counts a view)                 -> { data, expiresAt, viewsLeft }
 *
 * Errors: non-2xx `{ error: ErrorCode, message }`.
 */

export type ErrorCode =
  | "unauthorized" | "bad_request" | "not_found" | "conflict" | "exists"
  | "bad_credentials" | "locked" | "expired" | "rate_limited" | "server_error";

export type Account = { id: string; email: string; name: string; createdAt: string; passwordChangedAt: string };

export type Session = { token: string; account: Account; wrappedVaultKey: string; salt: string; iterations: number };

export type SealedItem = { id: string; data: string; rev: number; updatedAt: string };

export type ShareInfo = { id: string; itemId: string; expiresAt: string; maxViews: number | null; views: number; createdAt: string; revoked: boolean };

// ---------- decrypted (client-only) ----------
export type ItemType = "login" | "password" | "note" | "card";

export type Item = {
  id: string;
  type: ItemType;
  title: string;
  username?: string;
  password?: string;
  url?: string;
  totp?: string; // otpauth:// URI or base32 secret
  notes?: string;
  card?: { holder?: string; number?: string; expiry?: string; cvv?: string; pin?: string };
  favorite?: boolean;
  passwordHistory?: { value: string; changedAt: string }[];
  createdAt: string;
  updatedAt: string;
};

/** What a share link reveals (a snapshot, frozen at share time). */
export type SharedItem = Omit<Item, "id" | "favorite" | "passwordHistory" | "createdAt"> & { sharedBy: string };

export type VaultItem = Item & { rev: number };

export const TYPE_LABEL: Record<ItemType, string> = { login: "Login", password: "Password", note: "Secure note", card: "Card" };
