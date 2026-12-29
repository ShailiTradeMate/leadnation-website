import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { ResponsiveSelect } from "@/components/ui/responsive-select";
import { TRADE_ROLES } from "@/lib/tradeRoles";
import { ArrowRight, CircleNotch, GraduationCap } from "@phosphor-icons/react";

// Shown in the account for a verified Student/Learner: after passing the exam they can move to a business category.
export function CategoryUpgrade({ vstate, onDone }) {
  const [passed, setPassed] = useState(null), [role, setRole] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const isStudent = String(vstate?.submission?.role || vstate?.profile?.role || "").toLowerCase() === "student";
  const verified = vstate?.verification_status === "verified";
  useEffect(() => {
    if (isStudent && verified) api.get("/academy/me").then((r) => setPassed(!!r.data.passed)).catch(() => setPassed(false));
  }, [isStudent, verified]);
  if (!isStudent || !verified || passed === null) return null;

  const upgrade = async () => {
    setBusy(true); setErr("");
    try { await api.post("/verify/upgrade-category", { role }); onDone(); }
    catch (x) { setErr(x.response?.data?.detail || "Could not change your category. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <div className="mt-4 glass-strong rounded-2xl p-4 sm:p-5 border border-cyan-400/20" data-testid="account-category-upgrade">
      <div className="flex items-start gap-3">
        <GraduationCap size={24} weight="duotone" className="text-cyan-300 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm">Upgrade your account category</div>
          {passed ? (
            <>
              <p className="text-xs text-slate-400 mt-1">You passed the Import Export exam. Choose your business category; our team will review it and then list you with other verified members.</p>
              <div className="flex gap-2 flex-wrap mt-3">
                <ResponsiveSelect data-testid="account-upgrade-role" value={role} onChange={(e) => setRole(e.target.value)}
                  className="flex-1 min-w-[200px] bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm outline-none">
                  <option value="">Select new category…</option>
                  {TRADE_ROLES.filter(([v]) => v !== "student").map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </ResponsiveSelect>
                <button type="button" data-testid="account-upgrade-submit" disabled={!role || busy} onClick={upgrade} className="btn-primary !py-2 !text-sm disabled:opacity-50">
                  {busy ? <CircleNotch size={14} className="animate-spin" /> : <ArrowRight size={14} weight="bold" />} Upgrade
                </button>
              </div>
              {err && <p className="text-xs text-rose-300 mt-2" role="alert">{err}</p>}
            </>
          ) : (
            <p className="text-xs text-slate-400 mt-1" data-testid="account-upgrade-locked">Pass the Import Export exam to change from Student/Learner to a business category. <Link to="/academy" className="text-cyan-300 hover:text-cyan-200">Go to the Academy</Link></p>
          )}
        </div>
      </div>
    </div>
  );
}
