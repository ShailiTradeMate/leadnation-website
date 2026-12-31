import React, { useState } from "react";
import { adminApi } from "@/lib/admin";
import { CalendarCheck } from "@phosphor-icons/react";

export function BatchDates({ batch, reload }) {
  const [ist, setIst] = useState(batch?.ist || ""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const save = async (value) => {
    setBusy(true); setMsg("");
    try {
      await adminApi.put("/academy/admin/batch", { ist: value });
      setIst(value); setMsg(value ? "Saved. The course stays frozen until this time." : "Date removed. The course is open now.");
      await reload();
    } catch (e) { setMsg(e?.response?.data?.detail || "Could not save the date."); }
    setBusy(false);
  };
  return (
    <div className="mt-4 rounded-2xl border border-cyan-400/25 bg-white/[0.03] p-4" data-testid="admin-academy-dates">
      <div className="flex items-center gap-2 text-sm font-semibold"><CalendarCheck size={18} weight="duotone" className="text-cyan-300" /> Dates</div>
      <div className="mt-3 flex items-end gap-3 flex-wrap">
        <label className="text-xs text-slate-400">Course start date for the batch (IST)
          <input type="datetime-local" value={ist} onChange={(e) => setIst(e.target.value)} data-testid="admin-academy-batch-date"
            className="block mt-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/40 [color-scheme:dark]" />
        </label>
        <button type="button" disabled={busy || !ist} onClick={() => save(ist)} data-testid="admin-academy-batch-save" className="btn-primary !py-2 !px-4 text-sm">Save date</button>
        {batch?.startsAt && <button type="button" disabled={busy} onClick={() => save("")} data-testid="admin-academy-batch-clear" className="btn-ghost !py-2 !px-4 text-sm">Remove date</button>}
        <div className="ml-auto rounded-xl bg-white/5 border border-white/10 px-4 py-2">
          <div className="text-[10px] text-slate-400">Users enrolled (active paid plans)</div>
          <div className="text-lg font-semibold text-white" data-testid="admin-academy-enrolled">{batch?.enrolled ?? 0}</div>
        </div>
      </div>
      <p className="text-[11px] text-slate-500 mt-2" data-testid="admin-academy-batch-status">
        {!batch?.startsAt ? "No start date set: the course is open to enrolled users." : batch.open ? "The batch has started: the course is open to enrolled users." : "The course is frozen for all learners until the start time. Admins can still open it. Enrolled users get an email when it opens, with you in CC."}
        {msg && <span className="text-cyan-200"> {msg}</span>}
      </p>
    </div>
  );
}
