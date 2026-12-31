"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_GEN, generate, generatedBits, type GenOpts } from "@/lib/kw/generator";
import { Button, CopyBtn, cx, IconBtn, PwText, Segmented, Toggle } from "./ui";

const KEY = "kw_gen";
function loadOpts(): GenOpts {
  try {
    return { ...DEFAULT_GEN, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULT_GEN;
  }
}

export function useGenerator() {
  const [opts, setOpts] = useState<GenOpts>(DEFAULT_GEN);
  const [value, setValue] = useState("");
  useEffect(() => {
    const o = loadOpts();
    setOpts(o);
    setValue(generate(o));
  }, []);
  const update = useCallback((patch: Partial<GenOpts>) => {
    setOpts((o) => {
      const n = { ...o, ...patch };
      localStorage.setItem(KEY, JSON.stringify(n));
      setValue(generate(n));
      return n;
    });
  }, []);
  const regen = useCallback(() => setOpts((o) => (setValue(generate(o)), o)), []);
  return { opts, value, update, regen };
}

export function GeneratorPanel({ onUse, compact }: { onUse?: (v: string) => void; compact?: boolean }) {
  const { opts, value, update, regen } = useGenerator();
  const bits = Math.round(generatedBits(opts));
  const label = bits >= 80 ? "Excellent" : bits >= 60 ? "Good" : bits >= 40 ? "Fair" : "Weak";
  return (
    <div className={cx(!compact && "rounded-2xl border border-line bg-white p-5")}>
      <div className="flex items-start gap-2 rounded-xl bg-surf p-4">
        <div className="min-h-[52px] flex-1 text-[19px] font-semibold leading-snug" data-testid="generated">{value && <PwText value={value} />}</div>
        <IconBtn label="Generate another" onClick={regen}><RefreshCw className="size-[18px]" /></IconBtn>
        {!onUse && value && <CopyBtn value={value} label="Password" />}
      </div>
      <p className="mt-2 text-[12px] text-muted">
        <span className={cx("font-semibold", bits >= 60 ? "text-ok" : bits >= 40 ? "text-warn" : "text-bad")}>{label}</span> · about {bits} bits of entropy
      </p>
      <Segmented
        className="mt-4 w-full"
        value={opts.mode}
        onChange={(mode) => update({ mode, length: mode === "pin" ? 6 : opts.mode === "pin" ? 20 : opts.length })}
        options={[{ value: "random", label: "Random" }, { value: "memorable", label: "Memorable" }, { value: "pin", label: "PIN" }]}
      />
      <div className="mt-4 space-y-3.5">
        {opts.mode === "memorable" ? (
          <Slider label="Words" min={3} max={8} value={opts.words} onChange={(words) => update({ words })} />
        ) : (
          <Slider label={opts.mode === "pin" ? "Digits" : "Length"} min={opts.mode === "pin" ? 4 : 8} max={opts.mode === "pin" ? 12 : 64} value={opts.length} onChange={(length) => update({ length })} />
        )}
        {opts.mode !== "pin" && (
          <>
            <Opt label="Numbers" on={opts.digits} onChange={(digits) => update({ digits })} />
            <Opt label="Symbols" on={opts.symbols} onChange={(symbols) => update({ symbols })} />
            {opts.mode === "memorable" && <Opt label="Capitalise words" on={opts.capitalize} onChange={(capitalize) => update({ capitalize })} />}
          </>
        )}
      </div>
      {onUse && <Button className="mt-5 w-full" onClick={() => onUse(value)}>Use this password</Button>}
    </div>
  );
}

function Slider({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[13px] font-semibold text-sec"><span>{label}</span><span className="tabular-nums text-ink">{value}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-b600" />
    </label>
  );
}
function Opt({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between text-[14px] font-medium">
      <span>{label}</span>
      <Toggle on={on} onChange={onChange} label={label} />
    </div>
  );
}
