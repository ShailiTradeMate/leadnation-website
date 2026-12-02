import React, { useEffect, useState } from "react";
import { Modal, Banner, input } from "./Modal";
import { adminOps, errText } from "@/lib/adminOps";
import { WhatsappLogo, EnvelopeSimple, SealCheck } from "@phosphor-icons/react";

export default function NudgeModal({ u, onClose, onDone }) {
  const [data, setData] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [tab, setTab] = useState("whatsapp");

  const load = async (n) => {
    try { setData(await adminOps.nudgePreview(u.uid, n)); }
    catch (e) { setErr(errText(e, "Could not build the nudge preview.")); }
  };
  useEffect(() => { load(""); /* eslint-disable-next-line */ }, []);
  useEffect(() => {
    const t = setTimeout(() => load(note), 400);
    return () => clearTimeout(t); /* eslint-disable-next-line */
  }, [note]);

  const send = async (channel) => {
    setBusy(channel); setErr(""); setOk("");
    try {
      const res = await adminOps.sendNudge(u.uid, { channel, note: note || null });
      if (channel !== "email" && res.whatsapp?.link) window.open(res.whatsapp.link, "_blank", "noopener");
      setOk(channel === "whatsapp" ? "WhatsApp opened — tap send there. Nudge logged."
        : channel === "email" ? "Nudge email sent (admin in CC)."
        : "Nudge email sent and WhatsApp opened — tap send there.");
      await load(note);
      onDone && onDone();
    } catch (e) { setErr(errText(e, "Could not send the nudge.")); }
    finally { setBusy(""); }
  };

  const c = data?.customer || {};
  const waText = data?.whatsapp?.text || "";
  const noWa = !data?.whatsapp?.link;
  const noEmail = !data?.email?.to;

  return (
    <Modal wide testid="nudge-modal" kicker="Verified Buyer nudge" onClose={onClose}
      title={`Nudge ${u.name || u.email || "customer"} to get verified`}>
      <Banner testid="nudge-error">{err}</Banner>
      <Banner kind="ok" testid="nudge-ok">{ok}</Banner>

      <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10" data-testid="nudge-customer-id">ID {c.customerId || "—"}</span>
        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10" data-testid="nudge-email-to">{c.email || "no email"}</span>
        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10" data-testid="nudge-phone">{c.phone || "no mobile"}</span>
        <span className="px-2.5 py-1 rounded-lg bg-cyan-400/10 border border-cyan-400/30 text-cyan-200 flex items-center gap-1">
          <SealCheck size={12} /> {(c.status || "not_applied").replace(/_/g, " ")}
        </span>
      </div>

      <div className="mt-4">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Add a personal line (optional)</span>
        <textarea data-testid="nudge-note" rows={2} className={`${input} mt-1`} value={note}
          placeholder="e.g. Great speaking with you on WhatsApp — here's the verification link."
          onChange={(e) => setNote(e.target.value)} />
      </div>

      <div className="mt-5 flex gap-2">
        {["whatsapp", "email"].map((t) => (
          <button key={t} data-testid={`nudge-tab-${t}`} onClick={() => setTab(t)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${tab === t
              ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
              : "border-white/10 bg-white/5 text-slate-300"}`}>
            {t === "whatsapp" ? "WhatsApp message" : "Email preview"}
          </button>
        ))}
      </div>

      {tab === "whatsapp" ? (
        <pre data-testid="nudge-wa-preview"
          className="mt-3 text-xs text-slate-200 bg-white/[0.03] border border-white/10 rounded-xl p-4 whitespace-pre-wrap max-h-64 overflow-auto">
          {waText || "Building message…"}
        </pre>
      ) : (
        <iframe data-testid="nudge-email-preview" title="Nudge email preview" srcDoc={data?.email?.html || ""}
          className="mt-3 w-full h-64 rounded-xl border border-white/10 bg-black/40" />
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <button data-testid="nudge-send-both" disabled={!!busy || noEmail || noWa} onClick={() => send("both")}
          className="btn-primary !py-2 text-xs disabled:opacity-50">
          {busy === "both" ? "Sending…" : "Send email + WhatsApp"}
        </button>
        <button data-testid="nudge-send-email" disabled={!!busy || noEmail} onClick={() => send("email")}
          className="btn-ghost !py-2 text-xs flex items-center gap-1.5 disabled:opacity-50">
          <EnvelopeSimple size={13} /> {busy === "email" ? "Sending…" : "Email only"}
        </button>
        <button data-testid="nudge-send-whatsapp" disabled={!!busy || noWa} onClick={() => send("whatsapp")}
          className="btn-ghost !py-2 text-xs flex items-center gap-1.5 disabled:opacity-50">
          <WhatsappLogo size={13} /> {busy === "whatsapp" ? "Opening…" : "WhatsApp only"}
        </button>
      </div>
      <div className="mt-2 text-[11px] text-slate-500">
        admin@vametra.com is kept in copy on the email. WhatsApp opens with the message pre-filled — tap send there.
      </div>

      {!!data?.history?.length && (
        <div className="mt-5" data-testid="nudge-history">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Nudges already sent</div>
          <div className="space-y-1.5 max-h-40 overflow-auto">
            {data.history.map((h) => (
              <div key={h.id || h.at} className="text-xs text-slate-300 bg-white/[0.03] rounded-lg px-3 py-2">
                <span className="text-cyan-300 uppercase text-[10px] mr-2">{h.channel}</span>
                by {h.by} — {String(h.at || "").slice(0, 16).replace("T", " ")}
                {h.note ? <span className="text-slate-400"> · “{h.note}”</span> : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
