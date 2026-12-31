import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { useProject } from "@/lib/ProjectContext";
import { ArrowRight, CircleNotch } from "@phosphor-icons/react";

const tzIndia = () => {
  try { return /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || ""); } catch (_) { return false; }
};

// India: pick monthly or annual and pay straight away. Other countries: the international pricing page.
export function AvailService({ country }) {
  const P = useProject();
  const nav = useNavigate();
  const india = country ? /^(india|in)$/i.test(country.trim()) : tzIndia();
  const [plans, setPlans] = useState([]), [open, setOpen] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState("");

  useEffect(() => {
    if (!india) return;
    api.get("/pricing/config", { params: { region: "IN" } })
      .then((r) => setPlans(r.data.plans.filter((p) => ["monthly", "annual"].includes(p.key)))).catch(() => {});
  }, [india]);

  const pay = async (kind) => {
    setBusy(kind); setErr("");
    try {
      const ok = await startCheckout({ kind, region: "IN", headers: { "X-Trade-Session": P?.session } });
      if (!ok) setBusy("");
    } catch (_) { setBusy(""); setErr("The payment page could not open. Please try again."); }
  };

  return (
    <div className="mt-4" data-testid="verify-avail-service">
      <button type="button" data-testid="verify-avail-btn" className="btn-primary" onClick={() => (india ? setOpen(true) : nav("/pricing"))}>
        Avail Vametra Service <ArrowRight size={16} weight="bold" />
      </button>
      {open && (
        <div className="mt-3 flex gap-3 justify-center flex-wrap" data-testid="verify-avail-plans">
          {(plans.length ? plans : [{ key: "monthly", label: "Monthly" }, { key: "annual", label: "Annual" }]).map((p) => (
            <button key={p.key} type="button" disabled={!!busy} data-testid={`verify-avail-${p.key}`} onClick={() => pay(p.key)}
              className="rounded-2xl border border-cyan-400/40 bg-white/5 hover:bg-cyan-500/10 px-5 py-3 text-left transition-colors">
              <span className="block text-xs text-slate-400">{p.key === "monthly" ? "Monthly" : "Annual"}</span>
              <span className="block font-display font-bold text-lg text-white">
                {busy === p.key ? <CircleNotch size={18} className="animate-spin" /> : p.amount != null ? `${p.symbol}${Number(p.amount).toLocaleString("en-IN")}` : p.label}
              </span>
            </button>
          ))}
        </div>
      )}
      {err && <div className="text-xs text-rose-300 mt-2" data-testid="verify-avail-error">{err}</div>}
    </div>
  );
}
