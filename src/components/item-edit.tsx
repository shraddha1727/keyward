"use client";

import { Wand2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { errMsg } from "@/lib/kw/api";
import { parseTotp } from "@/lib/kw/totp";
import { TYPE_LABEL, type Item } from "@/lib/kw/types";
import { useVault } from "@/lib/kw/vault";
import { GeneratorPanel } from "./generator";
import { Button, Field, IconBtn, Input, inputCls, Modal, PasswordInput, StrengthMeter, toast } from "./ui";

export function ItemEditor({ initial, isNew, onDone, onCancel }: { initial: Item; isNew: boolean; onDone: (it: Item) => void; onCancel: () => void }) {
  const save = useVault((s) => s.save);
  const [it, setIt] = useState<Item>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gen, setGen] = useState(false);
  const set = (p: Partial<Item>) => setIt((x) => ({ ...x, ...p }));
  const setCard = (p: Partial<NonNullable<Item["card"]>>) => setIt((x) => ({ ...x, card: { ...x.card, ...p } }));
  const totpBad = !!it.totp?.trim() && !parseTotp(it.totp);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!it.title.trim()) return setErr("Give this item a name");
    if (totpBad) return setErr("The 2FA secret isn't valid. Paste the setup key or otpauth:// link.");
    setBusy(true);
    try {
      const clean: Item = { ...it, title: it.title.trim(), totp: it.totp?.trim() || undefined, url: it.url?.trim() || undefined, username: it.username?.trim() || undefined };
      const saved = await save(clean);
      toast(isNew ? `${clean.title} saved` : "Changes saved");
      onDone(saved);
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  };

  const showLogin = it.type === "login" || it.type === "password";
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-2xl animate-fade-in px-4 py-4 sm:px-8 sm:py-8" noValidate>
      <div className="mb-6 flex items-center gap-2">
        <IconBtn label="Cancel" onClick={onCancel}><X className="size-5" /></IconBtn>
        <h1 className="flex-1 text-lg font-bold">{isNew ? `New ${TYPE_LABEL[it.type].toLowerCase()}` : `Edit ${TYPE_LABEL[it.type].toLowerCase()}`}</h1>
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={busy}>Save</Button>
      </div>
      <div className="space-y-4">
        <Field label="Name">{(id) => <Input id={id} value={it.title} onChange={(e) => set({ title: e.target.value })} placeholder={it.type === "card" ? "HDFC Regalia" : it.type === "note" ? "Wi-Fi details" : "AWS Console"} autoFocus />}</Field>
        {showLogin && (
          <>
            {it.type === "login" && <Field label="Username or email">{(id) => <Input id={id} value={it.username ?? ""} onChange={(e) => set({ username: e.target.value })} autoComplete="off" spellCheck={false} />}</Field>}
            <Field label="Password">
              {(id) => (
                <>
                  <div className="flex gap-2">
                    <div className="flex-1"><PasswordInput id={id} value={it.password ?? ""} onChange={(e) => set({ password: e.target.value })} /></div>
                    <Button kind="secondary" className="h-11" icon={<Wand2 className="size-4" />} onClick={() => setGen(true)}>Generate</Button>
                  </div>
                  <StrengthMeter value={it.password} />
                </>
              )}
            </Field>
            {it.type === "login" && (
              <>
                <Field label="Website">{(id) => <Input id={id} value={it.url ?? ""} onChange={(e) => set({ url: e.target.value })} placeholder="aws.amazon.com" inputMode="url" spellCheck={false} />}</Field>
                <Field label="2FA secret (optional)" error={totpBad ? "Not a valid setup key or otpauth:// link" : null} hint="Paste the setup key shown when you enable 2FA on the site. Keyward will show the 6-digit code.">
                  {(id) => <Input id={id} value={it.totp ?? ""} onChange={(e) => set({ totp: e.target.value })} placeholder="JBSW Y3DP EHPK 3PXP" className="pw" spellCheck={false} autoComplete="off" />}
                </Field>
              </>
            )}
          </>
        )}
        {it.type === "card" && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Cardholder name" className="col-span-2">{(id) => <Input id={id} value={it.card?.holder ?? ""} onChange={(e) => setCard({ holder: e.target.value })} autoComplete="off" />}</Field>
            <Field label="Card number" className="col-span-2">{(id) => <Input id={id} value={it.card?.number ?? ""} onChange={(e) => setCard({ number: e.target.value.replace(/[^\d ]/g, "").slice(0, 23) })} inputMode="numeric" className="pw" autoComplete="off" />}</Field>
            <Field label="Expiry (MM/YY)">{(id) => <Input id={id} value={it.card?.expiry ?? ""} onChange={(e) => setCard({ expiry: e.target.value.slice(0, 7) })} placeholder="08/29" className="pw" autoComplete="off" />}</Field>
            <Field label="Security code">{(id) => <PasswordInput id={id} value={it.card?.cvv ?? ""} onChange={(e) => setCard({ cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" />}</Field>
            <Field label="PIN (optional)">{(id) => <PasswordInput id={id} value={it.card?.pin ?? ""} onChange={(e) => setCard({ pin: e.target.value.replace(/\D/g, "").slice(0, 8) })} inputMode="numeric" />}</Field>
          </div>
        )}
        <Field label="Notes">{(id) => <textarea id={id} value={it.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={it.type === "note" ? 10 : 4} className={inputCls + " h-auto py-3 leading-relaxed"} />}</Field>
        {err && <p className="text-sm font-medium text-bad" role="alert">{err}</p>}
      </div>
      <Modal open={gen} onClose={() => setGen(false)} title="Generate a password">
        <GeneratorPanel compact onUse={(v) => { set({ password: v }); setGen(false); }} />
      </Modal>
    </form>
  );
}
