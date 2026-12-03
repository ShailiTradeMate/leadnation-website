import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { ArrowRight, ArrowLeft } from "@phosphor-icons/react";
import BuyerDataNotice from "@/components/BuyerDataNotice";
import { BuyerSelectModal } from "@/components/BuyerSelectModal";

export const CommandBuyers = ({ hs = "", product = "", country = "", P, cur }) => {
  const [open, setOpen] = useState(null), [picked, setPicked] = useState(""), [page, setPage] = useState(1);
  const PER = 12;
  useEffect(() => {
    api.get(`/trade-docs/${cur.id}`, { headers: { "X-Trade-Session": P.session } }).then((r) => setPicked(r.data.details?.buyerGeid || "")).catch(() => {});
  }, [cur.id, P.session]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState(""), [rows, setRows] = useState([]), [total, setTotal] = useState(0), [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => api.get("/buyers/search", {params:{q, limit:PER, page, ...(hs ? {product_hs: hs, prefer_country: country} : {})}}).then(r => {
      if (live) {setRows(r.data.buyers); setTotal(r.data.total); setCats(r.data.categories || []); setErr("");}
    }).catch(() => live && setErr("Unable to load buyers. Please retry.")), 250);
    return () => {live = false; clearTimeout(timer);};
  }, [q, hs, country, page]);
  const pages = Math.max(1, Math.ceil(total / PER));
  return <section data-testid="cc-buyers" className="space-y-5 min-w-0">
    <BuyerDataNotice />
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-lg">Verified Buyers</h2><Link data-testid="cc-buyers-view-all" to="/buyers" className="btn-ghost !py-2 text-xs">All buyers <ArrowRight size={15} /></Link></div>
    <input data-testid="cc-buyers-search" aria-label="Search verified buyers" className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 outline-none" placeholder="Company, product, city, country…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
    <p className="text-xs text-slate-300" data-testid="cc-buyers-hint">Tap a buyer to see their details and add them to your quotation, invoices and packing list. One buyer per project.</p>
    <p data-testid="cc-buyers-total" className="text-xs text-slate-400">{total.toLocaleString()} verified buyers{hs && cats.length ? <> in <span className="text-cyan-300" data-testid="cc-buyers-category">{cats.join(", ")}</span>, matched to {product || `HS ${hs}`}{country && rows[0]?.country_name === country ? `. Buyers in ${country} are shown first.` : country && !q ? `. None are in ${country} yet, so buyers from other countries are shown.` : "."}</> : ""}</p>
    {err && <p data-testid="cc-buyers-error" role="alert" className="text-rose-300">{err}</p>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{rows.map(b => <button type="button" key={b.geid} data-testid={`cc-buyer-${b.geid}`} onClick={() => setOpen(b)} className={`text-left border rounded-lg p-4 hover:border-cyan-400/50 transition-colors min-w-0 ${picked === b.geid ? "border-emerald-400/60 bg-emerald-500/5" : "border-white/10"}`}><h3 className="font-semibold text-sm break-words">{b.display_name || b.legal_name}</h3><p className="text-xs text-slate-400 mt-2">{b.country_name || b.country} · {b.sector}</p><span className="text-xs text-emerald-300" data-testid={`cc-buyer-status-${b.geid}`}>{b.trust?.band}</span>{picked === b.geid && <span className="block text-[11px] text-emerald-300 mt-1 font-semibold" data-testid="cc-buyer-picked">Selected for this project</span>}</button>)}</div>
    {pages > 1 && <div className="flex items-center justify-end gap-2" data-testid="cc-buyers-pager">
      <button type="button" data-testid="cc-buyers-prev" aria-label="Previous 12 buyers" disabled={page <= 1} onClick={() => setPage(page - 1)} className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center hover:border-cyan-400/60 hover:text-cyan-200 transition-colors disabled:opacity-30"><ArrowLeft size={15} weight="bold" /></button>
      <span className="text-xs text-slate-400" data-testid="cc-buyers-page">{((page - 1) * PER + 1).toLocaleString()}–{Math.min(page * PER, total).toLocaleString()} of {total.toLocaleString()}</span>
      <button type="button" data-testid="cc-buyers-next" aria-label="Next 12 buyers" disabled={page >= pages} onClick={() => setPage(page + 1)} className="w-9 h-9 rounded-full border border-cyan-400/50 text-cyan-200 flex items-center justify-center hover:bg-cyan-500/15 transition-colors disabled:opacity-30"><ArrowRight size={15} weight="bold" /></button>
    </div>}
    {open && <BuyerSelectModal buyer={open} P={P} cur={cur} current={picked} onSelected={setPicked} close={() => setOpen(null)} />}
    {!rows.length && !err && <p data-testid="cc-buyers-empty" className="text-slate-400 text-sm">{hs ? "No verified buyers in this product category yet. Tap All buyers to browse every category." : "No matching buyers."}</p>}
  </section>;
};