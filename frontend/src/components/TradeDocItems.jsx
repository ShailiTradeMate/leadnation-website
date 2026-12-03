import React from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { inputCls, InfoTip } from "@/components/TradeDocField";

const MAX = 25;
const FIELDS = [
  ["description", "Description of goods", "sm:col-span-2"], ["hs", "HS code"], ["marks", "Marks & numbers"],
  ["qty", "Quantity"], ["unit", "Unit (KG, PCS, BAG...)"], ["unitPrice", "Price per unit"], ["packages", "Number & kind of packages"],
  ["netWeight", "Net weight"], ["grossWeight", "Gross weight"],
];
const HELP = "Add every extra product that ships in the same order. Each one gets its own line on the quotation, invoices and packing list, and the totals add up. Product 1 is the product from your costing. Write weights the same way on every product (for example 100 kg) so we can total them.";

export function ExtraItems({ items = [], onChange, needKeys }) {
  const set = (i, k, v) => onChange(items.map((it, n) => (n === i ? { ...it, [k]: v } : it)));
  return (
    <div className="sm:col-span-2 mt-2 pt-3 border-t border-white/10" data-testid="td-items">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-xs text-slate-300 font-semibold inline-flex items-center">More products in this order<InfoTip text={HELP} testid="td-info-items" /></div>
        <button type="button" data-testid="td-item-add" disabled={items.length >= MAX} onClick={() => onChange([...items, {}])} className="btn-ghost !py-1.5 !px-3 text-xs disabled:opacity-40">
          <Plus size={13} weight="bold" /> Add another product
        </button>
      </div>
      {!items.length && <p className="text-[11px] text-slate-500 mt-1">The fields above are Product 1. Add more products here if this order has more than one.</p>}
      <div className="space-y-3 mt-2">
        {items.map((it, i) => (
          <div key={i} className="rounded-xl border border-white/10 bg-white/[0.02] p-3" data-testid={`td-item-${i}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">Product {i + 2}</span>
              <button type="button" data-testid={`td-item-remove-${i}`} onClick={() => onChange(items.filter((_, n) => n !== i))} className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 transition-colors"><Trash size={13} /> Remove</button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
              {FIELDS.map(([k, label, span = ""]) => {
                const need = needKeys.has(`items:${i}-${k}`);
                return (
                  <label key={k} className={`block ${span}`}>
                    <span className={`text-[11px] ${need ? "text-amber-300" : "text-slate-400"}`}>{label}{need ? " · needed" : ""}</span>
                    <input data-testid={`td-item-${i}-${k}`} className={`${inputCls} mt-1 ${need ? "!border-amber-400/60" : ""}`} value={it[k] || ""} onChange={(e) => set(i, k, e.target.value)} />
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
