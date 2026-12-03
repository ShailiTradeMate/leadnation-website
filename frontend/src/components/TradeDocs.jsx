import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { startCheckout } from "@/lib/checkout";
import { downloadDoc, DOC_PENDING_KEY } from "@/lib/tradeDocs";
import { ResponsiveSelect } from "@/components/ui/responsive-select";
import {
  FileText, Handshake, Receipt, Anchor, Eye, CircleNotch, CheckCircle, WarningCircle, CaretDown,
  FloppyDisk, UploadSimple, Buildings, UserCircle, Package, Boat, Scroll, Hash, Cube,
} from "@phosphor-icons/react";
import { DocPreviewModal } from "@/components/TradeDocPreview";
import { BuyerMessage } from "@/components/TradeDocMessage";
import { ExtraItems } from "@/components/TradeDocItems";

import { Field, InfoTip, HELP, inputCls } from "@/components/TradeDocField";

export const DOCS = [
  { key: "quotation", title: "Quotation", icon: Handshake, stage: "Win the enquiry",
    pitch: "Your price on your letterhead, with EXW / FOB / CFR / CIF options, validity, payment terms and the buyer's import duty." },
  { key: "proforma", title: "Proforma Invoice", icon: Receipt, stage: "Lock the order",
    pitch: "The document your buyer needs to send the advance or open the L/C, with your bank details and shipment terms." },
  { key: "commercial", title: "Commercial Invoice", icon: Anchor, stage: "Ship and get paid",
    pitch: "Customs-ready invoice with IEC, GSTIN, export declaration, HS code, packages and weights." },
  { key: "packing", title: "Packing List", icon: Cube, stage: "Clear customs",
    pitch: "Goes with the commercial invoice: marks, packages, net and gross weight, dimensions, container and seal number. No prices." },
];

// [key, label, options] — options: { area, india, opt }
const GROUPS = [
  { id: "company", title: "Your company", note: "Saved once, used on every deal", icon: Buildings, scope: "company", fields: [
    ["name", "Company name"], ["tagline", "What you make / export"],
    ["address", "Full address (street, city, state, PIN)", { area: true }],
    ["phone", "Phone / WhatsApp"], ["email", "Email"], ["website", "Website"],
    ["certifications", "Certifications (ISO, FSSAI, APEDA, BIS...)"],
    ["iec", "IEC number", { india: true }], ["gstin", "GSTIN", { india: true }],
    ["adCode", "AD code (from your bank)", { india: true, opt: true }], ["lutArn", "LUT ARN number", { india: true, opt: true }],
    ["bankName", "Bank name"], ["bankBranch", "Bank branch"], ["accountName", "Account holder name"],
    ["accountNo", "Account number"], ["swift", "SWIFT code", { opt: true }], ["ifsc", "IFSC", { india: true }],
    ["signatory", "Authorised signatory"], ["designation", "Designation"],
  ] },
  { id: "buyer", title: "Buyer", icon: UserCircle, scope: "details", fields: [
    ["buyerCompany", "Buyer company name"], ["buyerContact", "Contact person"],
    ["buyerAddress", "Buyer address (street, city)", { area: true }],
    ["buyerPhone", "Buyer phone / WhatsApp"], ["buyerEmail", "Buyer email"],
    ["consignee", "Consignee, if different from buyer", { area: true }],
    ["notify", "Notify party, if any", { area: true }],
  ] },
  { id: "product", title: "Product & packing", icon: Package, scope: "details", fields: [
    ["description", "Description of goods"], ["grade", "Grade / size"],
    ["spec", "Specification / technical details", { area: true }], ["packing", "Packing", { area: true }],
    ["hs8", "HS code (8-digit ITC-HS for India)"], ["unitPrice", "Quoted price per unit (leave blank to use your costing)"],
    ["packages", "Number & kind of packages"], ["marks", "Marks & numbers"],
    ["netWeight", "Net weight"], ["grossWeight", "Gross weight"],
    ["dimensions", "Package dimensions (L x W x H)"], ["volumeCbm", "Total volume (CBM)"],
  ] },
  { id: "shipment", title: "Shipment", icon: Boat, scope: "details", fields: [
    ["portLoading", "Port of loading"], ["portDischarge", "Port of discharge"],
    ["finalDestination", "Final destination"], ["preCarriage", "Pre-carriage by"],
    ["placeReceipt", "Place of receipt by pre-carrier"], ["vessel", "Vessel / flight no."],
    ["containerNo", "Container no."], ["sealNo", "Seal no."],
    ["awbNo", "AWB / BL number", { opt: true }], ["originState", "State of origin", { india: true }],
    ["originDistrict", "District of origin", { india: true }],
  ] },
  { id: "terms", title: "Terms", icon: Scroll, scope: "details", fields: [
    ["paymentTerms", "Payment terms", { area: true }], ["leadTime", "Delivery / lead time", { area: true }],
    ["validityDays", "Offer valid for (days)"], ["tolerance", "Quantity / value tolerance (%)"],
    ["partial", "Partial shipment"], ["transshipment", "Transshipment"],
    ["samplePolicy", "Samples", { area: true }], ["inspection", "Inspection", { area: true }],
    ["notes", "Any other term or note", { area: true }],
  ] },
  { id: "refs", title: "Numbers & references", icon: Hash, scope: "details", fields: [
    ["quotationNo", "Quotation no."], ["piNo", "Proforma invoice no."],
    ["invoiceNo", "Commercial invoice no. (your own series, max 16 characters)"], ["packingListNo", "Packing list no."],
    ["docDate", "Document date"],
    ["buyerOrderNo", "Buyer's order no."], ["buyerOrderDate", "Buyer's order date"],
    ["exporterRef", "Exporter's reference"], ["otherRef", "Other reference"],
    ["irn", "E-invoice IRN (only if e-invoicing applies to you)", { india: true }],
  ] },
];
const TOGGLES = [
  ["showOptions", "Show EXW / FOB / CFR / CIF price options on the quotation"],
  ["showDutyNote", "Show the buyer's indicative import duty on the quotation"],
  ["claimRodtep", "Add the RoDTEP claim declaration on the commercial invoice", true],
];

function Group({ g, open, toggle, data, onChange, needKeys, warnKeys, isIndia, children }) {
  const fields = g.fields.filter((f) => !f[2]?.india || isIndia);
  const needed = fields.filter((f) => needKeys.has(`${g.scope}:${f[0]}`)).length;
  return (
    <div className="glass rounded-2xl overflow-hidden" data-testid={`td-group-${g.id}`}>
      <button type="button" onClick={toggle} data-testid={`td-group-toggle-${g.id}`} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/5 transition-colors">
        <g.icon size={18} weight="duotone" className="text-cyan-300" />
        <span className="font-display font-semibold text-sm">{g.title}</span>
        {g.note && <span className="text-[11px] text-slate-500 hidden sm:inline">{g.note}</span>}
        <span className="ml-auto flex items-center gap-2">
          {needed > 0
            ? <span className="text-[11px] text-amber-300 border border-amber-400/30 rounded-full px-2 py-0.5">{needed} needed</span>
            : <CheckCircle size={16} weight="fill" className="text-emerald-400" />}
          <CaretDown size={14} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 grid sm:grid-cols-2 gap-3">
          {children}
          {fields.map((f) => <Field key={f[0]} f={f} data={data} onChange={onChange} need={needKeys.has(`${g.scope}:${f[0]}`)} warn={warnKeys.has(`${g.scope}:${f[0]}`)} />)}
        </div>
      )}
    </div>
  );
}

function DocCard({ doc, i, state, region, onOpen }) {
  const acc = state?.access?.[doc.key] || {};
  const missing = state?.missing?.[doc.key]?.length || 0;
  const sym = region === "IN" ? "\u20b9" : "$";
  const badge = doc.key === "quotation"
    ? (acc.unlocked ? "Unlocked" : acc.freeAvailable ? "First one free" : `${sym}${acc.price ?? (region === "IN" ? 25 : 1)} per quotation`)
    : (acc.unlocked ? "Included in your plan" : "Monthly or annual plan");
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: i * 0.08 }}
      whileHover={{ y: -4 }} data-testid={`td-card-${doc.key}`}
      className="relative glass rounded-2xl p-4 border border-white/10 hover:border-cyan-400/40 transition-colors flex flex-col">
      <div className="flex items-center justify-between">
        <span className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center"><doc.icon size={20} weight="duotone" className="text-cyan-300" /></span>
        <span className="text-[10px] font-mono-display uppercase tracking-widest text-slate-400">Step {i + 1} · {doc.stage}</span>
      </div>
      <div className="font-display font-bold text-lg mt-3">{doc.title}</div>
      <p className="text-xs text-slate-400 mt-1 leading-relaxed flex-1">{doc.pitch}</p>
      <div className="flex items-center gap-2 mt-3 flex-wrap">
        <span data-testid={`td-badge-${doc.key}`} className={`text-[11px] rounded-full px-2 py-0.5 border ${acc.unlocked || acc.freeAvailable ? "text-emerald-300 border-emerald-400/30" : "text-cyan-200 border-cyan-400/30"}`}>{badge}</span>
        <span data-testid={`td-ready-${doc.key}`} className={`text-[11px] flex items-center gap-1 ${missing ? "text-amber-300" : "text-emerald-300"}`}>
          {missing ? <><WarningCircle size={13} /> {missing} detail{missing > 1 ? "s" : ""} needed</> : <><CheckCircle size={13} weight="fill" /> Ready</>}
        </span>
      </div>
      <button data-testid={`td-open-${doc.key}`} onClick={() => onOpen(doc.key)} className="btn-primary w-full justify-center mt-3 !py-2.5 text-sm">
        <Eye size={15} weight="bold" /> Preview · Word &amp; PDF
      </button>
    </motion.div>
  );
}

export function TradeDocs({ P, cur, onDownloaded, initialGroup = "", goCosting }) {
  const { isAuthed } = useAuth();
  const region = cur.transactionCurrency === "INR" || cur.exporter === "356" ? "IN" : "INTL";
  const hdr = useCallback(() => ({ headers: { "X-Trade-Session": P.session } }), [P.session]);
  const [state, setState] = useState(null);
  const [company, setCompany] = useState({});
  const [details, setDetails] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openGroup, setOpenGroup] = useState(initialGroup);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);
  const quoteAt = cur.lastQuote?.generatedAt;

  const load = useCallback(async (keepForm) => {
    try {
      const { data } = await api.get(`/trade-docs/${cur.id}`, { params: { region }, ...hdr() });
      setState(data);
      if (!keepForm) { setCompany(data.company); setDetails(data.details); setDirty(false); }
      return data;
    } catch (_) { return null; }
  }, [cur.id, region, hdr]);
  useEffect(() => { load(false); }, [load, isAuthed]);
  useEffect(() => { if (quoteAt) load(true); }, [quoteAt, cur.incoterm]); // eslint-disable-line

  const save = async () => {
    setSaving(true);
    try {
      await Promise.all([api.put("/trade-docs/company", { data: company }, hdr()), api.put(`/trade-docs/${cur.id}/details`, { data: details }, hdr())]);
      const data = await load(false);
      toast.success("Details saved");
      return data;
    } catch (_) { toast.error("Could not save. Please try again."); return null; }
    finally { setSaving(false); }
  };
  const open = async (key) => { if (dirty) await save(); setPreview(key); };
  const goToField = (m) => {
    const g = GROUPS.find((gr) => gr.scope === m.scope && gr.fields.some((f) => f[0] === m.key));
    setPreview(null);
    if (m.scope === "costing") { goCosting?.(); return; }
    if (m.scope === "items") setOpenGroup("product"); else if (g) setOpenGroup(g.id);
    setTimeout(() => {
      const el = document.querySelector(`[data-testid="td-${m.scope === "items" ? "item" : "field"}-${m.key}"]`);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); }
    }, 150);
  };
  const setC = (k, v) => { setCompany((c) => ({ ...c, [k]: v })); setDirty(true); };
  const setD = (k, v) => { setDetails((d) => ({ ...d, [k]: v })); setDirty(true); };
  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 1024 * 1024) { toast.error("Use a PNG or JPG logo under 1 MB."); return; }
    const fd = new FormData(); fd.append("file", file);
    try { const { data } = await api.post("/storage/upload", fd); setC("logoFileId", data.id); toast.success("Logo added. Save details to use it."); }
    catch (_) { toast.error("Logo upload failed."); }
  };

  const needKeys = new Set(Object.values(state?.missing || {}).flat().map((m) => `${m.scope}:${m.key}`));
  const warnKeys = new Set(Object.values(state?.warnings || {}).flat().map((m) => `${m.scope}:${m.key}`));
  const isIndia = !!state?.isIndia;

  return (
    <div className="glass-strong rounded-3xl p-5 border border-cyan-400/25" data-testid="trade-docs">
      <div className="text-xs font-mono-display tracking-[0.2em] uppercase text-cyan-300 flex items-center gap-2"><FileText size={14} weight="duotone" /> Client documents</div>
      <h2 className="font-display font-extrabold text-2xl sm:text-3xl mt-2 leading-tight">Send documents that <span className="gradient-text">close the deal.</span></h2>
      <p className="text-sm text-slate-400 mt-1">Built from your costing. Fill your details, then preview and download in Word and PDF.</p>

      {!cur.lastQuote && <div className="text-xs text-amber-300/90 mt-3" data-testid="td-need-costing">Complete your costing first so the documents carry your price.</div>}

      <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="font-display font-bold text-base">Details that go on your documents</div>
          <div className="text-xs text-slate-500">Amber fields are needed before you can download. Everything else is optional. Tap the (i) next to any field to see what it is for.</div>
        </div>
        <button data-testid="td-save" onClick={save} disabled={!dirty || saving} className="btn-ghost !py-2 text-sm disabled:opacity-40">
          {saving ? <CircleNotch size={15} className="animate-spin" /> : <FloppyDisk size={15} weight="bold" />} {dirty ? "Save details" : "Saved"}
        </button>
      </div>

      <div className="space-y-2 mt-3">
        {GROUPS.map((g) => (
          <Group key={g.id} g={g} open={openGroup === g.id} toggle={() => setOpenGroup(openGroup === g.id ? "" : g.id)}
            data={g.scope === "company" ? company : details} onChange={g.scope === "company" ? setC : setD} needKeys={needKeys} warnKeys={warnKeys} isIndia={isIndia}>
            {g.id === "company" && (
              <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={uploadLogo} data-testid="td-logo-input" />
                <button type="button" data-testid="td-logo-btn" onClick={() => fileRef.current?.click()} className="btn-ghost !py-2 text-xs"><UploadSimple size={14} weight="bold" /> {company.logoFileId ? "Change logo" : "Add your logo"}</button>
                {company.logoFileId && <img src={`${process.env.REACT_APP_BACKEND_URL}/api/storage/file/${company.logoFileId}`} alt="Company logo" className="h-9 rounded bg-white p-1" data-testid="td-logo-img" />}
                {isIndia && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-400 ml-auto"><span className="inline-flex items-center">GST on exports<InfoTip text={HELP.gstMode} testid="td-info-gstMode" /></span>
                    <ResponsiveSelect data-testid="td-field-gstMode" className={`${inputCls} !w-auto`} value={company.gstMode || "LUT"} onChange={(e) => setC("gstMode", e.target.value)}>
                      <option value="LUT">Under LUT, without IGST</option>
                      <option value="IGST">On payment of IGST</option>
                    </ResponsiveSelect>
                  </label>
                )}
              </div>
            )}
            {g.id === "product" && <div className="sm:col-span-2 order-last"><div className="grid"><ExtraItems items={details.items || []} onChange={(v) => setD("items", v)} needKeys={needKeys} /></div></div>}
            {g.id === "terms" && (
              <div className="sm:col-span-2 space-y-2">
                {TOGGLES.filter((t) => !t[2] || isIndia).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input type="checkbox" data-testid={`td-toggle-${k}`} checked={!!details[k]} onChange={(e) => setD(k, e.target.checked)} className="accent-cyan-400 w-4 h-4" /> {label}
                  </label>
                ))}
              </div>
            )}
          </Group>
        ))}
      </div>

      <div className="mt-6 font-display font-bold text-base" data-testid="td-cards-heading">Preview and download your documents</div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3 mt-3">
        {DOCS.map((d, i) => <DocCard key={d.key} doc={d} i={i} state={state} region={region} onOpen={open} />)}
      </div>

      {state?.cover && <BuyerMessage text={state.cover} details={details} />}

      <p className="text-[11px] text-slate-500 mt-4" data-testid="td-disclaimer">
        Formats follow current Indian export practice (GST Rule 46, Incoterms® 2020). Have your CHA or CA check the commercial invoice before filing.
        {isIndia ? " If e-invoicing applies to you, generate the IRN on the GST portal and add it under Numbers & references." : ""}
        {!isAuthed && <> <Link to="/login" className="text-cyan-300 underline underline-offset-2">Sign in</Link> to download.</>}
      </p>

      {preview && (
        <DocPreviewModal docKey={preview} cur={cur} state={state} region={region} hdr={hdr}
          reload={() => load(true)} close={() => setPreview(null)} onDownloaded={onDownloaded} goToField={goToField}
          pay={async (kind) => {
            if (kind === "download") localStorage.setItem(DOC_PENDING_KEY, JSON.stringify({ pid: cur.id, type: "quotation" }));
            await startCheckout({ kind, region, projectId: cur.id, headers: hdr().headers });
          }} />
      )}
    </div>
  );
}
