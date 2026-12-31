import React, { useCallback, useEffect, useRef, useState } from "react";
import { PageHero } from "@/components/PageHero";
import DownloadCTA from "@/components/DownloadCTA";
import SEO from "@/components/SEO";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { FAQS, KEYWORDS } from "@/data/academyCourse";
import { CourseDetails } from "@/components/academy/CourseDetails";
import { LearnCourse } from "@/components/academy/LearnCourse";
import { ExamPanel } from "@/components/academy/ExamPanel";
import { LockKey } from "@phosphor-icons/react";

const TABS = [["details", "Course Details"], ["learn", "Learn Import Export"], ["exam", "Exam"]];
const GUEST = { access: false, state: {}, done: 0, total: 0, examUnlocked: false, passed: false };

export default function Academy() {
  const { isAuthed, loading } = useAuth();
  const [course, setCourse] = useState(null);
  const [me, setMe] = useState(GUEST);
  const [tab, setTabRaw] = useState(() => (TABS.some(([k]) => k === new URLSearchParams(window.location.search).get("tab")) ? new URLSearchParams(window.location.search).get("tab") : "details"));
  const body = useRef(null);
  const setTab = (k) => { setTabRaw(k); setTimeout(() => body.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  useEffect(() => { api.get("/academy/course").then((r) => setCourse(r.data)).catch(() => setCourse({ parts: [] })); }, []);
  const reload = useCallback(() => {
    if (!isAuthed) { setMe(GUEST); return; }
    api.get("/academy/me").then((r) => setMe(r.data)).catch(() => setMe(GUEST));
  }, [isAuthed]);
  useEffect(() => { if (!loading) reload(); }, [loading, reload]);

  const n = course?.parts?.length || 36;
  return (
    <>
      <SEO
        title="Import Export Course Online with Certificate | Vametra AI"
        description={`Learn the import export business in ${n} video parts: IEC, AD code, RCMC, HS codes, Incoterms, FOB and CIF, payment terms, documents, customs, FTAs and shipping. Exam and certificate included.`}
        breadcrumbs={[{ name: "Home", path: "/" }, { name: "Academy", path: "/academy" }]}
        path="/academy" keywords={KEYWORDS} faqs={FAQS}
        schema={{
          "@context": "https://schema.org", "@type": "Course", name: "Import Export Business Course",
          description: "A complete online course on starting and running an import export business, with videos, notes by Vametra Brain, an exam and a certificate.",
          provider: { "@type": "Organization", name: "Vametra AI", sameAs: "https://vametra.com" },
          hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: "PT5H" },
          syllabusSections: (course?.parts || []).map((p) => ({ "@type": "Syllabus", name: p.title, description: p.summary })),
        }}
      />
      <PageHero testIdPrefix="academy" label="Vametra AI Academy"
        title="Import export course: learn the business, pass the exam, get certified."
        sub={`${n} video parts with notes by Vametra Brain, from IEC and HS codes to your first shipment. Included in every active Vametra AI plan.`}>
        <div className="flex gap-2 flex-wrap" role="tablist">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} data-testid={`academy-tab-${k}`} onClick={() => setTab(k)}
              className={`px-5 py-2.5 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors ${tab === k ? "tab-active text-white" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>
              {k === "exam" && !me.examUnlocked && <LockKey size={14} data-testid="academy-tab-exam-lock" />}{l}
            </button>
          ))}
        </div>
      </PageHero>

      <div ref={body} className="scroll-mt-24" />
      {tab === "details" && <CourseDetails course={course} me={me} isAuthed={isAuthed} onStart={() => setTab("learn")} />}
      {tab === "learn" && <LearnCourse course={course} me={me} isAuthed={isAuthed} reload={reload} goExam={() => setTab("exam")} />}
      {tab === "exam" && <ExamPanel me={me} reload={reload} />}

      <section className="max-w-7xl mx-auto px-6 sm:px-10 pt-20 pb-12"><DownloadCTA id="download" /></section>
    </>
  );
}
