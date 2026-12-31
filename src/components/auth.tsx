"use client";

import { ArrowLeft, Check, Download, KeyRound, Lock, Printer, ShieldCheck, TriangleAlert } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { errMsg } from "@/lib/kw/api";
import * as K from "@/lib/kw/crypto";
import { strength } from "@/lib/kw/generator";
import { useVault } from "@/lib/kw/vault";
import { Button, copySecret, cx, Field, Input, LetterAvatar, Logo, PasswordInput, StrengthMeter } from "./ui";

function Shell({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surf">
      <header className="no-print flex h-16 items-center px-5 sm:px-8"><Logo /></header>
      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-2 sm:items-center sm:pt-0">
        <div className={cx("w-full animate-pop rounded-3xl border border-line bg-white p-6 shadow-[0_10px_40px_-20px_rgba(15,21,38,0.25)] sm:p-8", wide ? "max-w-xl" : "max-w-md")}>{children}</div>
      </main>
    </div>
  );
}

export function Welcome({ go }: { go: (v: "signin" | "signup") => void }) {
  return (
    <div className="flex min-h-dvh flex-col bg-navy text-white">
      <header className="flex h-16 items-center px-5 sm:px-8"><Logo dark /></header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-10 px-5 py-10 lg:flex-row lg:gap-16">
        <div className="flex-1 animate-pop">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] font-medium text-b200"><ShieldCheck className="size-4" /> End-to-end encrypted</p>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">Every password,<br />locked to you.</h1>
          <p className="mt-4 max-w-md text-[16px] leading-relaxed text-white/70">Keyward encrypts your logins, 2FA codes, cards and notes on your device with your master password and a Secret Key only you hold. Not even our servers can read them.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => go("signup")}>Create free account</Button>
            <Button size="lg" kind="secondary" className="border-white/15 bg-white/5 text-white hover:bg-white/10" onClick={() => go("signin")}>Sign in</Button>
          </div>
        </div>
        <ul className="grid w-full flex-1 gap-3 sm:grid-cols-2 lg:max-w-md lg:grid-cols-1">
          {[
            ["Zero-knowledge vault", "Items are sealed with XChaCha20-Poly1305 before they leave your device."],
            ["Built-in authenticator", "Store 2FA secrets and fill the rotating 6-digit code in one tap."],
            ["Share without exposing", "Send one item through a link that expires or self-destructs after it's viewed."],
            ["Password health", "Spot weak, reused and old passwords, and fix them with the generator."],
          ].map(([t, d]) => (
            <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="flex items-center gap-2 font-semibold"><Check className="size-4 text-b200" /> {t}</p>
              <p className="mt-1 text-sm text-white/60">{d}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

// ---------- Sign up ----------
export function SignUp({ back }: { back: () => void }) {
  const signUp = useVault((s) => s.signUp);
  const [step, setStep] = useState<"details" | "password" | "kit">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const secretKey = useMemo(() => K.newSecretKey(), []);
  const st = strength(pw);

  const next = (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr("Enter your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr("Enter a valid email address");
    setStep("password");
  };
  const toKit = (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw.length < 10) return setErr("Use at least 10 characters");
    if (st.score < 2) return setErr("That's too easy to guess. Try a longer phrase of unrelated words.");
    if (pw !== pw2) return setErr("The passwords don't match");
    setStep("kit");
  };
  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      await signUp({ email: email.trim(), name: name.trim(), password: pw, secretKey });
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  };

  const kitText = `KEYWARD EMERGENCY KIT\n\nKeep this somewhere safe. You need it to sign in on a new device.\n\nSign-in address: ${location.origin}\nEmail: ${email.trim().toLowerCase()}\nSecret Key: ${secretKey}\nMaster password: ______________________ (write it by hand)\n\nKeyward can't reset your master password or recover your Secret Key.\n`;

  return (
    <Shell wide={step === "kit"}>
      <div className="no-print">
        <button type="button" onClick={step === "details" ? back : () => setStep(step === "kit" ? "password" : "details")} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-sec hover:text-ink"><ArrowLeft className="size-4" /> Back</button>
        <Steps step={step === "details" ? 0 : step === "password" ? 1 : 2} />
      </div>
      {step === "details" && (
        <form onSubmit={next} className="mt-6 space-y-4" noValidate>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
            <p className="mt-1 text-sm text-sec">It takes a minute. No card needed.</p>
          </div>
          <Field label="Your name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Ana Sharma" autoFocus />}</Field>
          <Field label="Email">{(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />}</Field>
          {err && <p className="text-sm font-medium text-bad" role="alert">{err}</p>}
          <Button type="submit" size="lg" className="w-full">Continue</Button>
        </form>
      )}
      {step === "password" && (
        <form onSubmit={toKit} className="mt-6 space-y-4" noValidate>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Choose a master password</h1>
            <p className="mt-1 text-sm text-sec">It's the one password you'll remember. We never see it and can't reset it.</p>
          </div>
          <Field label="Master password" hint="Tip: 4–5 random words with a number is strong and easy to type.">
            {(id) => (
              <>
                <PasswordInput id={id} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" autoFocus />
                <StrengthMeter value={pw} />
              </>
            )}
          </Field>
          <Field label="Confirm master password">{(id) => <PasswordInput id={id} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />}</Field>
          {err && <p className="text-sm font-medium text-bad" role="alert">{err}</p>}
          <Button type="submit" size="lg" className="w-full">Continue</Button>
        </form>
      )}
      {step === "kit" && (
        <div className="mt-6">
          <div className="no-print">
            <h1 className="text-2xl font-bold tracking-tight">Save your Emergency Kit</h1>
            <p className="mt-1 text-sm text-sec">Your Secret Key was created on this device. Together with your master password it encrypts your vault. You'll need it to sign in on a new phone or computer.</p>
          </div>
          <Kit email={email.trim().toLowerCase()} name={name.trim()} secretKey={secretKey} />
          <div className="no-print mt-4 flex flex-wrap gap-2">
            <Button kind="secondary" icon={<Printer className="size-4" />} onClick={() => { window.print(); setSaved(true); }}>Print / Save PDF</Button>
            <Button kind="secondary" icon={<Download className="size-4" />} onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([kitText], { type: "text/plain" }));
              a.download = "Keyward-Emergency-Kit.txt";
              a.click();
              URL.revokeObjectURL(a.href);
              setSaved(true);
            }}>Download</Button>
            <Button kind="ghost" onClick={() => { copySecret(secretKey, "Secret Key copied"); setSaved(true); }}>Copy key</Button>
          </div>
          <label className="no-print mt-5 flex cursor-pointer items-start gap-3 rounded-xl bg-surf p-3.5 text-sm">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5 size-4 accent-b600" />
            <span>I've saved my Secret Key somewhere safe. I understand Keyward can't recover it.</span>
          </label>
          {err && <p className="no-print mt-3 text-sm font-medium text-bad" role="alert">{err}</p>}
          <Button size="lg" className="no-print mt-4 w-full" disabled={!saved} loading={busy} onClick={create}>{busy ? "Encrypting your vault…" : "Create account"}</Button>
        </div>
      )}
    </Shell>
  );
}

function Steps({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label={`Step ${step + 1} of 3`}>
      {["Details", "Password", "Secret Key"].map((l, i) => (
        <li key={l} className="flex flex-1 flex-col gap-1.5">
          <span className={cx("h-1 rounded-full", i <= step ? "bg-b600" : "bg-line")} />
          <span className={cx("text-[12px] font-semibold", i <= step ? "text-b700" : "text-muted")}>{l}</span>
        </li>
      ))}
    </ol>
  );
}

export function Kit({ email, name, secretKey }: { email: string; name: string; secretKey: string }) {
  return (
    <div className="mt-5 overflow-hidden rounded-2xl border-2 border-dashed border-b200 print:border-solid">
      <div className="flex items-center justify-between bg-b50 px-4 py-3">
        <Logo size={22} />
        <span className="text-[12px] font-bold uppercase tracking-wider text-b700">Emergency Kit</span>
      </div>
      <dl className="grid gap-3 p-4 text-sm">
        <div><dt className="text-[12px] font-semibold text-muted">Name</dt><dd className="font-medium">{name}</dd></div>
        <div><dt className="text-[12px] font-semibold text-muted">Email</dt><dd className="font-medium">{email}</dd></div>
        <div>
          <dt className="text-[12px] font-semibold text-muted">Secret Key</dt>
          <dd className="pw mt-0.5 select-all rounded-lg bg-navy px-3 py-2.5 text-[15px] font-semibold tracking-wide text-white" data-testid="secret-key">{secretKey}</dd>
        </div>
        <div><dt className="text-[12px] font-semibold text-muted">Master password</dt><dd className="mt-1 h-8 border-b border-border" /></div>
      </dl>
    </div>
  );
}

// ---------- Sign in ----------
export function SignIn({ back }: { back: () => void }) {
  const signIn = useVault((s) => s.signIn);
  const [email, setEmail] = useState("");
  const [sk, setSk] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!email.trim() || !sk.trim() || !pw) return setErr("Fill in all three fields");
    setBusy(true);
    try {
      await signIn({ email: email.trim(), secretKey: sk, password: pw });
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  };
  return (
    <Shell>
      <button type="button" onClick={back} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-sec hover:text-ink"><ArrowLeft className="size-4" /> Back</button>
      <h1 className="text-2xl font-bold tracking-tight">Sign in to Keyward</h1>
      <p className="mt-1 text-sm text-sec">On a new device you'll need the Secret Key from your Emergency Kit.</p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field label="Email">{(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoFocus />}</Field>
        <Field label="Secret Key">{(id) => <Input id={id} value={sk} onChange={(e) => setSk(e.target.value)} placeholder="KW1-XXXXXX-XXXXX-XXXXX-XXXXX-XXXXX" className="pw uppercase" autoComplete="off" spellCheck={false} />}</Field>
        <Field label="Master password">{(id) => <PasswordInput id={id} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" mono={false} />}</Field>
        {err && <p className="flex items-start gap-2 text-sm font-medium text-bad" role="alert"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{err}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>{busy ? "Unlocking…" : "Sign in"}</Button>
      </form>
    </Shell>
  );
}

// ---------- Unlock ----------
export function Unlock() {
  const device = useVault((s) => s.device)!;
  const unlock = useVault((s) => s.unlock);
  const forget = useVault((s) => s.forgetDevice);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pw) return;
    setBusy(true);
    setErr(null);
    try {
      await unlock(pw);
    } catch (e) {
      setErr(errMsg(e).replace("Email, Secret Key or master password is incorrect.", "That master password isn't right."));
      setShake((n) => n + 1);
      setPw("");
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-navy px-5 text-white">
      <div className="w-full max-w-sm animate-pop text-center">
        <div className="mx-auto inline-flex size-16 items-center justify-center rounded-2xl bg-b600 shadow-[0_10px_30px_-8px_rgba(58,85,240,0.7)]"><Lock className="size-7" /></div>
        <div className="mt-6 flex items-center justify-center gap-3">
          <LetterAvatar text={device.name || device.email} size={32} />
          <div className="text-left">
            <p className="text-[15px] font-semibold leading-tight">{device.name}</p>
            <p className="text-[13px] text-white/60">{device.email}</p>
          </div>
        </div>
        <form onSubmit={submit} className="mt-7" key={shake}>
          <label htmlFor="mp" className="sr-only">Master password</label>
          <div className={cx(shake ? "animate-shake" : "")}>
            <input id="mp" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" placeholder="Master password" className="h-12 w-full rounded-xl border border-white/15 bg-white/10 px-4 text-center text-[16px] text-white outline-none placeholder:text-white/40 focus:border-b500 focus:bg-white/15" />
          </div>
          {err && <p className="mt-3 text-sm font-medium text-[#ff8a8a]" role="alert">{err}</p>}
          <Button type="submit" size="lg" className="mt-4 w-full" loading={busy} disabled={!pw} icon={<KeyRound className="size-4" />}>{busy ? "Unlocking…" : "Unlock"}</Button>
        </form>
        <button type="button" onClick={() => { if (confirm("Remove this account from this browser? You'll need your Secret Key to sign in again.")) forget(); }} className="mt-6 text-[13px] font-medium text-white/50 hover:text-white">Not you? Sign in with a different account</button>
      </div>
    </div>
  );
}
