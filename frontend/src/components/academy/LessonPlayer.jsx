import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LessonVideo } from "@/components/academy/LessonVideo";
import { ArrowRight, Brain, CheckCircle, CircleNotch, PaperPlaneRight } from "@phosphor-icons/react";

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function AskBrain({ lessonId }) {
  const [q, setQ] = useState(""), [a, setA] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { setQ(""); setA(""); setErr(""); }, [lessonId]);
  const ask = async (e) => {
    e.preventDefault();
    if (q.trim().length < 3 || busy) return;
    setBusy(true); setErr(""); setA("");
    try { const { data } = await api.post(`/academy/lessons/${lessonId}/ask`, { question: q }, { timeout: 90000 }); setA(data.answer); }
    catch (x) { setErr(x.response?.data?.detail || "The Brain could not answer just now. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <div className="glass rounded-2xl p-5 mt-5" data-testid="academy-ask">
      <div className="text-[11px] font-mono-display tracking-[0.2em] uppercase text-cyan-300 flex items-center gap-2"><Brain size={14} weight="duotone" /> Ask Vametra Brain about this part</div>
      <form onSubmit={ask} className="flex gap-2 mt-3">
        <input data-testid="academy-ask-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your doubt, in any language"
          className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50 transition-colors" />
        <button data-testid="academy-ask-send" disabled={busy} className="btn-primary !px-4 disabled:opacity-50" aria-label="Ask">{busy ? <CircleNotch size={16} className="animate-spin" /> : <PaperPlaneRight size={16} weight="fill" />}</button>
      </form>
      {a && <p className="text-sm text-slate-200 leading-relaxed mt-3 whitespace-pre-line" data-testid="academy-ask-answer">{a}</p>}
      {err && <p className="text-sm text-rose-300 mt-3" role="alert">{err}</p>}
    </div>
  );
}

export function LessonPlayer({ lessonId, onDone, onNext }) {
  const [les, setLes] = useState(null), [err, setErr] = useState(""), [watched, setWatched] = useState(0), [saving, setSaving] = useState(false), [saveErr, setSaveErr] = useState("");
  useEffect(() => {
    let dead = false;
    setLes(null); setErr(""); setWatched(0);
    api.get(`/academy/lessons/${lessonId}`).then((r) => !dead && setLes(r.data)).catch((x) => !dead && setErr(x.response?.data?.detail || "This part could not be opened."));
    return () => { dead = true; };
  }, [lessonId]);
  const tick = useCallback(() => setWatched((v) => v + 1), []);

  if (err) return <div className="glass rounded-3xl p-8 text-sm text-rose-300" role="alert" data-testid="academy-lesson-error">{err}</div>;
  if (!les) return <div className="glass rounded-3xl p-8 text-sm text-slate-400 flex items-center gap-2"><CircleNotch size={16} className="animate-spin" /> Opening this part…</div>;

  const left = Math.max(0, les.minSeconds - watched);
  const markDone = async () => {
    setSaving(true); setSaveErr("");
    try { await api.post(`/academy/lessons/${lessonId}/complete`); setLes({ ...les, done: true }); onDone(); }
    catch (x) { setSaveErr(x.response?.data?.detail || "Could not save. Please try again."); setSaving(false); return; }
    setSaving(false);
  };

  return (
    <div data-testid="academy-lesson">
      <h2 className="font-display font-bold text-base md:text-lg mb-3" data-testid="academy-lesson-title">Part {les.n} - {les.title}</h2>
      <LessonVideo video={les.video} onSeconds={tick} />

      <div className="mt-4 flex items-center gap-3 flex-wrap" data-testid="academy-lesson-actions">
        {les.done ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300" data-testid="academy-lesson-done"><CheckCircle size={18} weight="fill" /> Completed</span>
            {les.nextId
              ? <button type="button" data-testid="academy-lesson-next" onClick={() => onNext(les.nextId)} className="btn-primary !py-2.5">Next part <ArrowRight size={15} weight="bold" /></button>
              : <button type="button" data-testid="academy-lesson-exam" onClick={() => onNext(null)} className="btn-primary !py-2.5">Go to the exam <ArrowRight size={15} weight="bold" /></button>}
          </>
        ) : left > 0 ? (
          <span className="text-xs text-slate-400" data-testid="academy-lesson-wait">Mark as done appears after 3 minutes of {les.video ? "watching" : "reading"} · {mmss(left)} left</span>
        ) : (
          <button type="button" data-testid="academy-lesson-mark-done" disabled={saving} onClick={markDone} className="btn-primary !py-2.5 disabled:opacity-50">
            {saving ? <CircleNotch size={15} className="animate-spin" /> : <CheckCircle size={16} weight="fill" />} Mark as done
          </button>
        )}
      </div>
      {saveErr && <p className="text-sm text-rose-300 mt-2" role="alert" data-testid="academy-lesson-save-error">{saveErr}</p>}

      <div className="glass rounded-2xl p-5 sm:p-6 mt-5" data-testid="academy-lesson-notes">
        <div className="text-[11px] font-mono-display tracking-[0.2em] uppercase text-cyan-300 flex items-center gap-2"><Brain size={14} weight="duotone" /> {les.byBrain ? "Notes by Vametra Brain" : "Notes for this part"}</div>
        <div className="mt-3 space-y-2">
          {(les.body || "").split("\n").filter((x) => x.trim()).map((line, i) => <p key={i} className="text-sm text-slate-300 leading-relaxed">{line}</p>)}
        </div>
      </div>
      <AskBrain lessonId={lessonId} />
    </div>
  );
}
