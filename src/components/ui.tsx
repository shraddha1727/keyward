"use client";

import { Check, Copy, Eye, EyeOff, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { create } from "zustand";
import { strength } from "@/lib/kw/generator";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- Button ----------
type BtnKind = "primary" | "secondary" | "ghost" | "danger" | "dark";
export function Button({ kind = "primary", size = "md", loading, icon, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind; size?: "sm" | "md" | "lg"; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : size === "lg" ? "h-12 px-5 text-[15px]" : "h-10 px-4 text-sm",
        kind === "primary" && "bg-b600 text-white shadow-sm hover:bg-b700",
        kind === "secondary" && "border border-border bg-white text-ink hover:bg-surf",
        kind === "ghost" && "text-sec hover:bg-surf hover:text-ink",
        kind === "danger" && "bg-bad text-white hover:brightness-95",
        kind === "dark" && "bg-navy text-white hover:bg-navy2",
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function IconBtn({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx("inline-flex size-9 items-center justify-center rounded-lg text-sec transition hover:bg-surf hover:text-ink active:scale-95", className)} {...rest}>
      {children}
    </button>
  );
}

// ---------- Inputs ----------
export function Field({ label, hint, error, className, children }: { label: string; hint?: ReactNode; error?: string | null; className?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-sec">{label}</label>
      {children(id)}
      {error ? <p className="mt-1.5 text-[13px] font-medium text-bad" role="alert">{error}</p> : hint ? <p className="mt-1.5 text-[12.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

export const inputCls = "h-11 w-full rounded-xl border border-border bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-b500 focus:ring-4 focus:ring-b100";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function PasswordInput({ mono = true, ...props }: InputHTMLAttributes<HTMLInputElement> & { mono?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} autoComplete={props.autoComplete ?? "off"} spellCheck={false} className={cx(inputCls, "pr-11", mono && show && "pw", props.className)} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide" : "Show"} className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surf hover:text-ink">
        {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx("relative h-6 w-10 shrink-0 rounded-full transition", on ? "bg-b600" : "bg-border")}>
      <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx("inline-flex rounded-xl bg-surf p-1", className)} role="radiogroup">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cx("h-8 flex-1 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition", value === o.value ? "bg-white text-ink shadow-sm" : "text-sec hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Password rendering ----------
/** Monospace password with digits and symbols tinted (easier to read aloud / retype). */
export function PwText({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cx("pw break-all", className)}>
      {[...value].map((c, i) => (
        <span key={i} className={/\d/.test(c) ? "d" : /[^a-zA-Z0-9]/.test(c) ? "s" : undefined}>{c}</span>
      ))}
    </span>
  );
}

export function StrengthMeter({ value, compact }: { value: string | undefined; compact?: boolean }) {
  const s = strength(value);
  if (!value) return null;
  const color = ["bg-bad", "bg-bad", "bg-warn", "bg-ok", "bg-ok"][s.score];
  const text = ["text-bad", "text-bad", "text-warn", "text-ok", "text-ok"][s.score];
  return (
    <div className={cx("flex items-center gap-2", compact ? "" : "mt-2")}>
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < Math.max(1, s.score) ? color : "bg-line")} />
        ))}
      </div>
      <span className={cx("text-[12px] font-semibold", text)}>{s.label}</span>
    </div>
  );
}

// ---------- Avatar ----------
const HUES = ["#3a55f0", "#0e9f6e", "#d97706", "#db2777", "#7c3aed", "#0891b2", "#dc2626", "#4f46e5", "#059669", "#ea580c"];
export function hueFor(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}
export function LetterAvatar({ text, seed, size = 40, icon }: { text: string; seed?: string; size?: number; icon?: ReactNode }) {
  const letter = (text.trim()[0] ?? "?").toUpperCase();
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold text-white" style={{ width: size, height: size, background: hueFor(seed || text || "?"), fontSize: size * 0.42 }} aria-hidden>
      {icon ?? letter}
    </span>
  );
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, sub, children, wide, footer }: { open: boolean; onClose: () => void; title: string; sub?: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.activeElement as HTMLElement | null;
    setTimeout(() => ref.current?.querySelector<HTMLElement>("input,textarea,button:not([data-close])")?.focus(), 30);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-navy/50 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} className={cx("relative max-h-[92dvh] w-full animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl sm:animate-pop sm:rounded-3xl sm:p-6 scroll-thin", wide ? "sm:max-w-xl" : "sm:max-w-md")}>
        <div className="mb-4 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            {sub ? <p className="mt-1 text-sm text-sec">{sub}</p> : null}
          </div>
          <IconBtn label="Close" data-close onClick={onClose} className="-mr-2 -mt-1"><X className="size-5" /></IconBtn>
        </div>
        {children}
        {footer ? <div className="mt-5 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

// ---------- Toast ----------
type ToastT = { id: number; text: string; kind: "ok" | "err" };
const useToasts = create<{ list: ToastT[] }>(() => ({ list: [] }));
let tid = 0;
export function toast(text: string, kind: ToastT["kind"] = "ok") {
  const id = ++tid;
  useToasts.setState((s) => ({ list: [...s.list.slice(-2), { id, text, kind }] }));
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), 3200);
}
export function Toaster() {
  const list = useToasts((s) => s.list);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={cx("pointer-events-auto flex max-w-md animate-pop items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg", t.kind === "err" ? "bg-bad" : "bg-navy")}>
          {t.kind === "ok" ? <Check className="size-4 shrink-0 text-b200" /> : null}
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ---------- Clipboard (auto-clears after 90 s if unchanged) ----------
let clearTimer: ReturnType<typeof setTimeout> | null = null;
export async function copySecret(value: string, label = "Copied", secret = true) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = value;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast(secret ? `${label} · clears in 90s` : label);
  if (!secret) return;
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = setTimeout(async () => {
    try {
      if ((await navigator.clipboard.readText()) === value) await navigator.clipboard.writeText("");
    } catch {
      /* no read permission — leave it */
    }
  }, 90_000);
}

export function CopyBtn({ value, label, secret = true }: { value: string; label: string; secret?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <IconBtn
      label={`Copy ${label.toLowerCase()}`}
      onClick={() => {
        copySecret(value, `${label} copied`, secret);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? <Check className="size-[18px] text-ok" /> : <Copy className="size-[18px]" />}
    </IconBtn>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx("animate-spin text-b600", className ?? "size-6")} />;
}

export function Logo({ dark, size = 28 }: { dark?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="16" fill="#3a55f0" />
        <path d="M32 13l15 6v11c0 10-6.5 18-15 21-8.5-3-15-11-15-21V19z" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="32" cy="29" r="5" fill="#fff" />
        <path d="M32 33v9" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span className={cx("text-[17px] font-bold tracking-tight", dark ? "text-white" : "text-ink")}>Keyward</span>
    </span>
  );
}

/** Ticks every second while mounted (TOTP / countdowns). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
