import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { downloadDoc } from "@/lib/tradeDocs";
import { X, CircleNotch, FilePdf, FileDoc, LockKey, CrownSimple, WarningCircle, User, Star, ArrowSquareOut } from "@phosphor-icons/react";

const TITLES = { quotation: "Quotation", proforma: "Proforma Invoice", commercial: "Commercial Invoice", packing: "Packing List" };

function Plans({ region, pay }) {
  const [pricing, setPricing] = useState(null);
  useEffect(() => { api.get("/pricing/config", { params: { region } }).then((r) => setPricing(r.data)).catch(() => {}); }, [region]);
  const sym = pricing?.symbol || (region === "IN" ? "\u20b9" : "$");
  const popular = pricing?.settings?.mostPopular || "annual";
  return (
    <div className="flex flex-col gap-2" data-testid="td-plans">
      {["monthly", "annual"].map((k) => {
        const pl = (pricing?.plans || []).find((p) => p.key === k);
        if (!pl) return null;
        return (
          <button key={k} data-testid={`td-plan-${k}`} onClick={() => pay(k)}
            className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors ${k === popular ? "btn-primary" : "glass border border-white/10 hover:border-cyan-400/40"}`}>
            <span className="flex items-center gap-2">{k === popular && <Star size={14} weight="fill" className="text-amber-300" />}{pl.label}</span>
            <span className="font-semibold">{sym}{pl.amount}<span className="opacity-70 text-xs">/{pl.interval === "year" ? "yr" : "mo"}</span></span>
          </button>
        );
      })}
    </div>
  );
}

function Actions({ docKey, cur, state, region, hdr, reload, pay, onDownloaded, goToField }) {
  const [busy, setBusy] = useState("");
  const acc = state?.access || {};
  const a = acc[docKey] || {};
  const missing = state?.missing?.[docKey] || [];
  const warns = state?.warnings?.[docKey] || [];
  const [ask, setAsk] = useState("");
  const start = (format) => (warns.length ? setAsk(format) : get(format));
  const warnList = warns.length > 0 && (
    <div className="mt-3 pt-3 border-t border-white/10" data-testid="td-warn-list">
      <div className="text-[11px] text-amber-300/90">Not filled. Customs or the bank normally ask for these:</div>
      <ul className="mt-1.5 space-y-1 text-xs">{warns.map((m) => (
        <li key={m.key}>
          <button type="button" data-testid={`td-warn-link-${m.key}`} onClick={() => goToField?.(m)}
            className="text-left text-cyan-300 underline underline-offset-2 decoration-cyan-400/40 hover:text-cyan-200 transition-colors flex items-start gap-1.5">
            <ArrowSquareOut size={13} weight="bold" className="mt-0.5 shrink-0 opacity-70" />{m.label}
            <span className="text-slate-500 no-underline">({m.mode === "remove" ? "removed" : "kept blank"})</span>
          </button>
        </li>
      ))}</ul>
    </div>
  );
  const sym = region === "IN" ? "\u20b9" : "$";

  const get = async (format) => {
    setBusy(format);
    try {
      if (docKey === "quotation" && !a.unlocked) await api.post(`/trade-docs/${cur.id}/unlock`, { region }, hdr());
      const r = await downloadDoc(cur.id, docKey, format, hdr().headers);
      if (r.ok) { toast.success(`${TITLES[docKey]} downloaded`); onDownloaded?.(); reload(); }
      else toast.error(r.detail);
    } catch (e) { toast.error(e.response?.data?.detail || "Could not download."); }
    finally { setBusy(""); }
  };

  if (!acc.signedIn) return (
    <div data-testid="td-gate-login">
      <div className="font-display font-bold flex items-center gap-2"><User size={18} className="text-cyan-300" /> Sign in to download</div>
      <p className="text-xs text-slate-400 mt-1">Create a free account to download this document in Word and PDF.</p>
      <Link to="/login" data-testid="td-login" className="btn-primary w-full justify-center mt-3">Sign in / Create account</Link>
    </div>
  );
  if (missing.length) return (
    <div data-testid="td-gate-missing">
      <div className="font-display font-bold flex items-center gap-2 text-amber-300"><WarningCircle size={18} /> Add these details to download</div>
      <ul className="mt-2 space-y-1 text-xs">{missing.map((m) => (
        <li key={m.scope + m.key}>
          <button type="button" data-testid={`td-missing-link-${m.key}`} onClick={() => goToField?.(m)}
            className="text-left text-cyan-300 underline underline-offset-2 decoration-cyan-400/40 hover:text-cyan-200 hover:decoration-cyan-300 transition-colors flex items-start gap-1.5">
            <ArrowSquareOut size={13} weight="bold" className="mt-0.5 shrink-0 opacity-70" />{m.label}
          </button>
        </li>
      ))}</ul>
      <p className="text-[11px] text-slate-500 mt-2">Tap any field above and we will take you straight to it.</p>
      {warnList}
    </div>
  );
  const canGet = a.unlocked || a.freeAvailable;
  if (canGet && ask) return (
    <div data-testid="td-confirm">
      <div className="font-display font-bold flex items-center gap-2 text-amber-300"><WarningCircle size={18} /> Mandatory at customs level</div>
      <p className="text-xs text-slate-300 mt-2">These fields are mandatory at customs level and are not filled:</p>
      <ul className="mt-1.5 text-xs text-amber-200 list-disc pl-4 space-y-0.5">{warns.map((m) => <li key={m.key}>{m.label} ({m.mode === "remove" ? "removed" : "kept blank"})</li>)}</ul>
      <p className="text-xs text-slate-300 mt-2">Do you still wish to download the {TITLES[docKey].toLowerCase()}?</p>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button data-testid="td-confirm-yes" onClick={() => { const f = ask; setAsk(""); get(f); }} className="btn-primary justify-center !py-2.5 text-sm">Yes, download</button>
        <button data-testid="td-confirm-no" onClick={() => { setAsk(""); goToField?.(warns[0]); }} className="btn-ghost justify-center !py-2.5 text-sm">No, fill them</button>
      </div>
    </div>
  );
  if (canGet) return (
    <div data-testid="td-gate-download">
      <div className="font-display font-bold">{a.unlocked ? "Ready to download" : "Your first quotation is free"}</div>
      <p className="text-xs text-slate-400 mt-1">Word lets you edit before sending. PDF is ready to send as it is.</p>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button data-testid="td-download-pdf" disabled={!!busy} onClick={() => start("pdf")} className="btn-primary justify-center !py-2.5 text-sm disabled:opacity-50">{busy === "pdf" ? <CircleNotch size={15} className="animate-spin" /> : <FilePdf size={16} weight="bold" />} PDF</button>
        <button data-testid="td-download-docx" disabled={!!busy} onClick={() => start("docx")} className="btn-ghost justify-center !py-2.5 text-sm disabled:opacity-50">{busy === "docx" ? <CircleNotch size={15} className="animate-spin" /> : <FileDoc size={16} weight="bold" />} Word</button>
      </div>
      {warnList}
    </div>
  );
  if (docKey === "quotation") return (
    <div data-testid="td-gate-pay">
      <div className="font-display font-bold flex items-center gap-2"><LockKey size={18} className="text-cyan-300" /> Download this quotation</div>
      <p className="text-xs text-slate-400 mt-1">One payment unlocks both Word and PDF for this deal. You can download again after edits.</p>
      <button data-testid="td-pay-quotation" onClick={() => pay("download")} className="btn-primary w-full justify-center mt-3">Pay {sym}{a.price} and download</button>
      <div className="text-[11px] text-slate-500 mt-3 mb-2">Or get every quotation, proforma invoice, commercial invoice and packing list with a plan:</div>
      <Plans region={region} pay={pay} />
    </div>
  );
  return (
    <div data-testid="td-gate-plan">
      <div className="font-display font-bold flex items-center gap-2"><CrownSimple size={18} className="text-cyan-300" /> Included in the monthly plan</div>
      <p className="text-xs text-slate-400 mt-1 mb-3">A plan gives you unlimited quotations, proforma invoices, commercial invoices and packing lists in Word and PDF.</p>
      <Plans region={region} pay={pay} />
      {warnList}
    </div>
  );
}

export function DocPreviewModal({ docKey, cur, state, region, hdr, reload, close, pay, onDownloaded, goToField }) {
  const [pages, setPages] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setPages(null); setErr(false);
    api.get(`/trade-docs/${cur.id}/preview`, { params: { type: docKey }, ...hdr(), timeout: 60000 })
      .then(({ data }) => setPages(data.pages || [])).catch(() => setErr(true));
  }, [docKey, cur.id]); // eslint-disable-line

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm overflow-y-auto p-3 sm:p-6" onClick={close}>
      <div className="glass-strong rounded-3xl max-w-5xl mx-auto p-4 sm:p-6" onClick={(e) => e.stopPropagation()} data-testid="td-preview-modal">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">Preview</div>
            <div className="font-display font-extrabold text-xl" data-testid="td-preview-title">{TITLES[docKey]}</div>
          </div>
          <button onClick={close} data-testid="td-preview-close" aria-label="Close preview" className="w-9 h-9 rounded-xl glass flex items-center justify-center hover:border-cyan-400/40"><X size={16} /></button>
        </div>
        <div className="grid lg:grid-cols-[1fr_300px] gap-4 mt-4">
          <div className="rounded-2xl bg-slate-200/95 p-2 sm:p-3 max-h-[75vh] overflow-y-auto select-none" onContextMenu={(e) => e.preventDefault()} data-testid="td-preview-pages">
            {!pages && !err && <div className="h-80 flex items-center justify-center text-slate-600 text-sm gap-2"><CircleNotch size={18} className="animate-spin" /> Preparing your {TITLES[docKey].toLowerCase()}…</div>}
            {err && <div className="h-80 flex items-center justify-center text-slate-600 text-sm">Could not build the preview. Please try again.</div>}
            {(pages || []).map((src, i) => <img key={i} src={src} alt={`${TITLES[docKey]} page ${i + 1}`} draggable={false} className="w-full rounded shadow-lg mb-3 last:mb-0 pointer-events-none" data-testid={`td-preview-page-${i}`} />)}
          </div>
          <div className="glass rounded-2xl p-4 h-fit lg:sticky lg:top-4">
            <Actions docKey={docKey} cur={cur} state={state} region={region} hdr={hdr} reload={reload} pay={pay} onDownloaded={onDownloaded} goToField={goToField} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
