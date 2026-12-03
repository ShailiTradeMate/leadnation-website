import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { revealBuyerContact } from "@/lib/vbieApi";
import { CircleNotch, CheckCircle, LockKey, X } from "@phosphor-icons/react";

const Row = ({ label, value, testid }) => (
  <div className="flex gap-3 text-sm py-1.5 border-b border-white/5 last:border-0">
    <span className="w-32 shrink-0 text-xs text-slate-400 pt-0.5">{label}</span>
    <span className="break-words min-w-0" data-testid={testid}>{value || "Not available"}</span>
  </div>
);

// Pop-up for one buyer: shows contact to subscribers and saves the buyer on this project's documents.
export function BuyerSelectModal({ buyer, P, cur, current, onSelected, close }) {
  const [state, setState] = useState("loading");
  const [contact, setContact] = useState({});
  const [busy, setBusy] = useState(false);
  const company = buyer.display_name || buyer.legal_name;

  useEffect(() => {
    revealBuyerContact(buyer.geid)
      .then((r) => { setContact(r.contact || {}); setState("ready"); })
      .catch((e) => setState(e?.response?.status === 402 ? "locked" : e?.response?.status === 404 ? "nocontact" : "error"));
  }, [buyer.geid]);

  const select = async () => {
    setBusy(true);
    const address = [contact.address, contact.city].filter(Boolean).join(", ");
    try {
      await api.put(`/trade-docs/${cur.id}/details`, { data: {
        buyerGeid: buyer.geid, buyerCompany: company, buyerContact: contact.contact_name || "",
        buyerPhone: contact.phone || "", buyerEmail: contact.email || "", buyerAddress: address,
      } }, { headers: { "X-Trade-Session": P.session } });
      P.update({ buyer: company }, `Buyer → ${company}`);
      toast.success(`${company} added to your documents`);
      onSelected(buyer.geid);
      close();
    } catch (_) { toast.error("Could not select this buyer. Please try again."); }
    finally { setBusy(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm grid place-items-center p-4 overflow-y-auto" onClick={close}>
      <div className="glass-strong rounded-3xl w-full max-w-md p-5" onClick={(e) => e.stopPropagation()} data-testid="cc-buyer-modal">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">Buyer details</div>
            <div className="font-display font-bold text-lg break-words" data-testid="cc-buyer-modal-company">{company}</div>
            <div className="text-xs text-slate-400">{buyer.country_name || buyer.country} · {buyer.sector}</div>
          </div>
          <button onClick={close} aria-label="Close" data-testid="cc-buyer-modal-x" className="w-8 h-8 rounded-xl glass flex items-center justify-center shrink-0"><X size={14} /></button>
        </div>

        {state === "loading" && <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-400"><CircleNotch size={16} className="animate-spin" /> Loading buyer details…</div>}

        {state === "locked" && (
          <div className="mt-4" data-testid="cc-buyer-modal-locked">
            <div className="flex items-center gap-2 font-semibold text-sm"><LockKey size={16} className="text-cyan-300" /> Buyer details are for subscribers</div>
            <p className="text-xs text-slate-400 mt-1">Activate a plan to see this buyer's contact name, phone and email, and add them to your documents in one tap.</p>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <Link to="/pricing" data-testid="cc-buyer-modal-pricing" className="btn-primary justify-center !py-2.5 text-sm">See plans</Link>
              <button data-testid="cc-buyer-modal-close" onClick={close} className="btn-ghost justify-center !py-2.5 text-sm">Close</button>
            </div>
          </div>
        )}

        {state === "error" && (
          <div className="mt-4">
            <p className="text-sm text-rose-300" role="alert">Could not load this buyer. Please try again.</p>
            <button data-testid="cc-buyer-modal-close" onClick={close} className="btn-ghost w-full justify-center !py-2.5 text-sm mt-4">Close</button>
          </div>
        )}

        {(state === "ready" || state === "nocontact") && (
          <div className="mt-4">
            {state === "nocontact" && <p className="text-xs text-amber-300/90 mb-2" data-testid="cc-buyer-modal-nocontact">No published contact is available for this buyer yet. You can still select the company and type the contact yourself.</p>}
            <Row label="Name" value={contact.contact_name} testid="cc-buyer-modal-name" />
            <Row label="Company name" value={company} />
            <Row label="Contact number" value={contact.phone} testid="cc-buyer-modal-phone" />
            <Row label="Email ID" value={contact.email} testid="cc-buyer-modal-email" />
            <Row label="Address" value={[contact.address, contact.city].filter(Boolean).join(", ")} testid="cc-buyer-modal-address" />
            {current && current !== buyer.geid && <p className="text-[11px] text-slate-500 mt-2">One buyer per project. Selecting this buyer replaces the one you chose earlier.</p>}
            {current === buyer.geid && <p className="text-[11px] text-emerald-300 mt-2 flex items-center gap-1"><CheckCircle size={13} weight="fill" /> This is the buyer on your documents.</p>}
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button data-testid="cc-buyer-modal-select" disabled={busy} onClick={select} className="btn-primary justify-center !py-2.5 text-sm disabled:opacity-50">{busy ? <CircleNotch size={15} className="animate-spin" /> : null} Select</button>
              <button data-testid="cc-buyer-modal-close" onClick={close} className="btn-ghost justify-center !py-2.5 text-sm">Close</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
