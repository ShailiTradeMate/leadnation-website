import React, { useState } from "react";
import { adminApi } from "@/lib/admin";
import { Brain, CircleNotch, FloppyDisk, Trash } from "@phosphor-icons/react";

const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50 transition-colors";

export function QuestionEditor({ question, cats, reload, close }) {
  const q = question || { category: cats[0] || "", question: "", options: ["", "", "", ""], answer: 0, explanation: "", order: "", active: true };
  const [f, setF] = useState({ ...q, options: [...q.options, "", "", "", ""].slice(0, 4) });
  const [busy, setBusy] = useState(""), [err, setErr] = useState(""), [topic, setTopic] = useState("");
  const run = async (name, fn) => {
    setBusy(name); setErr("");
    try { await fn(); } catch (x) { setErr(x.response?.data?.detail || "That did not work. Please try again."); }
    finally { setBusy(""); }
  };
  const save = () => run("save", async () => {
    const body = { ...f, order: f.order === "" ? null : parseFloat(f.order) };
    if (question) await adminApi.put(`/academy/admin/questions/${question.id}`, body); else await adminApi.post("/academy/admin/questions", body);
    await reload(); close();
  });
  const remove = () => { if (window.confirm("Remove this question from the exam?")) run("del", async () => { await adminApi.delete(`/academy/admin/questions/${question.id}`); await reload(); close(); }); };
  const suggest = () => run("brain", async () => {
    const { data } = await adminApi.post("/academy/admin/questions/brain", { topic: topic || f.category }, { timeout: 120000 });
    setF((v) => ({ ...v, question: data.question, options: [...data.options, "", "", "", ""].slice(0, 4), answer: data.answer, explanation: data.explanation }));
  });

  return (
    <div className="px-4 pb-4 pt-4 space-y-3 border-t border-white/10" data-testid="admin-academy-question-editor">
      <div className="flex gap-2">
        <input data-testid="admin-academy-q-topic" className={inputCls} placeholder="Topic for the Brain, e.g. Bill of Lading" value={topic} onChange={(e) => setTopic(e.target.value)} />
        <button type="button" data-testid="admin-academy-q-brain" disabled={!!busy} onClick={suggest} className="btn-ghost !py-2 !px-4 text-sm whitespace-nowrap disabled:opacity-50">{busy === "brain" ? <CircleNotch size={14} className="animate-spin" /> : <Brain size={14} weight="duotone" />} Write with Brain</button>
      </div>
      <div className="grid sm:grid-cols-[1fr_90px_auto] gap-3 items-end">
        <label className="block"><span className="text-[11px] text-slate-400">Category</span>
          <input data-testid="admin-academy-q-category" list="academy-cats" className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <datalist id="academy-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label className="block"><span className="text-[11px] text-slate-400">Position</span><input type="number" step="0.5" className={inputCls} value={f.order ?? ""} placeholder="last" onChange={(e) => setF({ ...f, order: e.target.value })} /></label>
        <label className="flex items-center gap-2 text-xs text-slate-300 pb-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Use in exam</label>
      </div>
      <label className="block"><span className="text-[11px] text-slate-400">Question</span><textarea data-testid="admin-academy-q-text" rows={2} className={inputCls} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></label>
      <div className="grid sm:grid-cols-2 gap-2">
        {f.options.map((o, i) => (
          <label key={i} className="flex items-center gap-2">
            <input type="radio" name={`ans-${question?.id || "new"}`} data-testid={`admin-academy-q-answer-${i}`} checked={f.answer === i} onChange={() => setF({ ...f, answer: i })} title="Correct answer" />
            <input data-testid={`admin-academy-q-opt-${i}`} className={inputCls} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setF({ ...f, options: f.options.map((x, n) => (n === i ? e.target.value : x)) })} />
          </label>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">Select the round button next to the correct option.</p>
      <label className="block"><span className="text-[11px] text-slate-400">Explanation shown after the exam</span><input className={inputCls} value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} /></label>
      <div className="flex gap-2 items-center">
        <button type="button" data-testid="admin-academy-q-save" disabled={!!busy} onClick={save} className="btn-primary !py-2 !px-4 text-sm disabled:opacity-50">{busy === "save" ? <CircleNotch size={14} className="animate-spin" /> : <FloppyDisk size={14} weight="bold" />} Save question</button>
        <button type="button" onClick={close} className="text-xs text-slate-400 hover:text-white transition-colors">Cancel</button>
        {question && <button type="button" data-testid="admin-academy-q-delete" disabled={!!busy} onClick={remove} className="ml-auto text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 transition-colors"><Trash size={13} /> Remove</button>}
      </div>
      {err && <div className="text-xs text-rose-300" role="alert">{err}</div>}
    </div>
  );
}
