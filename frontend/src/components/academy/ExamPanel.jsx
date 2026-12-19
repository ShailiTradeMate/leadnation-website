import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Brain, Certificate, CheckCircle, CircleNotch, DownloadSimple, EnvelopeSimple, LockKey, XCircle } from "@phosphor-icons/react";

export function CertificateCard({ me, reload }) {
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const cert = me.certificate;
  const send = async () => {
    setBusy("send"); setErr(""); setMsg("");
    try { const { data } = await api.post("/academy/certificate/send", {}, { timeout: 60000 }); setMsg(`Certificate sent to ${data.email}`); reload(); }
    catch (x) { setErr(x.response?.data?.detail || "We could not send the email just now. Please try again."); }
    finally { setBusy(""); }
  };
  const download = async () => {
    setBusy("dl"); setErr("");
    try {
      const { data } = await api.get("/academy/certificate/download", { responseType: "blob", timeout: 60000 });
      const a = document.createElement("a"); a.href = URL.createObjectURL(data); a.download = `Vametra-Certificate-${cert.number}.pdf`; a.click();
    } catch (_) { setErr("Could not download the certificate. Please try again."); }
    finally { setBusy(""); }
  };
  return (
    <div className="glass-strong rounded-3xl p-6 sm:p-8 border border-emerald-300/30" data-testid="academy-certificate">
      <Certificate size={30} weight="duotone" className="text-emerald-300" />
      <h2 className="font-display font-bold text-base md:text-lg mt-2">Your certificate is ready</h2>
      <div className="grid sm:grid-cols-3 gap-4 mt-4 text-sm">
        <div><div className="text-[11px] text-slate-400">Certificate No.</div><div className="font-mono-display text-white" data-testid="academy-cert-number">{cert.number}</div></div>
        <div><div className="text-[11px] text-slate-400">Name on certificate</div><div className="text-white">{me.name || me.email}</div></div>
        <div><div className="text-[11px] text-slate-400">Date of issue</div><div className="text-white">{cert.issued}</div></div>
      </div>
      <label className="block mt-5 max-w-md">
        <span className="text-[11px] text-slate-400">Your registered email (the certificate PDF is sent here)</span>
        <input data-testid="academy-cert-email" readOnly value={me.email || ""} className="mt-1 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 outline-none cursor-not-allowed" />
      </label>
      <div className="flex gap-3 flex-wrap mt-4">
        <button type="button" data-testid="academy-cert-send" disabled={!!busy} onClick={send} className="btn-primary disabled:opacity-50">
          {busy === "send" ? <CircleNotch size={16} className="animate-spin" /> : <EnvelopeSimple size={16} weight="bold" />} {cert.sentAt ? "Send again" : "Send my certificate"}
        </button>
        <button type="button" data-testid="academy-cert-download" disabled={!!busy} onClick={download} className="btn-ghost disabled:opacity-50">
          {busy === "dl" ? <CircleNotch size={16} className="animate-spin" /> : <DownloadSimple size={16} weight="bold" />} Download PDF
        </button>
      </div>
      {msg && <p className="text-sm text-emerald-300 mt-3" data-testid="academy-cert-sent">{msg}</p>}
      {err && <p className="text-sm text-rose-300 mt-3" role="alert">{err}</p>}
    </div>
  );
}

function Result({ res, retake }) {
  return (
    <div data-testid="academy-exam-result">
      <div className={`glass-strong rounded-3xl p-6 sm:p-8 border ${res.passed ? "border-emerald-300/30" : "border-amber-300/30"}`}>
        <div className="font-display font-extrabold text-4xl text-white" data-testid="academy-exam-score">{res.score}%</div>
        <div className={`text-sm mt-1 ${res.passed ? "text-emerald-300" : "text-amber-300"}`}>{res.passed ? "You passed the exam." : `You need ${res.passPct}% to pass. Revise the weak topics and try again.`} {res.correct} of {res.total} correct.</div>
        {res.coach && <p className="text-sm text-slate-200 leading-relaxed mt-4 flex gap-2" data-testid="academy-exam-coach"><Brain size={18} weight="duotone" className="text-cyan-300 shrink-0 mt-0.5" /><span>{res.coach}</span></p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          {res.categories.map((c) => (
            <div key={c.category} className="rounded-2xl bg-white/5 border border-white/10 px-3 py-2.5 text-xs"><div className="text-slate-400">{c.category}</div><div className="text-white font-semibold mt-0.5">{c.correct} / {c.total}</div></div>
          ))}
        </div>
        <button type="button" data-testid="academy-exam-retake" onClick={retake} className="btn-ghost mt-5">Take the exam again</button>
      </div>
      <div className="space-y-3 mt-5">
        {res.review.map((r, i) => (
          <div key={r.id} className="glass rounded-2xl p-5 text-sm" data-testid={`academy-review-${i}`}>
            <div className="flex items-start gap-2">{r.correct ? <CheckCircle size={18} weight="fill" className="text-emerald-300 shrink-0 mt-0.5" /> : <XCircle size={18} weight="fill" className="text-rose-300 shrink-0 mt-0.5" />}<span className="text-white">{i + 1}. {r.question}</span></div>
            <div className="mt-2 pl-7 text-slate-400">
              {!r.correct && <div>Your answer: <span className="text-rose-200">{r.yours == null ? "Not answered" : r.options[r.yours]}</span></div>}
              <div>Correct answer: <span className="text-emerald-200">{r.options[r.answer]}</span></div>
              {r.explanation && <div className="mt-1 text-slate-300">{r.explanation}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExamPanel({ me, reload }) {
  const [exam, setExam] = useState(null), [answers, setAnswers] = useState({}), [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [taking, setTaking] = useState(!me.passed);
  const unlocked = me.examUnlocked;

  useEffect(() => {
    if (!unlocked || !taking || exam) return;
    api.get("/academy/exam").then((r) => setExam(r.data)).catch((x) => setErr(x.response?.data?.detail || "The exam could not be opened."));
  }, [unlocked, taking, exam]);

  const groups = useMemo(() => {
    const out = [];
    (exam?.questions || []).forEach((q, i) => {
      const last = out[out.length - 1];
      if (last && last.category === q.category) last.items.push({ ...q, n: i + 1 }); else out.push({ category: q.category, items: [{ ...q, n: i + 1 }] });
    });
    return out;
  }, [exam]);
  const total = exam?.questions.length || 0, answered = Object.keys(answers).length;

  const submit = async () => {
    setBusy(true); setErr("");
    try { const { data } = await api.post("/academy/exam/submit", { answers }, { timeout: 120000 }); setRes(data); reload(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    catch (x) { setErr(x.response?.data?.detail || "Could not submit the exam. Please try again."); }
    finally { setBusy(false); }
  };
  const retake = () => { setRes(null); setAnswers({}); setExam(null); setTaking(true); };

  if (!unlocked) return (
    <section className="max-w-7xl mx-auto px-6 sm:px-10"><div className="glass-strong rounded-3xl p-8" data-testid="academy-exam-locked">
      <LockKey size={28} weight="duotone" className="text-amber-300" />
      <h2 className="font-display font-bold text-base md:text-lg mt-3">The exam opens after you complete the whole course.</h2>
      <p className="text-sm text-slate-400 mt-2">{me.access ? `You have completed ${me.done} of ${me.total} parts. Finish the remaining ${me.total - me.done} to open the exam.` : "Subscribe and complete every part of Learn Import Export to open the exam."}</p>
    </div></section>
  );

  return (
    <section className="max-w-4xl mx-auto px-6 sm:px-10 space-y-5" data-testid="academy-exam">
      {me.certificate && <CertificateCard me={me} reload={reload} />}
      {res ? <Result res={res} retake={retake} /> : !taking ? (
        <div className="glass rounded-3xl p-6"><div className="text-sm text-slate-300">You passed the exam{me.bestScore ? ` with ${me.bestScore}%` : ""}. You can watch any part again at any time.</div>
          <button type="button" data-testid="academy-exam-again" onClick={() => setTaking(true)} className="btn-ghost mt-4">Take the exam again</button></div>
      ) : !exam ? (
        <div className="glass rounded-3xl p-8 text-sm text-slate-400 flex items-center gap-2">{err ? <span className="text-rose-300" role="alert">{err}</span> : <><CircleNotch size={16} className="animate-spin" /> Opening the exam…</>}</div>
      ) : (
        <>
          <div className="glass rounded-3xl p-5 text-sm text-slate-300" data-testid="academy-exam-intro">{total} questions · pass at {exam.passPct}% · no time limit · you can retake it. Choose one answer for every question.</div>
          {groups.map((g) => (
            <div key={g.category} className="glass rounded-3xl p-5 sm:p-6">
              <div className="text-[11px] font-mono-display tracking-[0.2em] uppercase text-cyan-300">{g.category}</div>
              <div className="space-y-6 mt-4">
                {g.items.map((q) => (
                  <fieldset key={q.id} data-testid={`academy-q-${q.n}`}>
                    <legend className="text-sm text-white">{q.n}. {q.question}</legend>
                    <div className="grid sm:grid-cols-2 gap-2 mt-3">
                      {q.options.map((o, i) => (
                        <button type="button" key={i} data-testid={`academy-q-${q.n}-opt-${i}`} onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
                          className={`text-left text-sm px-3.5 py-2.5 rounded-xl border transition-colors ${answers[q.id] === i ? "border-cyan-300/70 bg-cyan-500/15 text-white" : "border-white/10 text-slate-300 hover:border-white/30"}`}>{o}</button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          ))}
          <div className="glass-strong rounded-3xl p-5 flex items-center gap-4 flex-wrap sticky bottom-4">
            <div className="text-sm text-slate-300 flex-1" data-testid="academy-exam-answered">{answered} of {total} answered</div>
            <button type="button" data-testid="academy-exam-submit" disabled={busy || answered < total} onClick={submit} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {busy ? <><CircleNotch size={16} className="animate-spin" /> Checking your answers…</> : "Submit exam"}
            </button>
            {err && <div className="w-full text-sm text-rose-300" role="alert">{err}</div>}
          </div>
        </>
      )}
    </section>
  );
}
