import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LessonPlayer } from "@/components/academy/LessonPlayer";
import { istDate } from "@/components/academy/EnrollBox";
import { ArrowRight, CalendarCheck, CheckCircle, LockKey, PlayCircle } from "@phosphor-icons/react";

function Gate({ isAuthed }) {
  return (
    <div className="glass-strong rounded-3xl p-8 border border-cyan-400/30" data-testid="academy-gate">
      <LockKey size={28} weight="duotone" className="text-cyan-300" />
      <h2 className="font-display font-bold text-base md:text-lg mt-3">{isAuthed ? "This course is for subscribed users." : "Sign in to start the course."}</h2>
      <p className="text-sm text-slate-400 mt-2 max-w-xl">{isAuthed
        ? "Every active Vametra AI plan includes all the videos, the Brain notes, the exam and your certificate."
        : "The videos, notes, exam and certificate are available to users with an active Vametra AI subscription."}</p>
      <div className="flex gap-3 flex-wrap mt-5">
        {!isAuthed && <Link to="/login" data-testid="academy-gate-login" className="btn-primary">Sign in <ArrowRight size={16} weight="bold" /></Link>}
        <Link to="/pricing" data-testid="academy-gate-plans" className={isAuthed ? "btn-primary" : "btn-ghost"}>See plans</Link>
      </div>
    </div>
  );
}

export function LearnCourse({ course, me, isAuthed, reload, goExam }) {
  const parts = course?.parts || [];
  const state = me?.state || {};
  const [current, setCurrent] = useState(null);
  const access = !!me?.access;

  useEffect(() => {
    if (!access || current || !parts.length) return;
    const open = parts.find((p) => state[p.id] === "open") || [...parts].reverse().find((p) => state[p.id] === "done");
    if (open) setCurrent(open.id);
  }, [access, parts, state, current]);

  return (
    <section className="max-w-7xl mx-auto px-6 sm:px-10" data-testid="academy-learn">
      <div className="grid lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] gap-6 items-start">
        <div className="min-w-0">
          {access && me.frozen && (
            <div className="glass-strong rounded-3xl p-8 border border-cyan-400/30" data-testid="academy-frozen">
              <CalendarCheck size={28} weight="duotone" className="text-cyan-300" />
              <h2 className="font-display font-bold text-base md:text-lg mt-3">You are enrolled. The course opens on {istDate(course?.batch?.startsAt)}.</h2>
              <p className="text-sm text-slate-400 mt-2">You can see every part of the course on this page. The videos, notes and exam unlock when the batch starts.</p>
            </div>
          )}
          {access && !me.frozen && !current && parts.length > 0 && <div className="glass rounded-3xl p-8 text-sm text-slate-300" data-testid="academy-video-pending">The video for the next part is being added. It will open here as soon as it is ready.</div>}
          {access ? (current && <LessonPlayer key={current} lessonId={current} onDone={reload} onNext={(id) => (id ? setCurrent(id) : goExam())} />) : <Gate isAuthed={isAuthed} />}
        </div>
        <aside className="glass rounded-3xl p-4 lg:sticky lg:top-24" data-testid="academy-parts">
          <div className="flex items-center justify-between px-2 pb-3">
            <div className="text-[11px] font-mono-display tracking-[0.2em] uppercase text-cyan-300">Course parts</div>
            {access && <div className="text-xs text-slate-400" data-testid="academy-progress">{me.done} of {me.total} done</div>}
          </div>
          {access && <div className="h-1.5 rounded-full bg-white/10 mx-2 mb-3 overflow-hidden"><div className="h-full bg-cyan-400 rounded-full transition-[width] duration-700" style={{ width: `${me.total ? (me.done / me.total) * 100 : 0}%` }} /></div>}
          <ol className="max-h-[70vh] overflow-y-auto overscroll-contain space-y-1 pr-1">
            {parts.map((p) => {
              const st = access ? state[p.id] || "locked" : "locked";
              const locked = st === "locked";
              return (
                <li key={p.id}>
                  <button type="button" data-testid={`academy-part-${p.n}`} disabled={locked} onClick={() => setCurrent(p.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-3 text-sm transition-colors ${current === p.id ? "bg-cyan-500/15 text-white" : locked ? "text-slate-500 cursor-not-allowed" : "text-slate-300 hover:bg-white/5"}`}>
                    <span className="pt-0.5 shrink-0">
                      {st === "done" ? <CheckCircle size={16} weight="fill" className="text-emerald-300" /> : locked ? <LockKey size={16} /> : <PlayCircle size={16} weight="fill" className="text-cyan-300" />}
                    </span>
                    <span className="flex-1"><span className="text-[11px] font-mono-display text-slate-500 block">Part {p.n}{!p.hasVideo && " · video coming soon"}</span>{p.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </section>
  );
}
