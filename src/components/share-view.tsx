"use client";

import { Clock, Eye, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errMsg } from "@/lib/kw/api";
import { openShare } from "@/lib/kw/vault";
import type { SharedItem } from "@/lib/kw/types";
import { TYPE_LABEL } from "@/lib/kw/types";
import { domainOf } from "@/lib/kw/health";
import { ItemFields, ItemAvatar } from "./item-view";
import { Button, Logo, Spinner, Toaster } from "./ui";

type S = { state: "idle" } | { state: "loading" } | { state: "ok"; item: SharedItem; expiresAt: string; viewsLeft: number | null } | { state: "err"; msg: string };

export function ShareView() {
  const [s, setS] = useState<S>({ state: "idle" });
  const [frag, setFrag] = useState<string | null>(null);
  const captured = useRef(false);
  useEffect(() => {
    if (captured.current) return; // capture the key exactly once (effects can re-run)
    captured.current = true;
    const f = location.hash.slice(1);
    setFrag(f);
    // keep the key out of history/referrers once captured
    history.replaceState(null, "", location.pathname);
    if (!f) setS({ state: "err", msg: "This link is incomplete. Ask the sender to copy the whole link again." });
  }, []);
  const reveal = async () => {
    if (!frag) return;
    setS({ state: "loading" });
    try {
      const r = await openShare(frag);
      setS({ state: "ok", ...r });
    } catch (e) {
      setS({ state: "err", msg: errMsg(e) });
    }
  };
  return (
    <div className="flex min-h-dvh flex-col bg-surf">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8"><Logo /><a href="/" className="text-sm font-semibold text-b600 hover:underline">Get Keyward</a></header>
      <main className="flex flex-1 justify-center px-4 pb-12 pt-4">
        <div className="w-full max-w-lg">
          {s.state === "idle" && (
            <div className="animate-pop rounded-3xl border border-line bg-white p-7 text-center shadow-sm">
              <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-b50 text-b600"><Lock className="size-6" /></span>
              <h1 className="mt-4 text-xl font-bold">Someone shared an item with you</h1>
              <p className="mt-2 text-sm text-sec">It's end-to-end encrypted and decrypted only in your browser. Opening it may use up a limited view.</p>
              <Button size="lg" className="mt-6 w-full" onClick={reveal} disabled={!frag} loading={frag === null}>View item</Button>
            </div>
          )}
          {s.state === "loading" && <div className="flex justify-center py-20"><Spinner /></div>}
          {s.state === "err" && (
            <div className="animate-pop rounded-3xl border border-line bg-white p-7 text-center">
              <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-bad/10 text-bad"><TriangleAlert className="size-6" /></span>
              <h1 className="mt-4 text-xl font-bold">Can't open this item</h1>
              <p className="mt-2 text-sm text-sec" role="alert">{s.msg}</p>
            </div>
          )}
          {s.state === "ok" && (
            <div className="animate-pop">
              <p className="mb-3 text-sm text-sec"><b className="text-ink">{s.item.sharedBy || "Someone"}</b> shared this with you.</p>
              <div className="rounded-3xl border border-line bg-white p-5 shadow-sm">
                <div className="mb-5 flex items-center gap-4">
                  <ItemAvatar item={{ ...s.item, id: "", createdAt: "" }} size={52} />
                  <div className="min-w-0"><h1 className="truncate text-xl font-bold">{s.item.title}</h1><p className="text-sm text-muted">{TYPE_LABEL[s.item.type]}{s.item.url ? ` · ${domainOf(s.item.url)}` : ""}</p></div>
                </div>
                <ItemFields item={s.item} />
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-sec">
                <span className="inline-flex items-center gap-1.5"><Clock className="size-4" /> Available until {new Date(s.expiresAt).toLocaleString()}</span>
                {s.viewsLeft != null && <span className="inline-flex items-center gap-1.5"><Eye className="size-4" /> {s.viewsLeft === 0 ? "This was the last view" : `${s.viewsLeft} view${s.viewsLeft === 1 ? "" : "s"} left`}</span>}
              </div>
              <p className="mt-6 flex items-start gap-2 rounded-2xl bg-b50 p-4 text-[13px] text-b700"><ShieldCheck className="mt-0.5 size-4 shrink-0" />Save it to your own password manager. This copy won't update if the sender changes it.</p>
            </div>
          )}
        </div>
      </main>
      <Toaster />
    </div>
  );
}
