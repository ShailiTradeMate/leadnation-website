import React from "react";
import { toast } from "sonner";
import { Copy, WhatsappLogo, EnvelopeSimple, ChatText } from "@phosphor-icons/react";

// Ready-to-send covering note for the quotation.
export function BuyerMessage({ text, details }) {
  const phone = String(details.buyerPhone || "").replace(/\D/g, "");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success("Message copied"); }
    catch (_) { toast.error("Could not copy. Select the text and copy it."); }
  };
  return (
    <div className="glass rounded-2xl p-4 mt-4" data-testid="td-buyer-message">
      <div className="flex items-center gap-2 flex-wrap">
        <ChatText size={18} weight="duotone" className="text-cyan-300" />
        <span className="font-display font-semibold text-sm">Message to send with your quotation</span>
        <span className="ml-auto flex gap-2">
          <button data-testid="td-message-copy" onClick={copy} className="btn-ghost !py-1.5 !px-3 text-xs"><Copy size={13} weight="bold" /> Copy</button>
          {phone.length >= 8 && <a data-testid="td-message-whatsapp" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn-ghost !py-1.5 !px-3 text-xs"><WhatsappLogo size={13} weight="bold" /> WhatsApp</a>}
          {details.buyerEmail && <a data-testid="td-message-email" href={`mailto:${details.buyerEmail}?subject=${encodeURIComponent(`Quotation ${details.quotationNo || ""}`)}&body=${encodeURIComponent(text)}`} className="btn-ghost !py-1.5 !px-3 text-xs"><EnvelopeSimple size={13} weight="bold" /> Email</a>}
        </span>
      </div>
      <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans mt-3 max-h-44 overflow-y-auto" data-testid="td-message-text">{text}</pre>
    </div>
  );
}
