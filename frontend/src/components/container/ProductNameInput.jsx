import React, { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import { api } from "@/lib/api";

export function ProductNameInput({ value, hs, onChange, className, placeholder }) {
  const [sugg, setSugg] = useState([]);
  const [open, setOpen] = useState(false);
  const lastPick = useRef(value || "");
  const box = useRef(null);

  useEffect(() => {
    const text = (value || "").trim();
    if (text === lastPick.current.trim()) return undefined;
    if (text.length < 2) { setSugg([]); return undefined; }
    const t = setTimeout(async () => {
      try { const { data } = await api.get("/trade-intel/hs-search", { params: { q: text, limit: 8 } }); setSugg(data.results || []); setOpen(true); } catch (_) { setSugg([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const pick = (s) => { lastPick.current = s.description; onChange({ name: s.description, hs: s.hs6 }); setSugg([]); setOpen(false); };

  return (
    <div className="relative" ref={box}>
      <input data-testid="fmc-name" className={className} value={value} placeholder={placeholder} autoComplete="off"
        onChange={(e) => { lastPick.current = ""; onChange({ name: e.target.value, hs: "" }); }}
        onFocus={() => sugg.length && setOpen(true)} />
      {open && sugg.length > 0 && (
        <div data-testid="fmc-name-suggestions" className="absolute z-30 mt-1 w-full rounded-2xl border border-white/10 bg-[#0a1120] max-h-64 overflow-auto overscroll-contain shadow-2xl shadow-black/60">
          {sugg.map((s) => (
            <button key={s.hs6} type="button" data-testid={`fmc-sugg-${s.hs6}`} onClick={() => pick(s)}
              className="w-full text-left px-4 py-3 hover:bg-white/5 flex items-start gap-3 border-b border-white/5 last:border-0 transition-colors">
              <span className="font-mono-display text-xs text-cyan-300 shrink-0 pt-0.5">{s.hs6}</span>
              <span className="text-sm text-slate-200 leading-snug">{s.description}</span>
            </button>
          ))}
        </div>
      )}
      {hs && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-cyan-200 bg-cyan-500/10 border border-cyan-400/30 rounded-full px-2.5 py-1" data-testid="fmc-hs">
          <span className="font-mono-display">HS code {hs}</span>
          <button type="button" data-testid="fmc-hs-clear" aria-label="Remove HS code" onClick={() => onChange({ name: value, hs: "" })} className="text-slate-400 hover:text-white transition-colors"><X size={11} weight="bold" /></button>
        </div>
      )}
    </div>
  );
}
