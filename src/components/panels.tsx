"use client";

import { Ban, Check, Clock, Copy, Eye, KeyRound, Link2, LogOut, ShieldAlert, ShieldCheck, Trash2, TriangleAlert, Users } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { errMsg } from "@/lib/kw/api";
import { maskSecretKey } from "@/lib/kw/crypto";
import { strength } from "@/lib/kw/generator";
import { vaultHealth } from "@/lib/kw/health";
import type { Item, VaultItem } from "@/lib/kw/types";
import { useVault } from "@/lib/kw/vault";
import { Kit } from "./auth";
import { ItemAvatar } from "./item-view";
import { Button, copySecret, cx, Field, Input, Modal, PasswordInput, Segmented, StrengthMeter, toast, Toggle } from "./ui";

// ---------- Share dialog ----------
const EXPIRY = [
  { value: "1", label: "1 hour" },
  { value: "24", label: "1 day" },
  { value: "168", label: "7 days" },
  { value: "720", label: "30 days" },
];

export function ShareDialog({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const share = useVault((s) => s.share);
  const [hours, setHours] = useState("168");
  const [once, setOnce] = useState(false);
  const [notes, setNotes] = useState(false);
  const [totp, setTotp] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setLink(null);
    setErr(null);
  }, [item?.id]);
  if (!item) return null;
  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      setLink(await share(item, { hours: Number(hours), maxViews: once ? 1 : null, include: { notes, totp } }));
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={`Share “${item.title}”`} sub="Anyone with the link can view a copy of this item. It's encrypted — the key is in the link itself and never reaches our servers.">
      {!link ? (
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-[13px] font-semibold text-sec">Link expires after</p>
            <Segmented className="w-full" value={hours} onChange={setHours} options={EXPIRY} />
          </div>
          <div className="space-y-3 rounded-xl bg-surf p-4">
            <Line label="Only 1 view" sub="Link stops working after it's opened once"><Toggle on={once} onChange={setOnce} label="Only 1 view" /></Line>
            {item.totp && <Line label="Include one-time password" sub="Recipient sees the live 2FA code"><Toggle on={totp} onChange={setTotp} label="Include one-time password" /></Line>}
            {item.notes && <Line label="Include notes"><Toggle on={notes} onChange={setNotes} label="Include notes" /></Line>}
          </div>
          {err && <p className="text-sm font-medium text-bad">{err}</p>}
          <Button className="w-full" size="lg" loading={busy} icon={<Link2 className="size-4" />} onClick={create}>Create link</Button>
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-2 rounded-xl border border-b200 bg-b50 p-2 pl-3">
            <input readOnly value={link} className="pw min-w-0 flex-1 bg-transparent text-[13px] text-b700 outline-none" onFocus={(e) => e.target.select()} aria-label="Share link" data-testid="share-link" />
            <Button size="sm" icon={<Copy className="size-4" />} onClick={() => copySecret(link, "Link copied", false)}>Copy</Button>
          </div>
          <p className="mt-3 flex items-center gap-2 text-[13px] text-sec"><Clock className="size-4" /> Expires in {EXPIRY.find((e) => e.value === hours)?.label}{once ? " · 1 view" : ""}. You can revoke it any time from Shared links.</p>
          <Button kind="secondary" className="mt-5 w-full" onClick={onClose}>Done</Button>
        </div>
      )}
    </Modal>
  );
}

function Line({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <p className="text-[14px] font-medium">{label}</p>
        {sub && <p className="text-[12px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// ---------- Health ----------
export function HealthPanel({ items, open }: { items: VaultItem[]; open: (id: string) => void }) {
  const h = useMemo(() => vaultHealth(items), [items]);
  const color = h.score >= 80 ? "var(--color-ok)" : h.score >= 50 ? "var(--color-warn)" : "var(--color-bad)";
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Password health</h1>
      <p className="mt-1 text-sm text-sec">Checked on this device. Nothing is sent anywhere.</p>
      <div className="mt-6 flex flex-col gap-5 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 100 100" className="size-28 -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-line)" strokeWidth="10" />
            <circle cx="50" cy="50" r="42" fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(h.score / 100) * 264} 264`} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-3xl font-extrabold" data-testid="health-score">{h.score}</span><span className="text-[11px] font-semibold text-muted">of 100</span></div>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat n={h.weak.length} label="Weak" bad />
          <Stat n={h.reused.reduce((n, g) => n + g.items.length, 0)} label="Reused" bad />
          <Stat n={h.old.length} label="Over a year old" />
          <Stat n={h.no2fa.length} label="Without 2FA" />
        </div>
      </div>
      {h.total === 0 && <p className="mt-6 text-sm text-sec">Add some logins to see how healthy your passwords are.</p>}
      <Group title="Weak passwords" icon={<ShieldAlert className="size-4 text-bad" />} empty="No weak passwords" items={h.weak} open={open} note={(i) => strength(i.password).label} />
      {h.reused.length > 0 && (
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-[15px] font-bold"><Users className="size-4 text-bad" /> Reused passwords</h2>
          {h.reused.map((g, i) => (
            <div key={i} className="mt-3 overflow-hidden rounded-2xl border border-line bg-white">
              <p className="bg-surf px-4 py-2 text-[12px] font-semibold text-sec">Same password used on {g.items.length} items</p>
              {g.items.map((it) => <HRow key={it.id} item={it} open={open} />)}
            </div>
          ))}
        </section>
      )}
      <Group title="Not changed in over a year" icon={<Clock className="size-4 text-warn" />} items={h.old} open={open} />
      <Group title="Logins without two-factor codes" icon={<KeyRound className="size-4 text-muted" />} items={h.no2fa} open={open} note={() => "Add a 2FA secret"} />
    </div>
  );
}
function Stat({ n, label, bad }: { n: number; label: string; bad?: boolean }) {
  return (
    <div className="rounded-xl bg-surf p-3">
      <p className={cx("text-2xl font-bold", n && bad ? "text-bad" : "text-ink")}>{n}</p>
      <p className="text-[12px] font-medium text-sec">{label}</p>
    </div>
  );
}
function Group({ title, icon, items, open, note, empty }: { title: string; icon: ReactNode; items: Item[]; open: (id: string) => void; note?: (i: Item) => string; empty?: string }) {
  if (!items.length && !empty) return null;
  return (
    <section className="mt-6">
      <h2 className="flex items-center gap-2 text-[15px] font-bold">{icon} {title}</h2>
      {items.length ? (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-white">{items.map((it) => <HRow key={it.id} item={it} open={open} note={note?.(it)} />)}</div>
      ) : (
        <p className="mt-2 flex items-center gap-2 text-sm text-ok"><Check className="size-4" /> {empty}</p>
      )}
    </section>
  );
}
function HRow({ item, open, note }: { item: Item; open: (id: string) => void; note?: string }) {
  return (
    <button type="button" onClick={() => open(item.id)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surf">
      <ItemAvatar item={item} size={32} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{item.title}</span><span className="block truncate text-[12px] text-muted">{item.username}</span></span>
      {note && <span className="text-[12px] font-semibold text-sec">{note}</span>}
    </button>
  );
}

// ---------- Shared links ----------
export function SharesPanel({ items }: { items: VaultItem[] }) {
  const shares = useVault((s) => s.shares);
  const load = useVault((s) => s.loadShares);
  const revoke = useVault((s) => s.revokeShare);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    load().catch((e) => toast(errMsg(e), "err")).finally(() => setLoading(false));
  }, [load]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const now = Date.now();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Shared links</h1>
      <p className="mt-1 text-sm text-sec">Links you created in the last 90 days. Revoking stops the link working immediately.</p>
      {loading ? <p className="mt-6 text-sm text-muted">Loading…</p> : !shares.length ? (
        <div className="mt-10 text-center"><Link2 className="mx-auto size-10 text-border" /><p className="mt-3 font-semibold">No shared links yet</p><p className="mt-1 text-sm text-sec">Open any item and choose Share to send it safely.</p></div>
      ) : (
        <ul className="mt-6 overflow-hidden rounded-2xl border border-line bg-white">
          {shares.map((s) => {
            const it = byId.get(s.itemId);
            const expired = Date.parse(s.expiresAt) < now;
            const used = s.maxViews != null && s.views >= s.maxViews;
            const state = s.revoked ? "Revoked" : expired ? "Expired" : used ? "Used up" : "Active";
            return (
              <li key={s.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
                {it ? <ItemAvatar item={it} size={36} /> : <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surf"><Ban className="size-4 text-muted" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{it?.title ?? "Deleted item"}</p>
                  <p className="flex flex-wrap items-center gap-x-3 text-[12px] text-muted">
                    <span className="inline-flex items-center gap-1"><Eye className="size-3.5" />{s.views}{s.maxViews ? ` / ${s.maxViews}` : ""} views</span>
                    <span>{state === "Active" ? `Expires ${new Date(s.expiresAt).toLocaleString()}` : `Created ${new Date(s.createdAt).toLocaleDateString()}`}</span>
                  </p>
                </div>
                <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-bold", state === "Active" ? "bg-ok/10 text-ok" : "bg-surf text-muted")}>{state}</span>
                {state === "Active" && <Button kind="ghost" size="sm" className="text-bad hover:text-bad" onClick={() => revoke(s.id).then(() => toast("Link revoked")).catch((e) => toast(errMsg(e), "err"))}>Revoke</Button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------- Settings ----------
export const LOCK_OPTIONS = [
  { value: "1", label: "1 min" },
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "60", label: "1 hour" },
];

export function SettingsPanel({ lockAfter, setLockAfter }: { lockAfter: string; setLockAfter: (v: string) => void }) {
  const account = useVault((s) => s.account)!;
  const device = useVault((s) => s.device)!;
  const rename = useVault((s) => s.rename);
  const lock = useVault((s) => s.lock);
  const forget = useVault((s) => s.forgetDevice);
  const everywhere = useVault((s) => s.signOutEverywhere);
  const [name, setName] = useState(account.name);
  const [modal, setModal] = useState<null | "password" | "kit" | "delete">(null);
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <Section title="Account">
        <div className="flex items-end gap-2 p-4">
          <Field label="Name" className="flex-1">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Button kind="secondary" className="h-11" disabled={!name.trim() || name.trim() === account.name} onClick={() => rename(name.trim()).then(() => toast("Name updated")).catch((e) => toast(errMsg(e), "err"))}>Save</Button>
        </div>
        <SRow label="Email" value={account.email} />
        <SRow label="Member since" value={new Date(account.createdAt).toLocaleDateString()} />
      </Section>
      <Section title="Security">
        <SRow label="Master password" value={`Changed ${new Date(account.passwordChangedAt).toLocaleDateString()}`} action={<Button kind="secondary" size="sm" onClick={() => setModal("password")}>Change</Button>} />
        <SRow label="Secret Key" value={<span className="pw">{maskSecretKey(device.secretKey)}</span>} action={<Button kind="secondary" size="sm" onClick={() => setModal("kit")}>Emergency Kit</Button>} />
        <div className="flex items-center gap-3 border-t border-line p-4">
          <div className="flex-1"><p className="text-[14px] font-semibold">Auto-lock</p><p className="text-[12px] text-muted">Lock the vault after inactivity</p></div>
          <Segmented value={lockAfter} onChange={setLockAfter} options={LOCK_OPTIONS} />
        </div>
      </Section>
      <Section title="Devices">
        <SRow label="Lock now" value="Requires your master password to open again" action={<Button kind="secondary" size="sm" onClick={lock}>Lock</Button>} />
        <SRow label="Sign out everywhere" value="Ends sessions on all your devices" action={<Button kind="secondary" size="sm" icon={<LogOut className="size-4" />} onClick={() => confirm("Sign out of Keyward on every device?") && everywhere().catch((e) => toast(errMsg(e), "err"))}>Sign out</Button>} />
        <SRow label="Remove from this browser" value="Forgets your email and Secret Key here" action={<Button kind="secondary" size="sm" onClick={() => confirm("Remove your account from this browser? You'll need your Secret Key to sign in again.") && forget()}>Remove</Button>} />
      </Section>
      <Section title="Danger zone">
        <SRow label="Delete account" value="Permanently deletes your vault and share links" action={<Button kind="danger" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setModal("delete")}>Delete</Button>} />
      </Section>
      <p className="mt-8 flex items-center gap-2 text-[12px] text-muted"><ShieldCheck className="size-4" /> XChaCha20-Poly1305 · PBKDF2-SHA256 (100k) + 128-bit Secret Key · HKDF</p>
      <ChangePassword open={modal === "password"} onClose={() => setModal(null)} />
      <Modal open={modal === "kit"} onClose={() => setModal(null)} title="Emergency Kit" sub="Print it or save it as a PDF and keep it somewhere safe." wide footer={<><Button kind="secondary" onClick={() => copySecret(device.secretKey, "Secret Key copied")}>Copy key</Button><Button onClick={() => window.print()}>Print / Save PDF</Button></>}>
        <Kit email={account.email} name={account.name} secretKey={device.secretKey} />
      </Modal>
      <DeleteAccount open={modal === "delete"} onClose={() => setModal(null)} />
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[12px] font-bold uppercase tracking-wider text-muted">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">{children}</div>
    </section>
  );
}
function SRow({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-line p-4 first:border-0">
      <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold">{label}</p><p className="truncate text-[13px] text-sec">{value}</p></div>
      {action}
    </div>
  );
}

function ChangePassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const change = useVault((s) => s.changePassword);
  const [cur, setCur] = useState("");
  const [n1, setN1] = useState("");
  const [n2, setN2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    setErr(null);
    if (n1.length < 10 || strength(n1).score < 2) return setErr("Choose a stronger master password (10+ characters).");
    if (n1 !== n2) return setErr("The new passwords don't match");
    setBusy(true);
    try {
      await change(cur, n1);
      toast("Master password changed. Other devices were signed out.");
      setCur(""); setN1(""); setN2("");
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title="Change master password" sub="Your vault is re-encrypted on this device. Other devices will need the new password." footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Change password</Button></>}>
      <div className="space-y-4">
        <Field label="Current master password">{(id) => <PasswordInput id={id} value={cur} onChange={(e) => setCur(e.target.value)} mono={false} autoComplete="current-password" />}</Field>
        <Field label="New master password">{(id) => <><PasswordInput id={id} value={n1} onChange={(e) => setN1(e.target.value)} autoComplete="new-password" /><StrengthMeter value={n1} /></>}</Field>
        <Field label="Confirm new password">{(id) => <PasswordInput id={id} value={n2} onChange={(e) => setN2(e.target.value)} autoComplete="new-password" />}</Field>
        {err && <p className="text-sm font-medium text-bad">{err}</p>}
      </div>
    </Modal>
  );
}

function DeleteAccount({ open, onClose }: { open: boolean; onClose: () => void }) {
  const del = useVault((s) => s.deleteAccount);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Delete your account?" sub={<span className="flex gap-2 text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />This permanently deletes every item and share link. It can't be undone.</span>} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="danger" loading={busy} disabled={!pw} onClick={async () => { setBusy(true); setErr(null); try { await del(pw); } catch (e) { setErr(errMsg(e)); setBusy(false); } }}>Delete forever</Button></>}>
      <Field label="Enter your master password to confirm" error={err}>{(id) => <PasswordInput id={id} value={pw} onChange={(e) => setPw(e.target.value)} mono={false} />}</Field>
    </Modal>
  );
}
