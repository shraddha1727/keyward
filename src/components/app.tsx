"use client";

import { useEffect, useState } from "react";
import { setPbkdf2Impl } from "@/lib/kw/crypto";
import { setShareOrigin, useVault, type Device } from "@/lib/kw/vault";
import { SignIn, SignUp, Unlock, Welcome } from "./auth";
import { Spinner, Toaster } from "./ui";
import { Vault } from "./vault";

const DEVICE_KEY = "kw_device";
const LOCK_KEY = "kw_lock_after";

/** Browser glue: WebCrypto PBKDF2 (fast, identical output to the shared noble implementation) + localStorage device record. */
function bootWeb() {
  setPbkdf2Impl(async (pw, salt, iterations) => {
    const key = await crypto.subtle.importKey("raw", pw as BufferSource, "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256));
  });
  setShareOrigin(location.origin);
  return useVault.getState().init({
    base: "",
    storage: {
      load: async () => JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "null") as Device | null,
      save: async (d) => (d ? localStorage.setItem(DEVICE_KEY, JSON.stringify(d)) : localStorage.removeItem(DEVICE_KEY)),
    },
  });
}

export function KeywardApp() {
  const status = useVault((s) => s.status);
  const lock = useVault((s) => s.lock);
  const [screen, setScreen] = useState<"welcome" | "signin" | "signup">("welcome");
  const [lockAfter, setLockAfterState] = useState("15");

  useEffect(() => {
    setLockAfterState(localStorage.getItem(LOCK_KEY) ?? "15");
    bootWeb();
  }, []);
  const setLockAfter = (v: string) => {
    localStorage.setItem(LOCK_KEY, v);
    setLockAfterState(v);
  };

  // auto-lock after inactivity
  useEffect(() => {
    if (status !== "unlocked") return;
    let last = Date.now();
    const bump = () => (last = Date.now());
    const evs = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true, capture: true }));
    const t = setInterval(() => {
      if (Date.now() - last > Number(lockAfter) * 60_000) lock();
    }, 5000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, bump, { capture: true }));
    };
  }, [status, lockAfter, lock]);

  // keys never outlive the page; also lock when signed-out on another device
  useEffect(() => {
    if (status === "welcome") setScreen("welcome");
  }, [status]);

  return (
    <>
      {status === "booting" ? (
        <div className="flex min-h-dvh items-center justify-center bg-navy"><Spinner className="size-7 text-white" /></div>
      ) : status === "locked" ? (
        <Unlock />
      ) : status === "unlocked" ? (
        <Vault lockAfter={lockAfter} setLockAfter={setLockAfter} />
      ) : screen === "signin" ? (
        <SignIn back={() => setScreen("welcome")} />
      ) : screen === "signup" ? (
        <SignUp back={() => setScreen("welcome")} />
      ) : (
        <Welcome go={setScreen} />
      )}
      <Toaster />
    </>
  );
}
