import React from "react";
import { EnrollBox } from "@/components/academy/EnrollBox";
import { PageFaq } from "@/components/PageFaq";
import { BENEFITS, FAQS } from "@/data/academyCourse";
import { ArrowRight, Brain, Certificate, CheckCircle, Exam, PlayCircle, VideoCamera } from "@phosphor-icons/react";

export function CourseDetails({ course, me, isAuthed, onStart }) {
  const parts = course?.parts || [];
  const facts = [
    [PlayCircle, `${parts.length || 36} parts`, "one topic each"],
    [Brain, "Brain notes", "10 lines per part"],
    [Exam, `${course?.questions || 30} questions`, `pass at ${course?.passPct || 70}%`],
    [Certificate, "Certificate", "PDF on your email"],
  ];
  return (
    <div data-testid="academy-details">
      <section className="max-w-7xl mx-auto px-6 sm:px-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {facts.map(([I, a, b]) => (
            <div key={a} className="glass rounded-2xl p-5">
              <I size={22} weight="duotone" className="text-cyan-300" />
              <div className="font-display font-bold mt-2">{a}</div>
              <div className="text-xs text-slate-400">{b}</div>
            </div>
          ))}
        </div>

        <EnrollBox batch={course?.batch} me={me} isAuthed={isAuthed} onStart={onStart} />

        <h2 className="font-display font-bold text-base md:text-lg mt-14">Benefits of this import export course</h2>
        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {BENEFITS.map(([t, d]) => (
            <div key={t} className="glass rounded-2xl p-6">
              <CheckCircle size={18} weight="fill" className="text-emerald-300" />
              <h3 className="font-display font-bold text-sm mt-2">{t}</h3>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{d}</p>
            </div>
          ))}
        </div>

        <h2 className="font-display font-bold text-base md:text-lg mt-14">Full syllabus: {parts.length} parts</h2>
        <ol className="mt-5 grid md:grid-cols-2 gap-x-6 gap-y-2" data-testid="academy-syllabus">
          {parts.map((p) => (
            <li key={p.id} className="flex items-start gap-3 text-sm text-slate-300 py-2 border-b border-white/5">
              <span className="font-mono-display text-[11px] text-cyan-300 pt-0.5 w-12 shrink-0">Part {p.n}</span>
              <span className="flex-1">{p.title}</span>
              {p.hasVideo && <VideoCamera size={14} className="text-slate-500 mt-0.5 shrink-0" />}
            </li>
          ))}
        </ol>
      </section>
      <PageFaq items={FAQS} heading="Import export course: jobs, course and business FAQs" testIdPrefix="academy-faq" />
    </div>
  );
}
