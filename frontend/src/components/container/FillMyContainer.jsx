import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveSelect } from "@/components/ui/responsive-select";
import { ArrowRight, CheckCircle, LockKey, Plus, Trash, WarningCircle, HandGrabbing, Lightbulb, ShieldCheck } from "@phosphor-icons/react";
import { CONTAINERS, PACKS, MEASURES, COLORS, MAX_PRODUCTS, packById, convert, fill, containerTip, freightTip, containerById, FAMILY, newProduct, newState } from "@/lib/containerFill";

import { ProductNameInput } from "@/components/container/ProductNameInput";

const ContainerScene = lazy(() => import("@/components/container/ContainerScene"));
const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 outline-none text-white text-sm focus:border-cyan-400/50 transition-colors";
const n0 = (v) => Math.round(v).toLocaleString("en-US");

const Lbl = ({ t, children, className = "" }) => (
  <label className={`block ${className}`}><span className="text-[11px] text-slate-400">{t}</span><div className="mt-1">{children}</div></label>
);
const Bar = ({ label, pct, value, testid }) => (
  <div data-testid={testid}>
    <div className="flex justify-between text-[11px] text-slate-400"><span>{label}</span><span className="text-slate-200">{value}</span></div>
    <div className="h-2 rounded-full bg-white/10 mt-1 overflow-hidden"><div className={`h-full rounded-full transition-[width] duration-700 ${pct >= 99.5 ? "bg-amber-400" : "bg-cyan-400"}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
  </div>
);

function note(row, c, pack, isTank) {
  const what = isTank ? "litres" : pack.plural;
  if (!row.ok) return ["warn", "Type the size of one " + pack.label.toLowerCase() + " to start loading."];
  if (row.limit === "size") return ["warn", `One ${pack.label.toLowerCase()} is bigger than this container. Check the size or pick a larger container.`];
  if (row.max === 0) return ["warn", "There is no room left in this container."];
  if (row.left > 0) return ["warn", `Only ${n0(row.loaded)} of ${n0(row.loaded + row.left)} ${what} fit. ${n0(row.left)} are left out${row.limit === "weight" ? ` because the container can carry ${n0(c.payload)} kg` : ""}.`];
  return ["ok", `${n0(row.loaded)} ${what} loaded. Up to ${n0(row.max)} fit${row.limit === "weight" ? ` (limited by the ${n0(c.payload)} kg weight limit)` : ""}.${row.turned ? " Some are turned sideways to fit more." : ""}`];
}

const money = (v, cur) => `${cur ? `${cur} ` : ""}${(+v.toFixed(v < 100 ? 2 : 0)).toLocaleString("en-US")}`;

export function FillMyContainer({ initial, productHint = "", currency = "", onChange, doneLabel, onDone }) {
  const [s, setS] = useState(() => initial || newState(productHint));
  const [sceneResult, setSceneResult] = useState(null);
  const first = useRef(true), [saved, setSaved] = useState(false);
  const result = useMemo(() => fill(s), [s]);
  const c = result.c, isTank = c.kind === "tank";
  const active = Math.min(s.active, s.products.length - 1), p = s.products[active], row = result.rows[active] || {}, pack = packById(p.pack);
  const locked = s.products.length > 1;

  useEffect(() => { const t = setTimeout(() => setSceneResult(result), sceneResult ? 350 : 0); return () => clearTimeout(t); }, [result]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const t = setTimeout(() => { onChange?.(s); setSaved(true); }, 500);
    return () => clearTimeout(t);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  const setP = (patch) => setS((v) => ({ ...v, products: v.products.map((x, i) => (i === active ? { ...x, ...patch } : x)) }));
  const setPack = (id) => { const [l, w, h] = packById(id).size; setP({ pack: id, l: convert(l, "cm", p.mu), w: convert(w, "cm", p.mu), h: convert(h, "cm", p.mu) }); };
  const setMu = (mu) => setP({ mu, l: convert(p.l, p.mu, mu), w: convert(p.w, p.mu, mu), h: convert(p.h, p.mu, mu) });
  const setContainer = (id) => setS((v) => ({ ...v, container: id, active: 0, products: CONTAINERS.find((x) => x.id === id).kind === "tank" ? [{ ...v.products[0], qty: "", weight: "" }] : v.products }));
  const add = () => setS((v) => ({ ...v, active: v.products.length, products: [...v.products, newProduct()] }));
  const remove = (i) => setS((v) => ({ ...v, active: Math.max(0, i - 1), products: v.products.filter((_, n) => n !== i) }));
  const canAdd = !isTank && s.products.length < MAX_PRODUCTS && result.rows.every((r) => r.loaded > 0);
  const [tone, msg] = note(row, c, pack, isTank);
  const [tip, setTip] = useState(null), [cost, setCost] = useState(null);
  const family = FAMILY[c.kind] || [];
  useEffect(() => { const t = setTimeout(() => { const f = freightTip(s, result); setCost(f); setTip(f ? null : containerTip(s, result)); }, 400); return () => clearTimeout(t); }, [result]); // eslint-disable-line react-hooks/exhaustive-deps
  const dimFields = pack.shape === "drum" ? [["l", "Diameter"], ["h", "Height"]] : [["l", "Length"], ["w", "Width"], ["h", "Height"]];

  return (
    <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 items-start" data-testid="fmc">
      <div className="glass rounded-3xl p-5 sm:p-6 space-y-5 order-2 lg:order-1">
        <div>
          <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">1 · Pick your container</div>
          <div className="mt-2">
            <ResponsiveSelect data-testid="fmc-container" className={inputCls} disabled={locked} value={s.container} onChange={(e) => setContainer(e.target.value)}>
              {CONTAINERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </ResponsiveSelect>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5 flex items-start gap-1.5" data-testid="fmc-container-info">
            {locked && <LockKey size={12} className="mt-0.5 shrink-0 text-amber-300" />}
            {locked ? "The container is fixed once you add a second product. Remove the extra products to change it."
              : isTank ? `Holds up to ${n0(c.litres)} litres · carries up to ${n0(c.payload)} kg`
                : `Inside: ${c.L} × ${c.W} × ${c.H} m · carries up to ${n0(c.payload)} kg`}
          </p>
        </div>

        {family.length > 1 && (
          <div data-testid="fmc-rates">
            <div className="text-[11px] text-slate-400">Got freight quotes? Type them and we find the cheapest container. Optional.</div>
            <div className="grid gap-2 mt-1.5" style={{ gridTemplateColumns: `repeat(${family.length}, minmax(0, 1fr))` }}>
              {family.map((id) => (
                <label key={id} className="block">
                  <span className="text-[10px] text-slate-500">{containerById(id).label.replace(" (refrigerated)", "")}{currency ? ` · ${currency}` : ""}</span>
                  <input data-testid={`fmc-rate-${id}`} type="number" min="0" inputMode="decimal" className={`${inputCls} mt-0.5`} placeholder="e.g. 1200" value={s.rates?.[id] || ""}
                    onChange={(e) => setS((v) => ({ ...v, rates: { ...(v.rates || {}), [id]: e.target.value } }))} />
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">2 · Tell us about your product</div>
          <div className="flex flex-wrap gap-2 mt-2" data-testid="fmc-products">
            {s.products.map((x, i) => (
              <button key={i} type="button" data-testid={`fmc-product-${i}`} onClick={() => setS((v) => ({ ...v, active: i }))}
                className={`text-xs px-3 py-1.5 rounded-full border inline-flex items-center gap-2 transition-colors ${i === active ? "border-cyan-300/70 bg-cyan-500/15 text-white" : "border-white/10 text-slate-300 hover:border-white/30"}`}>
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: COLORS[i] }} />{x.name?.trim() || `Product ${i + 1}`}
                <span className="text-slate-400">{n0(result.rows[i]?.loaded || 0)}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-6 gap-3 mt-4">
            <div className="col-span-6">
              <span className="text-[11px] text-slate-400">{isTank ? "Liquid name or HS code" : "Product name or HS code"}</span>
              <div className="mt-1">
                <ProductNameInput key={active} className={inputCls} value={p.name} hs={p.hs || ""} placeholder={isTank ? "e.g. Sunflower oil or 1512" : "e.g. Basmati rice or 1006"} onChange={setP} />
              </div>
            </div>
            {!isTank && <>
              <Lbl t="Packed in" className="col-span-3">
                <ResponsiveSelect data-testid="fmc-pack" className={inputCls} value={p.pack} onChange={(e) => setPack(e.target.value)}>{PACKS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</ResponsiveSelect>
              </Lbl>
              <Lbl t="Measured in" className="col-span-3">
                <ResponsiveSelect data-testid="fmc-mu" className={inputCls} value={p.mu} onChange={(e) => setMu(e.target.value)}>{MEASURES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</ResponsiveSelect>
              </Lbl>
              {dimFields.map(([k, l]) => (
                <Lbl key={k} t={`${l} (${p.mu})`} className={pack.shape === "drum" ? "col-span-3" : "col-span-2"}>
                  <input data-testid={`fmc-${k}`} type="number" min="0" inputMode="decimal" className={inputCls} value={p[k]} onChange={(e) => setP({ [k]: e.target.value })} />
                </Lbl>
              ))}
            </>}
            <Lbl t={isTank ? "How many litres?" : `How many ${pack.plural}?`} className="col-span-3">
              <input data-testid="fmc-qty" type="number" min="0" inputMode="numeric" className={inputCls} value={p.qty} placeholder={`Blank = max ${n0(isTank ? row.max * 0.95 : row.max || 0)}`} onChange={(e) => setP({ qty: e.target.value })} />
            </Lbl>
            <Lbl t={isTank ? "Weight of 1 litre (kg)" : `Weight of one ${pack.label.split(" ")[0].toLowerCase()} (kg)`} className="col-span-3">
              <input data-testid="fmc-weight" type="number" min="0" inputMode="decimal" className={inputCls} value={p.weight} placeholder={isTank ? "1" : "Optional"} onChange={(e) => setP({ weight: e.target.value })} />
            </Lbl>
          </div>

          <p className={`text-xs mt-3 flex items-start gap-1.5 ${tone === "ok" ? "text-emerald-300" : "text-amber-300"}`} data-testid="fmc-note">
            {tone === "ok" ? <CheckCircle size={15} weight="fill" className="mt-0.5 shrink-0" /> : <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />}{msg}
          </p>

          <div className="flex items-center justify-between gap-3 mt-4 flex-wrap">
            {!isTank && (
              <button type="button" data-testid="fmc-add" disabled={!canAdd} onClick={add} className="btn-ghost !py-2 !px-4 text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                <Plus size={14} weight="bold" /> Add another product <span className="text-slate-500">{s.products.length}/{MAX_PRODUCTS}</span>
              </button>
            )}
            {active > 0 && <button type="button" data-testid="fmc-remove" onClick={() => remove(active)} className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 transition-colors"><Trash size={13} /> Remove this product</button>}
          </div>
          {isTank && <p className="text-[11px] text-slate-500 mt-3">A tank carries one liquid, so there is one product here.</p>}
        </div>
      </div>

      <div className="contents lg:block lg:space-y-4 lg:sticky lg:top-24 lg:order-2">
        <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#050b1a] h-[320px] sm:h-[440px] order-1">
          <Suspense fallback={<div className="absolute inset-0 grid place-items-center text-sm text-slate-500">Loading your ship…</div>}>
            {sceneResult && <ContainerScene result={sceneResult} />}
          </Suspense>
          <div className="absolute top-3 left-3 text-[11px] font-mono-display uppercase tracking-widest text-cyan-200 bg-black/40 backdrop-blur px-2.5 py-1 rounded-full pointer-events-none" data-testid="fmc-scene-label">{c.label}</div>
          <div className="absolute bottom-3 right-3 text-[11px] text-slate-300 bg-black/40 backdrop-blur px-2.5 py-1 rounded-full pointer-events-none hidden sm:inline-flex items-center gap-1.5"><HandGrabbing size={13} /> Drag to look around</div>
        </div>

        <div className="glass rounded-3xl p-5 order-3">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <div className="font-display font-extrabold text-3xl sm:text-4xl text-white" data-testid="fmc-total">{n0(result.total)}</div>
              <div className="text-xs text-slate-400">{isTank ? "litres in this tank" : `${result.total === 1 ? "package" : "packages"} in this container`}</div>
            </div>
            {saved && <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1" data-testid="fmc-saved"><CheckCircle size={13} weight="fill" /> Saved automatically</span>}
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <Bar testid="fmc-space" label="Space used" pct={result.spacePct} value={`${Math.round(result.spacePct)}% · ${isTank ? `${n0(result.total)} L` : `${result.cbm.toFixed(1)} CBM`}`} />
            <Bar testid="fmc-weight-bar" label="Weight used" pct={result.weightPct} value={result.kg > 0 ? `${Math.round(result.weightPct)}% · ${n0(result.kg)} kg` : "Add weight to check"} />
          </div>
          {!isTank && s.products.length > 1 && (
            <ul className="mt-4 space-y-1.5 text-xs" data-testid="fmc-breakdown">
              {s.products.map((x, i) => (
                <li key={i} className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: COLORS[i] }} />
                  <span className="truncate">{x.name?.trim() || `Product ${i + 1}`}</span>
                  <span className="ml-auto text-white font-semibold">{n0(result.rows[i]?.loaded || 0)} {packById(x.pack).plural}</span>
                </li>
              ))}
            </ul>
          )}
          {cost && (
            <div className="mt-4 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 px-3.5 py-3 text-xs text-emerald-50 flex items-start gap-2" data-testid="fmc-cost">
              <Lightbulb size={16} weight="fill" className="text-emerald-300 shrink-0 mt-0.5" />
              <span>
                {cost.mode === "order"
                  ? <><b>{cost.others.length ? "Cheapest for this order: " : "Freight for this order: "}{cost.best.n} × {cost.best.label} = {money(cost.best.cost, currency)}</b> ({money(cost.best.per, currency)} per package).{cost.others.map((o) => ` ${o.n} × ${o.label} would cost ${money(o.cost, currency)}.`).join("")}</>
                  : <><b>{cost.others.length ? "Lowest freight per package: " : "Freight per package: "}{cost.best.label} at {money(cost.best.per, currency)}</b> ({n0(cost.best.max)} fit).{cost.others.map((o) => ` ${o.label}: ${money(o.per, currency)} (${n0(o.max)} fit).`).join("")}</>}
                {cost.best.id !== c.id && (locked
                  ? <span className="text-emerald-200/80"> Remove the extra products to change the container.</span>
                  : <> <button type="button" data-testid="fmc-cost-switch" onClick={() => setContainer(cost.best.id)} className="underline underline-offset-2 font-semibold text-white hover:text-emerald-200 transition-colors">Switch to {cost.best.label}</button></>)}
                {cost.others.length === 0 && family.length > 1 && <span className="text-emerald-200/80"> Add a quote for another size to compare.</span>}
              </span>
            </div>
          )}
          {tip && (
            <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3.5 py-3 text-xs text-amber-100 flex items-start gap-2" data-testid="fmc-tip">
              <Lightbulb size={16} weight="fill" className="text-amber-300 shrink-0 mt-0.5" />
              <span>
                {tip.kind === "smaller" && `This whole order also fits in a ${tip.label}, which usually costs less to ship. `}
                {tip.kind === "bigger" && `Everything fits in a ${tip.label}. `}
                {tip.kind === "many" && "This order is too big for one container of this type. Plan a second container for what is left out."}
                {tip.id && (locked
                  ? <span className="text-amber-200/80">Remove the extra products to change the container.</span>
                  : <button type="button" data-testid="fmc-tip-switch" onClick={() => setContainer(tip.id)} className="underline underline-offset-2 font-semibold text-white hover:text-amber-200 transition-colors">Switch to {tip.label}</button>)}
              </span>
            </div>
          )}
          {onDone && result.total > 0 && (
            <button type="button" data-testid="fmc-done" onClick={() => onDone(s)} className="btn-primary w-full justify-center mt-5">{doneLabel} <ArrowRight size={16} weight="bold" /></button>
          )}
          <p className="text-[11px] text-slate-500 mt-3 flex items-start gap-1.5" data-testid="fmc-check">
            <ShieldCheck size={13} className="text-emerald-300 shrink-0 mt-0.5" />
            <span>{isTank ? "Blank fills the tank to 95%, the usual safe level."
              : "Checked: every package has its own place inside the container. Packages stay upright, may be turned sideways, and 5 cm is kept free at the doors."} Container sizes are typical; confirm the exact figures with your shipping line.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
