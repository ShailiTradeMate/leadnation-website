import React, { useState } from "react";
import { Info } from "@phosphor-icons/react";

export const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 outline-none text-white text-sm focus:border-cyan-400/40";

// What each field is, where it prints and why it matters.
export const HELP = {
  name: "Your registered business name, exactly as on your IEC and GST certificate. It prints at the top of every document, and banks and customs match it against your registrations.",
  tagline: "One line on what you make or export. It prints under your name on the quotation so a new buyer knows your business at a glance.",
  address: "Your registered office or factory address with PIN code. It prints as the exporter address on every document and must match your IEC and GST records.",
  phone: "The number your buyer can call or WhatsApp. It prints in your letterhead so the buyer can reach you quickly.",
  email: "Your business email. It prints on every document. We need an email or a phone number so the buyer can reply.",
  website: "Your website, if you have one. It prints in the letterhead and helps a new buyer trust you.",
  certifications: "Quality and product certificates you hold, such as ISO, FSSAI, APEDA or BIS. They print on the quotation to show the buyer you meet their standards.",
  iec: "Your 10-character Importer Exporter Code from DGFT. No export can leave India without it. It prints on the invoices and packing list, and customs checks it on the shipping bill.",
  gstin: "Your 15-character GST number. GST rules require it on an export invoice, and it is how your GST refund is linked to the shipment.",
  adCode: "The 14-digit Authorised Dealer code your bank gives you for the branch that handles your export payments. It is registered at the port and goes on the shipping bill, so customs can link the shipment to your bank. Ask your bank for the AD code letter if you do not have it.",
  lutArn: "The reference number of your Letter of Undertaking filed on the GST portal. It lets you export without paying IGST. It prints in the export declaration on the commercial invoice. Not needed if you export on payment of IGST.",
  bankName: "The bank where the buyer should send the payment. It prints in the bank details on the proforma and commercial invoice.",
  bankBranch: "The branch of that bank. It helps the buyer's bank route the payment correctly.",
  accountName: "The name on the bank account, normally your company name. The buyer's bank checks it against the invoice.",
  accountNo: "The account number that will receive the export payment. It prints in the bank details on the invoices.",
  swift: "Your bank's 8 or 11 character international code, also called BIC. The buyer's bank needs it to send money from another country. Ask your bank branch if you do not know it.",
  ifsc: "Your branch's 11-character Indian bank code. It is used for payments inside India and prints with your bank details.",
  signatory: "The person who signs the documents for your company. Their name prints above the signature line on every document.",
  designation: "The job title of the person signing, such as Proprietor, Partner or Director. It prints next to their name.",
  gstMode: "How you handle GST on this export. Under LUT you ship without paying IGST. On payment of IGST you pay first and claim a refund. It decides which declaration prints on the commercial invoice.",

  buyerCompany: "The importer's company name. It prints as the buyer on every document and must match their purchase order or letter of credit.",
  buyerContact: "The person you are dealing with at the buyer's company. It prints as the attention line and is used in your covering message.",
  buyerAddress: "The buyer's full address. Customs in the buyer's country and the bank need it on the invoices and packing list.",
  buyerPhone: "The buyer's phone or WhatsApp number. It prints with the buyer details so the carrier or agent can reach them.",
  buyerEmail: "The buyer's email. It prints with the buyer details and lets you email the quotation message in one tap.",
  consignee: "The party the goods are shipped to, if it is not the buyer. For example a bank under a letter of credit, or the buyer's warehouse. Leave blank if it is the buyer.",
  notify: "The party the shipping line should inform when the goods arrive, often the buyer's customs agent. Leave blank if it is the same as the consignee.",

  description: "A clear name of the goods, as a customs officer would understand it. It prints in the goods table on every document and must be the same on all of them.",
  grade: "The grade, size, model or variety, for example 1121 Sella or 20 mm. It tells the buyer exactly what they are getting.",
  spec: "Technical details such as moisture, purity, dimensions or material. They print under the description and prevent quality disputes later.",
  packing: "How the goods are packed, for example 25 kg PP bags or 10 pieces per carton. It prints on the quotation and invoices.",
  hs8: "The customs tariff code for your product. India needs all 8 digits on the commercial invoice and shipping bill. It decides the duty, incentives and any restrictions.",
  unitPrice: "Type a price only if you want to quote something different from your costing. Leave it blank and we use the price from your costing.",
  packages: "How many packages and of what kind, for example 500 cartons or 20 pallets. Customs and the shipping line count the cargo against this.",
  marks: "The markings printed on your cartons, such as the buyer's name, destination port and carton numbers 1 to 500. They help identify the cargo at the port.",
  netWeight: "The weight of the goods alone, without packing, for example 10,000 kg. Customs uses it and it must match the packing list and shipping bill.",
  grossWeight: "The weight of the goods with all packing, for example 10,400 kg. Freight is charged on it and it must match the bill of lading.",
  dimensions: "The outer size of one package as length x width x height, for example 60 x 40 x 30 cm. It prints on the packing list and is used to plan container space.",
  volumeCbm: "The total space the shipment takes in cubic metres. It prints on the packing list and the shipping line uses it to plan and charge freight.",

  portLoading: "The port or airport in your country where the goods are loaded, for example Nhava Sheva. For FOB, FCA and FAS terms it is the named place your price is based on.",
  portDischarge: "The port or airport where the goods are unloaded in the buyer's country. For CFR, CIF and similar terms it is the named place your price is based on.",
  finalDestination: "The country or city where the goods finally go, if it is beyond the port of discharge.",
  preCarriage: "How the goods travel from your premises to the port, for example by road or by rail.",
  placeReceipt: "Where the first carrier collects the goods, for example your factory city or an inland container depot.",
  vessel: "The ship name and voyage number, or the flight number. Fill it once the booking is confirmed. It prints on the commercial invoice and packing list.",
  containerNo: "The container number, once the container is given to you. It prints on the commercial invoice and packing list so the cargo can be traced.",
  sealNo: "The number on the seal fixed to the container after stuffing. It prints on the packing list and proves the container was not opened on the way.",
  awbNo: "The Air Waybill or Bill of Lading number given by the airline or shipping line after the goods are handed over. It links the invoice to the shipment. It prints on the commercial invoice only.",
  originState: "The Indian state where the goods were made. It is declared on the shipping bill.",
  originDistrict: "The district where the goods were made. Customs asks for it on the shipping bill to track district-wise exports.",

  paymentTerms: "How and when the buyer pays, for example 30% advance and 70% against the bill of lading copy. It prints on the quotation and invoices and is what the buyer agrees to.",
  leadTime: "How many days you need to ship after the order or advance is received. It prints on the quotation and proforma invoice.",
  validityDays: "How many days your price stays valid. After this date you are free to change the price. It prints on the quotation and proforma invoice.",
  tolerance: "The allowed difference in quantity and value, usually 5 or 10 percent. It protects you when the final packed quantity is slightly more or less.",
  partial: "Whether you may ship the order in more than one lot. Buyers and letters of credit state this clearly.",
  transshipment: "Whether the cargo may change ships on the way. Most routes need it, so it is usually allowed.",
  samplePolicy: "Whether samples are free and who pays the courier. It prints on the quotation.",
  inspection: "Who may inspect the goods before shipment and who pays for it. It prints on the quotation and proforma invoice.",
  notes: "Any other condition you want the buyer to see. It prints at the end of the terms.",

  quotationNo: "Your own reference number for this quotation. It helps you and the buyer refer to the same offer.",
  piNo: "Your own reference number for the proforma invoice. The buyer quotes it when sending the advance or opening the letter of credit.",
  invoiceNo: "Your GST tax invoice number from your own running series for the financial year. Maximum 16 characters, using letters, numbers, hyphen and slash only. It must match the shipping bill.",
  packingListNo: "Your own reference number for the packing list. Many exporters use the same number as the invoice.",
  docDate: "The date printed on the documents. The offer validity is counted from it.",
  buyerOrderNo: "The buyer's purchase order number, if they gave one. It links your invoice to their order.",
  buyerOrderDate: "The date of the buyer's purchase order.",
  exporterRef: "Any internal reference of yours, such as a file or job number.",
  otherRef: "Any other reference the buyer or bank asked for, such as a letter of credit number or contract number.",
  irn: "The Invoice Reference Number from the GST e-invoice portal. Needed only if e-invoicing applies to your business.",
};

export function InfoTip({ text, testid }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex group align-middle ml-1" data-testid={testid}
      onClick={(e) => { e.preventDefault(); setOpen((o) => !o); }} onMouseLeave={() => setOpen(false)}>
      <Info size={13} weight="bold" className="text-slate-500 hover:text-cyan-300 cursor-help" />
      <span className={`pointer-events-none absolute left-0 bottom-full mb-1.5 w-64 z-40 transition-opacity glass-strong rounded-xl px-3 py-2 text-[11px] leading-snug text-slate-200 border border-white/10 shadow-2xl ${open ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>{text}</span>
    </span>
  );
}

export function Field({ f, data, onChange, need, warn }) {
  const [key, label, o = {}] = f;
  const value = data[key];
  const mode = data[`${key}Mode`] === "remove" ? "remove" : "blank";
  const cls = `${inputCls} mt-1 ${need ? "!border-amber-400/60" : ""}`;
  return (
    <div className={o.area ? "sm:col-span-2" : ""}>
      <label className="block">
        <span className={`text-[11px] inline-flex items-center ${need ? "text-amber-300" : "text-slate-400"}`}>
          {label}{need ? " · needed" : o.opt ? " · optional" : ""}
          {HELP[key] && <InfoTip text={HELP[key]} testid={`td-info-${key}`} />}
        </span>
        {o.area
          ? <textarea data-testid={`td-field-${key}`} rows={2} className={cls} value={value || ""} onChange={(e) => onChange(key, e.target.value)} />
          : <input data-testid={`td-field-${key}`} className={cls} value={value || ""} onChange={(e) => onChange(key, e.target.value)} />}
      </label>
      {o.opt && (
        <label className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
          <span className="shrink-0">If you do not have it</span>
          <select data-testid={`td-mode-${key}`} disabled={!!String(value || "").trim()} value={mode}
            onChange={(e) => onChange(`${key}Mode`, e.target.value)}
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-400/40 disabled:opacity-40">
            <option value="blank" className="bg-slate-900">Keep blank</option>
            <option value="remove" className="bg-slate-900">Remove this field</option>
          </select>
        </label>
      )}
      {o.opt && warn && <div className="text-[11px] text-amber-300/80 mt-1" data-testid={`td-warn-${key}`}>Customs or the bank normally ask for this on your invoice.</div>}
    </div>
  );
}
