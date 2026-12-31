/** Vault health report, computed on-device from decrypted items (never sent anywhere). */
import { strength } from "./generator";
import type { Item } from "./types";

export type Health = {
  score: number; // 0..100
  weak: Item[];
  reused: { password: string; items: Item[] }[];
  old: Item[]; // password unchanged > 1 year
  no2fa: Item[]; // logins without a TOTP secret
  total: number;
};

const YEAR = 365 * 24 * 3600 * 1000;

export function vaultHealth(items: Item[], now = Date.now()): Health {
  const withPw = items.filter((i) => (i.type === "login" || i.type === "password") && i.password);
  const weak = withPw.filter((i) => strength(i.password).score <= 1);
  const groups = new Map<string, Item[]>();
  for (const i of withPw) groups.set(i.password!, [...(groups.get(i.password!) ?? []), i]);
  const reused = [...groups.entries()].filter(([, v]) => v.length > 1).map(([password, its]) => ({ password, items: its }));
  const old = withPw.filter((i) => {
    const changed = i.passwordHistory?.[0]?.changedAt ?? i.createdAt;
    return now - Date.parse(changed) > YEAR;
  });
  const no2fa = items.filter((i) => i.type === "login" && !i.totp);
  const reusedCount = reused.reduce((n, g) => n + g.items.length, 0);
  const n = Math.max(withPw.length, 1);
  const score = withPw.length ? Math.round(100 - (weak.length / n) * 45 - (reusedCount / n) * 40 - (old.length / n) * 15) : 100;
  return { score: Math.max(0, Math.min(100, score)), weak, reused, old, no2fa, total: withPw.length };
}

export function domainOf(url?: string): string {
  if (!url) return "";
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@/?#]*@)?([^/?#:]+)/i.exec(url.trim());
  return (m?.[1] ?? url).toLowerCase().replace(/^www\./, "");
}

/** https:// prefix for opening; refuses javascript: and other schemes. */
export function safeHref(url?: string): string | null {
  if (!url) return null;
  const u = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
  return /^https?:\/\//i.test(u) ? u : null;
}
