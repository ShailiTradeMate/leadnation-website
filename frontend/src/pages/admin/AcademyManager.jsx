import React, { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/admin";
import { LessonEditor } from "@/pages/admin/AcademyLessonEditor";
import { QuestionEditor } from "@/pages/admin/AcademyQuestionEditor";
import { BatchDates } from "@/pages/admin/AcademyBatchDates";
import { CaretDown, GraduationCap, Plus, VideoCamera, YoutubeLogo } from "@phosphor-icons/react";

const STATS = [["users", "Users onboarded"], ["subscribers", "Active subscribers"], ["learners", "Course learners"], ["passed", "Passed the exam"], ["certificates", "Certificates"], ["videos", "Uploaded videos"], ["videoSize", "Video storage"], ["youtube", "YouTube videos"]];

export default function AcademyManager() {
  const [data, setData] = useState(null), [view, setView] = useState("parts"), [open, setOpen] = useState(null), [err, setErr] = useState("");
  const load = useCallback(() => adminApi.get("/academy/admin").then((r) => setData(r.data)).catch(() => setErr("Could not load the Academy.")), []);
  useEffect(() => { load(); }, [load]);

  const addPart = async () => {
    const title = window.prompt("Name of the new part (for example: What is a Bill of Lading?)");
    if (!title?.trim()) return;
    const { data: doc } = await adminApi.post("/academy/admin/lessons", { title });
    await load(); setOpen(doc.id);
  };

  if (!data) return <div className="glass rounded-3xl p-6 text-sm text-slate-400">{err || "Loading the Academy…"}</div>;
  const cats = [...new Set(data.questions.map((q) => q.category))];

  return (
    <div className="glass rounded-3xl p-5" data-testid="admin-academy">
      <div className="flex items-center gap-3 flex-wrap">
        <GraduationCap size={22} weight="duotone" className="text-cyan-300" />
        <div className="font-display font-bold text-lg">Academy · Import Export course</div>
        <div className="ml-auto flex gap-2">
          {[["parts", `Course parts (${data.lessons.length})`], ["exam", `Exam questions (${data.questions.length})`]].map(([k, l]) => (
            <button key={k} data-testid={`admin-academy-view-${k}`} onClick={() => { setView(k); setOpen(null); }} className={`px-3 py-1.5 rounded-full text-xs ${view === k ? "tab-active text-white" : "bg-white/5 text-slate-300"}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2 mt-4" data-testid="admin-academy-stats">
        {STATS.map(([k, l]) => <div key={k} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2"><div className="text-[10px] text-slate-400">{l}</div><div className="text-sm font-semibold text-white">{data.stats[k]}</div></div>)}
      </div>
      <p className="text-[11px] text-slate-500 mt-2">Videos are stored outside the website database and played in small pieces, so the site stays fast. You will get an email when 500 users are onboarded to decide on dedicated cloud storage.</p>

      <BatchDates batch={data.batch} reload={load} />

      {view === "parts" && (
        <div className="mt-4 space-y-2">
          {data.lessons.map((x, i) => (
            <div key={x.id} className="rounded-2xl border border-white/10 bg-white/[0.03]" data-testid={`admin-academy-part-${i + 1}`}>
              <button type="button" onClick={() => setOpen(open === x.id ? null : x.id)} className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm">
                <span className="font-mono-display text-[11px] text-cyan-300 w-14 shrink-0">Part {i + 1}</span>
                <span className={`flex-1 ${x.active ? "text-white" : "text-slate-500 line-through"}`}>{x.title}</span>
                {x.video?.kind === "upload" && <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1"><VideoCamera size={13} /> Uploaded</span>}
                {x.video?.kind === "youtube" && <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1"><YoutubeLogo size={13} /> YouTube</span>}
                {!x.video && <span className="text-[11px] text-amber-300">No video yet</span>}
                <CaretDown size={14} className={`text-slate-400 transition-transform ${open === x.id ? "rotate-180" : ""}`} />
              </button>
              {open === x.id && <LessonEditor lesson={x} chunk={data.chunk} maxVideo={data.maxVideo} reload={load} close={() => setOpen(null)} />}
            </div>
          ))}
          <button type="button" data-testid="admin-academy-add-part" onClick={addPart} className="btn-ghost !py-2 !px-4 text-sm"><Plus size={14} weight="bold" /> Add a part</button>
        </div>
      )}

      {view === "exam" && (
        <div className="mt-4 space-y-2">
          <p className="text-xs text-slate-400">Learners get every active question, in this order. The pass mark is 70%. Keep the logical reasoning questions last.</p>
          {data.questions.map((q, i) => (
            <div key={q.id} className="rounded-2xl border border-white/10 bg-white/[0.03]" data-testid={`admin-academy-q-${i + 1}`}>
              <button type="button" onClick={() => setOpen(open === q.id ? null : q.id)} className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm">
                <span className="font-mono-display text-[11px] text-cyan-300 w-8 shrink-0">{i + 1}</span>
                <span className={`flex-1 ${q.active ? "text-white" : "text-slate-500 line-through"}`}>{q.question}</span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">{q.category}</span>
                <CaretDown size={14} className={`text-slate-400 transition-transform ${open === q.id ? "rotate-180" : ""}`} />
              </button>
              {open === q.id && <QuestionEditor question={q} cats={cats} reload={load} close={() => setOpen(null)} />}
            </div>
          ))}
          {open === "new"
            ? <div className="rounded-2xl border border-cyan-400/30 bg-white/[0.03]"><QuestionEditor cats={cats} reload={load} close={() => setOpen(null)} /></div>
            : <button type="button" data-testid="admin-academy-add-q" onClick={() => setOpen("new")} className="btn-ghost !py-2 !px-4 text-sm"><Plus size={14} weight="bold" /> Add a question</button>}
        </div>
      )}
    </div>
  );
}
