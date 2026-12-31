"use client";

import { ChevronLeft, CreditCard, ExternalLink, Eye, EyeOff, History, KeyRound, Pencil, Share2, Star, StickyNote, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { domainOf, safeHref } from "@/lib/kw/health";
import { groupCode, parseTotp, totpCode } from "@/lib/kw/totp";
import { TYPE_LABEL, type Item } from "@/lib/kw/types";
import { Button, CopyBtn, cx, IconBtn, LetterAvatar, PwText, StrengthMeter, useNow } from "./ui";

export function TypeIcon({ type, className }: { type: Item["type"]; className?: string }) {
  const C = type === "note" ? StickyNote : type === "card" ? CreditCard : KeyRound;
  return <C className={className} />;
}

export function ItemAvatar({ item, size = 40 }: { item: Item; size?: number }) {
  const d = domainOf(item.url);
  return <LetterAvatar text={item.title || d || "?"} seed={d || item.title} size={size} icon={item.type === "note" || item.type === "card" ? <TypeIcon type={item.type} className="size-[45%]" /> : undefined} />;
}

function Row({ label, children, actions, mono }: { label: string; children: ReactNode; actions?: ReactNode; mono?: boolean }) {
  return (
    <div className="group flex items-center gap-2 border-b border-line px-4 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-muted">{label}</p>
        <div className={cx("mt-0.5 text-[15px] text-ink", mono && "pw")}>{children}</div>
      </div>
      <div className="flex shrink-0 items-center">{actions}</div>
    </div>
  );
}

export function TotpRow({ secret }: { secret: string }) {
  const now = useNow(500);
  const t = parseTotp(secret);
  if (!t) return <Row label="One-time password"><span className="text-sm text-bad">Invalid 2FA secret</span></Row>;
  const { code, remaining } = totpCode(t, now);
  const frac = remaining / t.period;
  return (
    <Row label="One-time password" actions={<CopyBtn value={code} label="Code" secret={false} />}>
      <span className="flex items-center gap-3">
        <span className="pw text-[22px] font-semibold tracking-wider text-b700" data-testid="totp">{groupCode(code)}</span>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-label={`${remaining} seconds left`}>
          <circle cx="11" cy="11" r="9" fill="none" stroke="var(--color-line)" strokeWidth="3" />
          <circle cx="11" cy="11" r="9" fill="none" stroke={remaining <= 5 ? "var(--color-bad)" : "var(--color-b600)"} strokeWidth="3" strokeDasharray={`${frac * 56.5} 56.5`} transform="rotate(-90 11 11)" strokeLinecap="round" />
        </svg>
        <span className={cx("text-[13px] font-medium tabular-nums", remaining <= 5 ? "text-bad" : "text-muted")}>{remaining}s</span>
      </span>
    </Row>
  );
}

function Secret({ label, value, strengthBar }: { label: string; value: string; strengthBar?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <Row
      label={label}
      actions={
        <>
          <IconBtn label={show ? `Hide ${label.toLowerCase()}` : `Reveal ${label.toLowerCase()}`} onClick={() => setShow((s) => !s)}>{show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}</IconBtn>
          <CopyBtn value={value} label={label} />
        </>
      }
    >
      {show ? <PwText value={value} className="text-[15px]" /> : <span className="tracking-[0.2em] text-sec">••••••••••••</span>}
      {strengthBar && <div className="mt-1.5 max-w-[240px]"><StrengthMeter value={value} compact /></div>}
    </Row>
  );
}

export function ItemFields({ item }: { item: Omit<Item, "id" | "createdAt"> }) {
  const href = safeHref(item.url);
  const card = item.card ?? {};
  const rows: ReactNode[] = [];
  if (item.username) rows.push(<Row key="u" label="Username" actions={<CopyBtn value={item.username} label="Username" secret={false} />}><span className="break-all">{item.username}</span></Row>);
  if (item.password) rows.push(<Secret key="p" label="Password" value={item.password} strengthBar />);
  if (item.totp) rows.push(<TotpRow key="t" secret={item.totp} />);
  if (item.type === "card") {
    if (card.holder) rows.push(<Row key="ch" label="Cardholder" actions={<CopyBtn value={card.holder} label="Name" secret={false} />}>{card.holder}</Row>);
    if (card.number) rows.push(<Secret key="cn" label="Card number" value={card.number} />);
    if (card.expiry) rows.push(<Row key="ce" label="Expiry" mono actions={<CopyBtn value={card.expiry} label="Expiry" secret={false} />}>{card.expiry}</Row>);
    if (card.cvv) rows.push(<Secret key="cv" label="Security code" value={card.cvv} />);
    if (card.pin) rows.push(<Secret key="cp" label="PIN" value={card.pin} />);
  }
  if (item.url) rows.push(
    <Row key="w" label="Website" actions={href ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open website" className="inline-flex size-9 items-center justify-center rounded-lg text-sec hover:bg-surf hover:text-ink"><ExternalLink className="size-[18px]" /></a> : null}>
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-b600 hover:underline">{domainOf(item.url)}</a> : <span className="break-all">{item.url}</span>}
    </Row>,
  );
  return (
    <>
      {rows.length > 0 && <div className="overflow-hidden rounded-2xl border border-line bg-white">{rows}</div>}
      {item.notes && (
        <div className="mt-4 rounded-2xl border border-line bg-white px-4 py-3">
          <p className="text-[12px] font-semibold text-muted">Notes</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{item.notes}</p>
        </div>
      )}
    </>
  );
}

export function ItemView({ item, onBack, onEdit, onShare, onDelete, onFavorite }: { item: Item; onBack: () => void; onEdit: () => void; onShare: () => void; onDelete: () => void; onFavorite: () => void }) {
  const [history, setHistory] = useState(false);
  return (
    <div className="mx-auto w-full max-w-2xl animate-fade-in px-4 py-4 sm:px-8 sm:py-8">
      <div className="mb-4 flex items-center gap-1">
        <IconBtn label="Back to list" onClick={onBack} className="lg:hidden"><ChevronLeft className="size-5" /></IconBtn>
        <div className="flex-1" />
        <IconBtn label={item.favorite ? "Remove from favourites" : "Add to favourites"} onClick={onFavorite}><Star className={cx("size-[18px]", item.favorite && "fill-warn text-warn")} /></IconBtn>
        <Button kind="secondary" size="sm" icon={<Share2 className="size-4" />} onClick={onShare}>Share</Button>
        <Button kind="secondary" size="sm" icon={<Pencil className="size-4" />} onClick={onEdit}>Edit</Button>
      </div>
      <div className="mb-6 flex items-center gap-4">
        <ItemAvatar item={item} size={56} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">{item.title || "Untitled"}</h1>
          <p className="text-sm text-muted">{TYPE_LABEL[item.type]}{item.url ? ` · ${domainOf(item.url)}` : ""}</p>
        </div>
      </div>
      <ItemFields item={item} />
      {!!item.passwordHistory?.length && (
        <div className="mt-4">
          <button type="button" onClick={() => setHistory((h) => !h)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sec hover:text-ink"><History className="size-4" /> Password history ({item.passwordHistory.length})</button>
          {history && (
            <ul className="mt-2 overflow-hidden rounded-2xl border border-line">
              {item.passwordHistory.map((h, i) => (
                <li key={i} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                  <PwText value={h.value} className="flex-1 text-sm" />
                  <span className="text-[12px] text-muted">{new Date(h.changedAt).toLocaleDateString()}</span>
                  <CopyBtn value={h.value} label="Old password" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-8 flex items-center justify-between border-t border-line pt-4 text-[12px] text-muted">
        <span>Modified {new Date(item.updatedAt).toLocaleString()}</span>
        <Button kind="ghost" size="sm" className="text-bad hover:bg-bad/10 hover:text-bad" icon={<Trash2 className="size-4" />} onClick={onDelete}>Delete</Button>
      </div>
    </div>
  );
}
