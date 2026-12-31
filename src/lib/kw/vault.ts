/**
 * Vault store (zustand), shared by web + app. Keys live only in memory; storage of the
 * "remembered device" (email, name, Secret Key, token) is injected per platform.
 */
import { create } from "zustand";
import { api, ApiErr, configureApi } from "./api";
import * as K from "./crypto";
import type { Account, Item, SealedItem, Session, ShareInfo, SharedItem, VaultItem } from "./types";

export type Device = { email: string; name: string; secretKey: string; token?: string };
export type DeviceStorage = { load: () => Promise<Device | null>; save: (d: Device | null) => Promise<void> };

type Status = "booting" | "welcome" | "locked" | "unlocked";

type State = {
  status: Status;
  device: Device | null;
  account: Account | null;
  items: VaultItem[];
  shares: ShareInfo[];
  syncing: boolean;
  lastSync: number;
};

type Actions = {
  init: (o: { base?: string; storage: DeviceStorage }) => Promise<void>;
  signUp: (o: { email: string; name: string; password: string; secretKey: string }) => Promise<void>;
  signIn: (o: { email: string; secretKey: string; password: string }) => Promise<void>;
  unlock: (password: string) => Promise<void>;
  unlockWithVaultKey: (vaultKey: Uint8Array) => Promise<void>;
  lock: () => void;
  forgetDevice: () => Promise<void>;
  sync: () => Promise<void>;
  save: (item: Item) => Promise<VaultItem>;
  remove: (id: string) => Promise<void>;
  loadShares: () => Promise<void>;
  share: (item: Item, o: { hours: number; maxViews: number | null; include: { notes: boolean; totp: boolean } }) => Promise<string>;
  revokeShare: (id: string) => Promise<void>;
  rename: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  verifyPassword: (password: string) => Promise<boolean>;
  exportVaultKey: () => Uint8Array | null;
};

// in-memory secrets (never persisted by this module)
let vaultKey: Uint8Array | null = null;
let storage: DeviceStorage = { load: async () => null, save: async () => {} };
let token: string | null = null;
let shareOrigin = "";

/** Public origin used to build share links (web: location.origin; app: the API base). */
export const setShareOrigin = (o: string) => (shareOrigin = o.replace(/\/$/, ""));

const EMPTY = { account: null, items: [] as VaultItem[], shares: [] as ShareInfo[], lastSync: 0 };

export const useVault = create<State & Actions>()((set, get) => {
  const decrypt = (s: SealedItem): VaultItem | null => {
    try {
      const it = K.openJson<Item>(vaultKey!, s.data, K.itemAad(s.id));
      return { ...it, id: s.id, rev: s.rev };
    } catch {
      return null; // undecryptable (tampered / foreign) — skip
    }
  };

  const persist = async (d: Device | null) => {
    set({ device: d });
    await storage.save(d);
  };

  const begin = async (s: Session, vk: Uint8Array, d: Device) => {
    vaultKey = vk;
    token = s.token;
    await persist({ ...d, name: s.account.name, token: s.token });
    set({ account: s.account, status: "unlocked" });
    await get().sync();
  };

  const login = async (email: string, secretKey: string, password: string) => {
    const pre = await api<{ salt: string; iterations: number }>("/auth/prelogin", { body: { email }, auth: false });
    const keys = await K.deriveKeys({ email, password, secretKey, salt: pre.salt, iterations: pre.iterations });
    const s = await api<Session>("/auth/login", { body: { email: K.normEmail(email), authKey: keys.authKey }, auth: false });
    let vk: Uint8Array;
    try {
      vk = K.unwrapVaultKey(keys.encKey, s.wrappedVaultKey);
    } catch {
      throw new ApiErr(401, "bad_credentials", "Couldn't decrypt your vault. Check your Secret Key.");
    }
    keys.encKey.fill(0);
    return { s, vk };
  };

  return {
    status: "booting",
    device: null,
    syncing: false,
    ...EMPTY,

    async init(o) {
      storage = o.storage;
      configureApi({
        base: o.base,
        token: () => token,
        onUnauthorized: () => {
          // token revoked/expired: keep the device, require the master password again
          if (get().status === "unlocked") get().lock();
        },
      });
      const d = await storage.load().catch(() => null);
      token = d?.token ?? null;
      set({ device: d, status: d ? "locked" : "welcome" });
    },

    async signUp({ email, name, password, secretKey }) {
      const salt = K.newSalt();
      const iterations = K.KDF_ITERATIONS;
      const keys = await K.deriveKeys({ email, password, secretKey, salt, iterations });
      const vk = K.newVaultKey();
      const wrappedVaultKey = K.wrapVaultKey(keys.encKey, vk);
      keys.encKey.fill(0);
      const s = await api<Session>("/auth/signup", { body: { email: K.normEmail(email), name, salt, iterations, authKey: keys.authKey, wrappedVaultKey }, auth: false });
      await begin(s, vk, { email: s.account.email, name: s.account.name, secretKey });
    },

    async signIn({ email, secretKey, password }) {
      const sk = K.normalizeSecretKey(secretKey);
      if (!sk) throw new ApiErr(400, "bad_request", "That Secret Key doesn't look right. It starts with KW1-.");
      const { s, vk } = await login(email, sk, password);
      await begin(s, vk, { email: s.account.email, name: s.account.name, secretKey: sk });
    },

    async unlock(password) {
      const d = get().device;
      if (!d) throw new Error("No account on this device");
      const { s, vk } = await login(d.email, d.secretKey, password);
      await begin(s, vk, d);
    },

    /** Biometric path (app): vault key came from the OS keystore; reuse the stored session token. */
    async unlockWithVaultKey(vk) {
      const d = get().device;
      if (!d?.token) throw new Error("Sign in with your master password");
      vaultKey = vk;
      token = d.token;
      const { account } = await api<{ account: Account }>("/account").catch((e) => {
        vaultKey = null;
        throw e;
      });
      set({ account, status: "unlocked" });
      await get().sync();
    },

    lock() {
      vaultKey?.fill(0);
      vaultKey = null;
      set({ ...EMPTY, status: get().device ? "locked" : "welcome" });
    },

    async forgetDevice() {
      get().lock();
      token = null;
      await persist(null);
      set({ status: "welcome" });
    },

    async sync() {
      if (!vaultKey) return;
      set({ syncing: true });
      try {
        const { items } = await api<{ items: SealedItem[] }>("/items");
        const list = items.map(decrypt).filter((x): x is VaultItem => !!x);
        set({ items: list, lastSync: Date.now() });
      } finally {
        set({ syncing: false });
      }
    },

    async save(item) {
      if (!vaultKey) throw new Error("Vault is locked");
      const now = new Date().toISOString();
      const prev = get().items.find((i) => i.id === item.id);
      const next: Item = { ...item, updatedAt: now };
      if (prev?.password && item.password !== prev.password) {
        next.passwordHistory = [{ value: prev.password, changedAt: now }, ...(prev.passwordHistory ?? [])].slice(0, 20);
      }
      const { rev: _r, ...plain } = next as VaultItem;
      void _r;
      const data = K.sealJson(vaultKey, plain, K.itemAad(item.id));
      try {
        const { item: s } = await api<{ item: SealedItem }>(`/items/${item.id}`, { method: "PUT", body: { data, baseRev: prev?.rev ?? 0 } });
        const v = { ...plain, id: s.id, rev: s.rev } as VaultItem;
        set({ items: [v, ...get().items.filter((i) => i.id !== v.id)] });
        return v;
      } catch (e) {
        if (e instanceof ApiErr && e.code === "conflict") {
          await get().sync();
          throw new ApiErr(409, "conflict", "This item was changed on another device. We loaded the latest version — please review and save again.");
        }
        throw e;
      }
    },

    async remove(id) {
      await api(`/items/${id}`, { method: "DELETE" });
      set({ items: get().items.filter((i) => i.id !== id), shares: get().shares.map((s) => (s.itemId === id ? { ...s, revoked: true } : s)) });
    },

    async loadShares() {
      const { shares } = await api<{ shares: ShareInfo[] }>("/shares");
      set({ shares });
    },

    async share(item, { hours, maxViews, include }) {
      const id = K.newId();
      const key = K.randomBytes(32);
      const snap: SharedItem = {
        type: item.type, title: item.title, username: item.username, password: item.password, url: item.url,
        totp: include.totp ? item.totp : undefined, notes: include.notes ? item.notes : undefined,
        card: item.card, updatedAt: item.updatedAt, sharedBy: get().account?.name ?? "",
      };
      const data = K.sealJson(key, snap, K.shareAad(id));
      const { share } = await api<{ share: ShareInfo }>("/shares", { body: { id, itemId: item.id, data, expiresInHours: hours, maxViews } });
      set({ shares: [share, ...get().shares] });
      return `${shareOrigin}/s#${id}.${K.b64u(key)}`;
    },

    async revokeShare(id) {
      await api(`/shares/${id}`, { method: "DELETE" });
      set({ shares: get().shares.map((s) => (s.id === id ? { ...s, revoked: true } : s)) });
    },

    async rename(name) {
      const { account } = await api<{ account: Account }>("/account", { method: "PATCH", body: { name } });
      set({ account });
      const d = get().device;
      if (d) await persist({ ...d, name: account.name });
    },

    async verifyPassword(password) {
      const d = get().device;
      if (!d) return false;
      const pre = await api<{ salt: string; iterations: number }>("/auth/prelogin", { body: { email: d.email }, auth: false });
      const keys = await K.deriveKeys({ email: d.email, password, secretKey: d.secretKey, salt: pre.salt, iterations: pre.iterations });
      try {
        // local check: the wrapped key we hold is authoritative
        const s = await api<Session>("/auth/login", { body: { email: d.email, authKey: keys.authKey }, auth: false });
        K.unwrapVaultKey(keys.encKey, s.wrappedVaultKey);
        token = s.token;
        await persist({ ...d, token: s.token });
        return true;
      } catch {
        return false;
      } finally {
        keys.encKey.fill(0);
      }
    },

    async changePassword(current, next) {
      const d = get().device;
      if (!d || !vaultKey) throw new Error("Vault is locked");
      const pre = await api<{ salt: string; iterations: number }>("/auth/prelogin", { body: { email: d.email }, auth: false });
      const old = await K.deriveKeys({ email: d.email, password: current, secretKey: d.secretKey, salt: pre.salt, iterations: pre.iterations });
      const salt = K.newSalt();
      const iterations = K.KDF_ITERATIONS;
      const nk = await K.deriveKeys({ email: d.email, password: next, secretKey: d.secretKey, salt, iterations });
      const wrappedVaultKey = K.wrapVaultKey(nk.encKey, vaultKey);
      old.encKey.fill(0);
      nk.encKey.fill(0);
      const s = await api<Session>("/account/password", { body: { authKey: old.authKey, salt, iterations, newAuthKey: nk.authKey, wrappedVaultKey } });
      token = s.token;
      await persist({ ...d, token: s.token });
      set({ account: s.account });
    },

    async signOutEverywhere() {
      await api("/auth/logout-all", { body: {} });
      get().lock();
    },

    async deleteAccount(password) {
      const d = get().device;
      if (!d) return;
      const pre = await api<{ salt: string; iterations: number }>("/auth/prelogin", { body: { email: d.email }, auth: false });
      const keys = await K.deriveKeys({ email: d.email, password, secretKey: d.secretKey, salt: pre.salt, iterations: pre.iterations });
      keys.encKey.fill(0);
      await api("/account/delete", { body: { authKey: keys.authKey } });
      await get().forgetDevice();
    },

    exportVaultKey: () => (vaultKey ? new Uint8Array(vaultKey) : null),
  };
});

/** Decrypt a share link fragment ("<id>.<key>") fetched from the public endpoint. */
export async function openShare(fragment: string): Promise<{ item: SharedItem; expiresAt: string; viewsLeft: number | null }> {
  const [id, key] = fragment.replace(/^#/, "").split(".");
  if (!id || !key) throw new ApiErr(400, "bad_request", "This link is incomplete. Ask the sender to copy it again.");
  const r = await api<{ data: string; expiresAt: string; viewsLeft: number | null }>(`/s/${id}`, { body: {}, auth: false });
  try {
    return { item: K.openJson<SharedItem>(K.unb64u(key), r.data, K.shareAad(id)), expiresAt: r.expiresAt, viewsLeft: r.viewsLeft };
  } catch {
    throw new ApiErr(400, "bad_request", "This link is damaged and can't be decrypted. Ask the sender for a new one.");
  }
}

export function blankItem(type: Item["type"]): Item {
  const now = new Date().toISOString();
  return { id: K.newId(), type, title: "", createdAt: now, updatedAt: now };
}
