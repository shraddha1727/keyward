"use client";

import { CreditCard, KeyRound, LayoutGrid, Link2, Lock, Menu, Plus, RefreshCw, Search, Settings, ShieldCheck, Star, StickyNote, Wand2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { errMsg } from "@/lib/kw/api";
import { domainOf } from "@/lib/kw/health";
import { TYPE_LABEL, type Item, type ItemType, type VaultItem } from "@/lib/kw/types";
import { blankItem, useVault } from "@/lib/kw/vault";
import { GeneratorPanel } from "./generator";
import { ItemEditor } from "./item-edit";
import { ItemAvatar, ItemView, TypeIcon } from "./item-view";
import { HealthPanel, SettingsPanel, ShareDialog, SharesPanel } from "./panels";
import { Button, cx, IconBtn, LetterAvatar, Logo, Modal, toast } from "./ui";

type View = "all" | "favorites" | ItemType | "generator" | "health" | "shares" | "settings";
const LISTS: View[] = ["all", "favorites", "login", "password", "note", "card"];

const NAV: { v: View; label: string; icon: ReactNode }[] = [
  { v: "all", label: "All items", icon: <LayoutGrid className="size-[18px]" /> },
  { v: "favorites", label: "Favourites", icon: <Star className="size-[18px]" /> },
  { v: "login", label: "Logins", icon: <KeyRound className="size-[18px]" /> },
  { v: "note", label: "Secure notes", icon: <StickyNote className="size-[18px]" /> },
  { v: "card", label: "Cards", icon: <CreditCard className="size-[18px]" /> },
];
const TOOLS: { v: View; label: string; icon: ReactNode }[] = [
  { v: "generator", label: "Generator", icon: <Wand2 className="size-[18px]" /> },
  { v: "health", label: "Password health", icon: <ShieldCheck className="size-[18px]" /> },
  { v: "shares", label: "Shared links", icon: <Link2 className="size-[18px]" /> },
  { v: "settings", label: "Settings", icon: <Settings className="size-[18px]" /> },
];

export function Vault({ lockAfter, setLockAfter }: { lockAfter: string; setLockAfter: (v: string) => void }) {
  const items = useVault((s) => s.items);
  const account = useVault((s) => s.account)!;
  const save = useVault((s) => s.save);
  const remove = useVault((s) => s.remove);
  const sync = useVault((s) => s.sync);
  const syncing = useVault((s) => s.syncing);
  const lock = useVault((s) => s.lock);
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [sharing, setSharing] = useState<Item | null>(null);
  const [adding, setAdding] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Item | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const isList = LISTS.includes(view);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => (view === "all" || !isList ? true : view === "favorites" ? i.favorite : view === "login" ? i.type === "login" || i.type === "password" : i.type === view))
      .filter((i) => !needle || [i.title, i.username, i.url, i.notes?.slice(0, 200)].some((f) => f?.toLowerCase().includes(needle)))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  }, [items, view, q, isList]);
  const selected = items.find((i) => i.id === sel) ?? null;

  // keyboard: "/" focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target as HTMLElement).closest("input,textarea")) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // refresh when the tab regains focus
  useEffect(() => {
    const onFocus = () => !edit && sync().catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [sync, edit]);

  const go = (v: View) => {
    setView(v);
    setDrawer(false);
    setEdit(null);
    if (!LISTS.includes(v)) setSel(null);
  };
  const openItem = (id: string) => {
    setView("all");
    setSel(id);
    setEdit(null);
  };
  const newItem = (type: ItemType) => {
    setAdding(false);
    setSel(null);
    setEdit({ item: blankItem(type), isNew: true });
    if (!isList) setView("all");
  };

  const detail: ReactNode = edit ? (
    <ItemEditor key={edit.item.id} initial={edit.item} isNew={edit.isNew} onCancel={() => setEdit(null)} onDone={(it) => { setEdit(null); setSel(it.id); }} />
  ) : selected ? (
    <ItemView
      key={selected.id}
      item={selected}
      onBack={() => setSel(null)}
      onEdit={() => setEdit({ item: selected, isNew: false })}
      onShare={() => setSharing(selected)}
      onDelete={() => setConfirmDel(selected)}
      onFavorite={() => save({ ...selected, favorite: !selected.favorite }).catch((e) => toast(errMsg(e), "err"))}
    />
  ) : null;

  const sidebar = (
    <nav className="flex h-full flex-col bg-navy px-3 pb-4 pt-4 text-white/80">
      <div className="flex items-center justify-between px-2 pb-5"><Logo dark /><IconBtn label="Close menu" className="text-white/70 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setDrawer(false)}><X className="size-5" /></IconBtn></div>
      <Button className="mb-5 w-full" icon={<Plus className="size-4" />} onClick={() => { setDrawer(false); setAdding(true); }}>New item</Button>
      <NavGroup items={NAV} view={view} go={go} counts={counts(items)} />
      <p className="mb-1.5 mt-6 px-3 text-[11px] font-bold uppercase tracking-wider text-white/35">Tools</p>
      <NavGroup items={TOOLS} view={view} go={go} />
      <div className="mt-auto flex items-center gap-2.5 rounded-xl bg-white/5 p-2.5">
        <LetterAvatar text={account.name} size={32} />
        <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold text-white">{account.name}</p><p className="truncate text-[12px] text-white/50">{account.email}</p></div>
        <IconBtn label="Lock vault" className="text-white/70 hover:bg-white/10 hover:text-white" onClick={lock}><Lock className="size-[18px]" /></IconBtn>
      </div>
    </nav>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-surf">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy/50" onClick={() => setDrawer(false)} />
          <aside className="relative h-full w-72 animate-pop">{sidebar}</aside>
        </div>
      )}

      {isList ? (
        <>
          <section className={cx("flex w-full flex-col border-r border-line bg-white lg:w-[360px] lg:shrink-0", (sel || edit) && "hidden lg:flex")}>
            <div className="flex items-center gap-2 px-3 pb-2 pt-3">
              <IconBtn label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)}><Menu className="size-5" /></IconBtn>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search vault" aria-label="Search vault" className="h-10 w-full rounded-xl bg-surf pl-9 pr-3 text-[14px] outline-none ring-b200 placeholder:text-muted focus:bg-white focus:ring-2" />
              </div>
              <IconBtn label="Sync" onClick={() => sync().then(() => toast("Vault up to date")).catch((e) => toast(errMsg(e), "err"))}><RefreshCw className={cx("size-[18px]", syncing && "animate-spin")} /></IconBtn>
            </div>
            <div className="flex items-center justify-between px-4 pb-2 pt-1">
              <h2 className="text-[13px] font-bold text-sec">{NAV.find((n) => n.v === view)?.label ?? "All items"} <span className="font-medium text-muted">· {filtered.length}</span></h2>
              <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-b600 lg:hidden"><Plus className="size-4" /> New</button>
            </div>
            <ul className="scroll-thin flex-1 overflow-y-auto px-2 pb-24" aria-label="Items">
              {filtered.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => { setSel(i.id); setEdit(null); }} className={cx("flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition", sel === i.id ? "bg-b50" : "hover:bg-surf")}>
                    <ItemAvatar item={i} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-[14.5px] font-semibold">{i.title || "Untitled"}{i.favorite && <Star className="size-3.5 shrink-0 fill-warn text-warn" />}</span>
                      <span className="block truncate text-[13px] text-muted">{subtitle(i)}</span>
                    </span>
                  </button>
                </li>
              ))}
              {!filtered.length && <Empty q={q} view={view} onAdd={() => setAdding(true)} total={items.length} />}
            </ul>
          </section>
          <main className={cx("scroll-thin flex-1 overflow-y-auto", !(sel || edit) && "hidden lg:block")}>
            {detail ?? (
              <div className="hidden h-full flex-col items-center justify-center text-center lg:flex">
                <ShieldCheck className="size-12 text-border" />
                <p className="mt-3 font-semibold text-sec">Select an item</p>
                <p className="mt-1 text-sm text-muted">or press <kbd className="rounded border border-border bg-white px-1.5 text-[12px]">/</kbd> to search</p>
              </div>
            )}
          </main>
        </>
      ) : (
        <main className="scroll-thin flex-1 overflow-y-auto bg-surf">
          <div className="flex items-center gap-2 px-3 pt-3 lg:hidden"><IconBtn label="Open menu" onClick={() => setDrawer(true)}><Menu className="size-5" /></IconBtn></div>
          {view === "generator" && (
            <div className="mx-auto w-full max-w-lg px-4 py-6">
              <h1 className="mb-1 text-2xl font-bold tracking-tight">Password generator</h1>
              <p className="mb-5 text-sm text-sec">Generated on your device with a cryptographically secure random source.</p>
              <GeneratorPanel />
            </div>
          )}
          {view === "health" && <HealthPanel items={items} open={openItem} />}
          {view === "shares" && <SharesPanel items={items} />}
          {view === "settings" && <SettingsPanel lockAfter={lockAfter} setLockAfter={setLockAfter} />}
        </main>
      )}

      {/* mobile FAB */}
      {isList && !sel && !edit && (
        <button type="button" aria-label="New item" onClick={() => setAdding(true)} className="fixed bottom-[max(20px,env(safe-area-inset-bottom))] right-5 z-30 inline-flex size-14 items-center justify-center rounded-2xl bg-b600 text-white shadow-[0_10px_30px_-8px_rgba(58,85,240,0.8)] active:scale-95 lg:hidden"><Plus className="size-6" /></button>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="What do you want to save?">
        <div className="grid grid-cols-2 gap-2.5">
          {(["login", "password", "note", "card"] as ItemType[]).map((t) => (
            <button key={t} type="button" onClick={() => newItem(t)} className="flex flex-col items-start gap-3 rounded-2xl border border-line p-4 text-left transition hover:border-b200 hover:bg-b50">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-b50 text-b600"><TypeIcon type={t} className="size-5" /></span>
              <span><span className="block text-[15px] font-semibold">{TYPE_LABEL[t]}</span><span className="block text-[12px] text-muted">{t === "login" ? "Website or app sign-in" : t === "password" ? "Just a password" : t === "note" ? "Private text" : "Credit or debit card"}</span></span>
            </button>
          ))}
        </div>
      </Modal>
      <ShareDialog item={sharing} onClose={() => setSharing(null)} />
      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title={`Delete “${confirmDel?.title}”?`} sub="It will be removed from all your devices, and any share links for it will stop working." footer={<><Button kind="ghost" onClick={() => setConfirmDel(null)}>Cancel</Button><Button kind="danger" onClick={async () => { const it = confirmDel!; setConfirmDel(null); try { await remove(it.id); setSel(null); toast(`${it.title} deleted`); } catch (e) { toast(errMsg(e), "err"); } }}>Delete</Button></>}>
        <span />
      </Modal>
    </div>
  );
}

function counts(items: VaultItem[]): Partial<Record<View, number>> {
  return {
    all: items.length,
    favorites: items.filter((i) => i.favorite).length,
    login: items.filter((i) => i.type === "login" || i.type === "password").length,
    note: items.filter((i) => i.type === "note").length,
    card: items.filter((i) => i.type === "card").length,
  };
}

function subtitle(i: Item) {
  if (i.type === "card") return i.card?.number ? `•••• ${i.card.number.replace(/\D/g, "").slice(-4)}` : "Card";
  if (i.type === "note") return (i.notes ?? "").split("\n")[0].slice(0, 60) || "Secure note";
  return i.username || domainOf(i.url) || TYPE_LABEL[i.type];
}

function NavGroup({ items, view, go, counts: c }: { items: { v: View; label: string; icon: ReactNode }[]; view: View; go: (v: View) => void; counts?: Partial<Record<View, number>> }) {
  return (
    <ul className="space-y-0.5">
      {items.map((n) => (
        <li key={n.v}>
          <button type="button" onClick={() => go(n.v)} aria-current={view === n.v ? "page" : undefined} className={cx("flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition", view === n.v ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white")}>
            {n.icon}
            <span className="flex-1 text-left">{n.label}</span>
            {c?.[n.v] ? <span className="text-[12px] tabular-nums text-white/40">{c[n.v]}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Empty({ q, view, onAdd, total }: { q: string; view: View; onAdd: () => void; total: number }) {
  if (q) return <li className="px-4 py-10 text-center text-sm text-sec">No items match “{q}”.</li>;
  if (total === 0)
    return (
      <li className="px-4 py-12 text-center">
        <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-b50 text-b600"><KeyRound className="size-6" /></span>
        <p className="mt-4 font-semibold">Your vault is empty</p>
        <p className="mt-1 text-sm text-sec">Save your first login. It's encrypted before it leaves this device.</p>
        <Button className="mt-5" icon={<Plus className="size-4" />} onClick={onAdd}>Add an item</Button>
      </li>
    );
  return <li className="px-4 py-10 text-center text-sm text-sec">Nothing in {view === "favorites" ? "favourites" : "this category"} yet.</li>;
}
