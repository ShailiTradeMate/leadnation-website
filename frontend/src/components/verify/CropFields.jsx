import React from "react";
import { Plus, Trash } from "@phosphor-icons/react";

const box = "w-full mt-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-cyan-400/40";

export const cropsValid = (crops) => crops.length > 0 && crops.every((c) => c.name.trim() && Number(c.rate) > 0);

export function CropFields({ crops, setCrops, india }) {
  const set = (i, k, v) => setCrops(crops.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  return (
    <div className="sm:col-span-2 rounded-xl border border-emerald-400/25 bg-emerald-500/5 p-4" data-testid="verify-crops">
      <div className="text-[11px] uppercase tracking-widest text-slate-400">Your crops and the rate you want{!cropsValid(crops) && <span className="text-amber-300"> · required</span>}</div>
      <p className="text-xs text-slate-400 mt-1">Add each crop on its own line with the rate you are looking for per kg.</p>
      <div className="space-y-2 mt-2">
        {crops.map((c, i) => (
          <div key={i} className="flex gap-2 items-start">
            <label className="flex-1 min-w-0 block"><span className="sr-only">Crop name</span>
              <input data-testid={`verify-crop-name-${i}`} className={box} placeholder="Crop name, e.g. Onion" value={c.name} maxLength={80} onChange={(e) => set(i, "name", e.target.value)} /></label>
            <label className="w-32 sm:w-44 shrink-0 block"><span className="sr-only">Rate per kg</span>
              <input data-testid={`verify-crop-rate-${i}`} className={box} type="number" min="0" step="0.01" inputMode="decimal" placeholder={india ? "₹ per kg" : "Rate per kg"} value={c.rate} onChange={(e) => set(i, "rate", e.target.value)} /></label>
            {crops.length > 1 && (
              <button type="button" aria-label="Remove crop" data-testid={`verify-crop-remove-${i}`} onClick={() => setCrops(crops.filter((_, j) => j !== i))}
                className="mt-1 p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-rose-300"><Trash size={16} /></button>
            )}
          </div>
        ))}
      </div>
      {crops.length < 20 && (
        <button type="button" data-testid="verify-crop-add" onClick={() => setCrops([...crops, { name: "", rate: "" }])} className="btn-ghost !py-2 !px-4 text-sm mt-3"><Plus size={14} weight="bold" /> Add another crop</button>
      )}
    </div>
  );
}
