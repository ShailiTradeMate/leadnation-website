import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowDown, CheckCircle, X, Compass } from "@phosphor-icons/react";

export const GUIDE_STEPS = [
  { key: "costing", title: "Add your costs", hint: "Enter your product cost, packing and freight — or tap “Autofill with Brain” and we estimate them for you.", cta: "Go to costing" },
  { key: "market", title: "See your price, profit and best market", hint: "Your FOB and CIF value and profit are ready. Now compare what a buyer pays in each country.", cta: "Compare markets" },
  { key: "buyers", title: "Find buyers for this product", hint: "Browse verified importers that match your product and market.", cta: "See verified buyers" },
  { key: "container", title: "Fill your container", hint: "Optional. Type your package size and see how many fit in the container. It also fills your packing list.", cta: "Fill my container", optional: true },
  { key: "reports", title: "Create your client documents", hint: "Preview your quotation, proforma invoice, commercial invoice and packing list, then download them in Word and PDF.", cta: "Create documents" },
];

export const nextGuideStep = (hasQuote, visited) => {
  if (!hasQuote) return 0;
  const i = GUIDE_STEPS.findIndex((s, n) => n > 0 && !visited.includes(s.key) && !(s.optional && visited.includes("reports")));
  return i === -1 ? GUIDE_STEPS.length : i;
};

export const HOW_IT_WORKS = [
  ["Pick product & country", "Tell us what you sell and where"],
  ["Add your costs", "Or let the Brain estimate them"],
  ["Get price, profit & documents", "FOB, CIF, profit, quotation and invoices"],
];

export function HowItWorks({ className = "" }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-stretch gap-3 ${className}`} data-testid="cc-how-it-works">
      {HOW_IT_WORKS.map(([t, s], i) => (
        <React.Fragment key={t}>
          <motion.div
            data-testid={`cc-how-step-${i + 1}`}
            initial={{ opacity: 0, y: 28, scale: 0.94 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.6, delay: 0.15 * i, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -6, scale: 1.03 }}
            className="glass rounded-3xl p-6 sm:p-7 flex-1 flex flex-col gap-4 border border-cyan-400/25 hover:border-cyan-300/60 transition-colors duration-300"
          >
            <motion.span
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: 0.7 * i }}
              className="w-12 h-12 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 text-xl font-bold flex items-center justify-center"
            >{i + 1}</motion.span>
            <div>
              <div className="font-display font-bold text-lg sm:text-xl">{t}</div>
              <div className="text-sm text-slate-300 mt-1.5">{s}</div>
            </div>
          </motion.div>
          {i < HOW_IT_WORKS.length - 1 && (
            <div className="flex items-center justify-center text-cyan-300" aria-hidden="true">
              <ArrowRight size={28} weight="bold" className="hidden sm:block guide-nudge-x" />
              <ArrowDown size={26} weight="bold" className="sm:hidden guide-nudge-y" />
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

export function NextStepGuide({ step, module, setModule }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem("cc_guide_hidden") === "1");
  const hide = (v) => { setHidden(v); localStorage.setItem("cc_guide_hidden", v ? "1" : "0"); };
  if (hidden) {
    return (
      <button data-testid="cc-guide-show" onClick={() => hide(false)} className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1.5">
        <Compass size={14} weight="bold" /> Show step-by-step guide
      </button>
    );
  }
  const done = step >= GUIDE_STEPS.length;
  const s = GUIDE_STEPS[step];
  const onModule = !done && module === s.key;
  return (
    <div className="glass-strong rounded-3xl p-4 border border-cyan-400/40 guide-glow" data-testid="cc-guide">
      <div className="flex items-center gap-1.5 flex-wrap" data-testid="cc-guide-steps">
        {GUIDE_STEPS.map((g, i) => (
          <React.Fragment key={g.key}>
            <button type="button" data-testid={`cc-guide-step-${g.key}`} onClick={() => setModule(g.key)} title={`Go to: ${g.title}`}
              className={`text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap border cursor-pointer transition-colors hover:border-cyan-300/70 hover:text-cyan-100 ${module === g.key ? "ring-1 ring-cyan-300/70 " : ""}${i < step ? "text-emerald-300 border-emerald-400/30 bg-emerald-500/10" : i === step ? "text-cyan-100 border-cyan-400/60 bg-cyan-500/20 font-semibold" : "text-slate-400 border-white/10"}`}>
              {i < step ? <CheckCircle size={11} weight="fill" className="inline mr-1" /> : `${i + 1}. `}{g.title}
            </button>
            {i < GUIDE_STEPS.length - 1 && <ArrowRight size={12} className={i === step - 1 ? "text-cyan-300 guide-nudge-x" : "text-slate-600"} />}
          </React.Fragment>
        ))}
        <button data-testid="cc-guide-hide" onClick={() => hide(true)} title="Hide guide" className="ml-auto text-slate-500 hover:text-slate-300"><X size={14} weight="bold" /></button>
      </div>
      <div className="mt-3 flex items-center gap-3 flex-wrap">
        {done ? (
          <div className="text-sm text-emerald-300 flex items-center gap-2" data-testid="cc-guide-done"><CheckCircle size={18} weight="fill" /> All steps done — your quote is ready to share with buyers.</div>
        ) : (
          <>
            <div className="flex-1 min-w-[220px]">
              <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">Next step · {step + 1} of {GUIDE_STEPS.length}</div>
              <div className="font-display font-bold text-base mt-0.5" data-testid="cc-guide-title">{s.title}</div>
              <div className="text-xs text-slate-300 mt-0.5">{s.hint}</div>
            </div>
            {step > 0 && GUIDE_STEPS[step - 1].key === module ? (
              <span className="text-xs text-cyan-200 inline-flex items-center gap-1.5" data-testid="cc-guide-below"><ArrowDown size={16} weight="bold" className="guide-nudge-y" /> Use the button at the bottom of this section</span>
            ) : onModule ? (
              <span className="text-xs text-cyan-200 inline-flex items-center gap-1.5" data-testid="cc-guide-here"><ArrowDown size={16} weight="bold" className="guide-nudge-y" /> Do this just below</span>
            ) : (
              <button data-testid="cc-guide-next" onClick={() => setModule(s.key)} className="btn-primary !py-2.5">
                {s.cta} <ArrowRight size={16} weight="bold" className="guide-nudge-x" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
