import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { useProject } from "@/lib/ProjectContext";
import { ArrowRight, CircleNotch } from "@phosphor-icons/react";

export const istDate = (iso) => (iso ? `${new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })} IST` : "");

const region = () => {
  try { return /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "") ? "IN" : "INTL"; } catch (_) { return "INTL"; }
};

export function EnrollBox({ batch, me, isAuthed, onStart }) {
  const P = useProject();
  const nav = useNavigate();
  const [plan, setPlan] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const access = !!me?.access;
  const starts = batch?.startsAt && !batch.open ? istDate(batch.startsAt) : "";

  useEffect(() => {
    api.get("/pricing/config", { params: { region: region() } }).then((r) => setPlan(r.data.plans.find((p) => p.key === "monthly"))).catch(() => {});
  }, []);
  const price = plan ? `${plan.symbol}${Number(plan.amount).toLocaleString()}/-` : "";

  const enroll = async () => {
    if (!isAuthed) { nav("/login"); return; }
    setBusy(true); setErr("");
    try {
      const ok = await startCheckout({ kind: "monthly", region: region(), headers: { "X-Trade-Session": P?.session } });
      if (!ok) setBusy(false);
    } catch (_) { setBusy(false); setErr("The payment page could not open. Please try again."); }
  };

  return (
    <div className="mt-8 glass-strong rounded-3xl p-6 sm:p-8 flex items-center gap-5 flex-wrap border border-cyan-400/30" data-testid="academy-enroll-box">
      <div className="flex-1 min-w-[240px]">
        <div className="text-[11px] font-mono-display tracking-[0.25em] uppercase text-cyan-300">{starts ? `Batch starts ${starts}` : "Enrolment open"}</div>
        <div className="font-display font-bold text-lg mt-1" data-testid="academy-enroll-text">
          {access
            ? (me.frozen ? `You are enrolled. The course opens on ${starts}.` : "You are enrolled: the full course, exam and certificate are open for you.")
            : `Enroll${price ? ` for ${price}` : ""} and get the course, exam and certificate with every Vametra AI feature in the plan.`}
        </div>
        {err && <div className="text-xs text-rose-300 mt-2" data-testid="academy-enroll-error">{err}</div>}
      </div>
      {access
        ? !me.frozen && <button type="button" data-testid="academy-details-start" onClick={onStart} className="btn-primary">Start learning <ArrowRight size={16} weight="bold" /></button>
        : (
          <button type="button" data-testid="academy-enroll-btn" onClick={enroll} disabled={busy} className="btn-primary text-left">
            {busy ? <CircleNotch size={16} className="animate-spin" /> : null}
            <span>Enroll now{starts && <span className="block text-[11px] font-normal opacity-90">Starts {starts}</span>}</span>
            <ArrowRight size={16} weight="bold" />
          </button>
        )}
    </div>
  );
}
