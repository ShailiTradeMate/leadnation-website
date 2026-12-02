import React, { useEffect, useState, useCallback } from "react";
import { adminApi } from "@/lib/admin";
import { FileText, Buildings, MagnifyingGlass, DownloadSimple, CircleNotch } from "@phosphor-icons/react";

const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""').replace(/\n/g, " ")}"`).join(",")).join("\n");
const save = (name, text) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); };

const CO_COLS = [["customerId", "Cust. ID"], ["accountEmail", "Account"], ["name", "Company"], ["address", "Address"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["iec", "IEC"], ["gstin", "GSTIN"], ["bankName", "Bank"], ["accountNo", "A/c"], ["certifications", "Certifications"], ["updatedAt", "Updated"]];
const DEAL_COLS = [["customerId", "Cust. ID"], ["accountEmail", "Account"], ["title", "Deal"], ["product", "Product"], ["hs", "HS"], ["route", "Route"], ["incoterm", "Term"], ["quantity", "Qty"], ["price", "Price"], ["buyerCompany", "Buyer"], ["buyerContact", "Contact"], ["buyerPhone", "Buyer phone"], ["buyerEmail", "Buyer email"], ["buyerAddress", "Buyer address"], ["portLoading", "POL"], ["portDischarge", "POD"], ["paymentTerms", "Payment"], ["downloads", "Downloads"], ["updatedAt", "Updated"]];

function Table({ cols, rows, testid }) {
  if (!rows.length) return <div className="text-sm text-slate-500 py-6 text-center">Nothing saved yet.</div>;
  return (
    <div className="overflow-x-auto" data-testid={testid}>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-slate-400">{cols.map(([k, l]) => <th key={k} className="px-2 py-2 font-medium whitespace-nowrap">{l}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="border-t border-white/5 align-top">{cols.map(([k]) => <td key={k} className="px-2 py-2 max-w-[220px] text-slate-200 break-words">{String(r[k] ?? "")}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function TradeDocsManager() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [view, setView] = useState("deals");
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setErr("");
    adminApi.get("/trade-docs/admin/records", { params: { q } }).then((r) => setData(r.data)).catch(() => setErr("Could not load document records."));
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 350); return () => clearTimeout(t); }, [load]);

  const cols = view === "deals" ? DEAL_COLS : CO_COLS;
  const rows = (view === "deals" ? data?.deals : data?.companies) || [];
  return (
    <div className="glass rounded-3xl p-5" data-testid="admin-trade-docs">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="font-display font-bold text-lg flex items-center gap-2"><FileText size={18} className="text-cyan-300" /> Client document details</div>
        <span className="text-xs text-slate-500">{data ? `${data.companies.length} companies · ${data.deals.length} deals` : ""}</span>
        <div className="ml-auto flex items-center gap-2 glass rounded-xl px-3 py-2">
          <MagnifyingGlass size={14} className="text-slate-400" />
          <input data-testid="admin-td-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, buyer, product…" className="bg-transparent outline-none text-sm w-56" />
        </div>
        <button data-testid="admin-td-csv" disabled={!rows.length} onClick={() => save(`vametra-${view}.csv`, csv([cols.map((c) => c[1]), ...rows.map((r) => cols.map(([k]) => r[k]))]))} className="btn-ghost !py-2 text-xs disabled:opacity-40"><DownloadSimple size={14} weight="bold" /> CSV</button>
      </div>
      <div className="flex gap-2 mt-4">
        {[["deals", "Deals & buyers", FileText], ["companies", "Exporter companies", Buildings]].map(([k, l, I]) => (
          <button key={k} data-testid={`admin-td-view-${k}`} onClick={() => setView(k)} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${view === k ? "bg-cyan-500/15 text-cyan-200 border border-cyan-400/30" : "text-slate-300 hover:bg-white/5"}`}><I size={15} /> {l}</button>
        ))}
      </div>
      {err && <div className="text-sm text-rose-300 mt-4">{err}</div>}
      {!data && !err && <div className="py-8 flex justify-center text-slate-400"><CircleNotch size={20} className="animate-spin" /></div>}
      {data && <div className="mt-3"><Table cols={cols} rows={rows} testid={`admin-td-table-${view}`} /></div>}
    </div>
  );
}
