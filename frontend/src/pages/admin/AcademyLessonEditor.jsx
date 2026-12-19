import React, { useRef, useState } from "react";
import { adminApi } from "@/lib/admin";
import { Brain, CircleNotch, FloppyDisk, Trash, UploadSimple } from "@phosphor-icons/react";

const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50 transition-colors";
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const mb = (n) => `${(n / 1024 / 1024).toFixed(0)} MB`;

export function LessonEditor({ lesson, chunk, maxVideo, reload, close }) {
  const [f, setF] = useState({ title: lesson.title, summary: lesson.summary || "", body: lesson.body || "", order: lesson.order, active: lesson.active, youtube: lesson.video?.kind === "youtube" ? `https://youtu.be/${lesson.video.youtubeId}` : "" });
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [err, setErr] = useState(""), [pct, setPct] = useState(null);
  const fileRef = useRef(null);
  const base = `/academy/admin/lessons/${lesson.id}`;
  const run = async (name, fn, ok) => {
    setBusy(name); setErr(""); setMsg("");
    try { await fn(); if (ok) setMsg(ok); } catch (x) { setErr(x.response?.data?.detail || "That did not work. Please try again."); }
    finally { setBusy(""); }
  };

  const save = () => run("save", async () => {
    await adminApi.put(base, { title: f.title, summary: f.summary, body: f.body, order: parseFloat(f.order) || lesson.order, active: f.active });
    await reload();
  }, "Saved");
  const brain = () => run("brain", async () => {
    await adminApi.put(base, { title: f.title, summary: f.summary });
    const { data } = await adminApi.post(`${base}/brain`, {}, { timeout: 120000 });
    setF((v) => ({ ...v, body: data.body })); await reload();
  }, "Vametra Brain wrote new notes");
  const saveYoutube = () => run("yt", async () => { await adminApi.put(base, { youtube: f.youtube }); await reload(); }, "YouTube video added");
  const removeVideo = () => run("rm", async () => { await adminApi.put(base, { removeVideo: true }); setF((v) => ({ ...v, youtube: "" })); await reload(); }, "Video removed");
  const remove = () => { if (window.confirm("Remove this part from the course?")) run("del", async () => { await adminApi.delete(base); close(); await reload(); }); };

  const upload = (file) => run("up", async () => {
    if (!file.type.startsWith("video/")) throw { response: { data: { detail: "Please choose a video file (MP4 works best)." } } };
    if (file.size > maxVideo) throw { response: { data: { detail: `This video is too large. The limit is ${mb(maxVideo)}.` } } };
    const total = Math.ceil(file.size / chunk), uploadId = hex();
    for (let i = 0; i < total; i++) {
      const fd = new FormData();
      Object.entries({ uploadId, index: i, total, size: file.size, filename: file.name, contentType: file.type }).forEach(([k, v]) => fd.append(k, v));
      fd.append("file", file.slice(i * chunk, (i + 1) * chunk), "chunk");
      let tries = 0;
      for (;;) {
        try { await adminApi.post(`${base}/video`, fd, { timeout: 180000 }); break; }
        catch (x) { if (++tries >= 3) throw x; }
      }
      setPct(Math.round(((i + 1) / total) * 100));
    }
    setPct(null); await reload();
  }, "Video uploaded").finally(() => { setPct(null); if (fileRef.current) fileRef.current.value = ""; });

  return (
    <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-4" data-testid="admin-academy-lesson-editor">
      <div className="grid sm:grid-cols-[1fr_90px_auto] gap-3 items-end">
        <label className="block"><span className="text-[11px] text-slate-400">Name of this part</span><input data-testid="admin-academy-title" className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="block"><span className="text-[11px] text-slate-400">Position</span><input data-testid="admin-academy-order" type="number" step="0.5" className={inputCls} value={f.order} onChange={(e) => setF({ ...f, order: e.target.value })} /></label>
        <label className="flex items-center gap-2 text-xs text-slate-300 pb-2"><input data-testid="admin-academy-active" type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Show in course</label>
      </div>
      <label className="block"><span className="text-[11px] text-slate-400">One-line summary (shown in Course Details and used by the Brain)</span><input className={inputCls} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
      <label className="block"><span className="text-[11px] text-slate-400">Notes shown below the video (10 lines, one per line)</span>
        <textarea data-testid="admin-academy-body" rows={10} className={`${inputCls} leading-relaxed`} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
      <div className="flex gap-2 flex-wrap">
        <button type="button" data-testid="admin-academy-save" disabled={!!busy} onClick={save} className="btn-primary !py-2 !px-4 text-sm disabled:opacity-50">{busy === "save" ? <CircleNotch size={14} className="animate-spin" /> : <FloppyDisk size={14} weight="bold" />} Save</button>
        <button type="button" data-testid="admin-academy-brain" disabled={!!busy} onClick={brain} className="btn-ghost !py-2 !px-4 text-sm disabled:opacity-50">{busy === "brain" ? <CircleNotch size={14} className="animate-spin" /> : <Brain size={14} weight="duotone" />} Write notes with Vametra Brain</button>
        <button type="button" data-testid="admin-academy-delete" disabled={!!busy} onClick={remove} className="ml-auto text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 transition-colors"><Trash size={13} /> Remove part</button>
      </div>

      <div className="rounded-2xl border border-white/10 p-4 space-y-3">
        <div className="text-[11px] font-mono-display uppercase tracking-widest text-cyan-300">Video for this part</div>
        <div className="text-xs text-slate-300" data-testid="admin-academy-video-state">
          {lesson.video?.kind === "upload" ? `Uploaded file: ${lesson.video.filename || "video"}${lesson.video.size ? ` · ${mb(lesson.video.size)}` : ""}` : lesson.video?.kind === "youtube" ? `YouTube video: ${lesson.video.youtubeId}` : "No video yet. Upload a file or paste a YouTube link."}
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <input ref={fileRef} data-testid="admin-academy-file" type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
          <button type="button" data-testid="admin-academy-upload" disabled={!!busy} onClick={() => fileRef.current.click()} className="btn-ghost !py-2 !px-4 text-sm disabled:opacity-50">
            {busy === "up" ? <CircleNotch size={14} className="animate-spin" /> : <UploadSimple size={14} weight="bold" />} {busy === "up" ? `Uploading ${pct ?? 0}%` : lesson.video ? "Replace with a video file" : "Upload a video file"}
          </button>
          {lesson.video && <button type="button" data-testid="admin-academy-remove-video" disabled={!!busy} onClick={removeVideo} className="text-xs text-rose-300 hover:text-rose-200 transition-colors">Remove video</button>}
        </div>
        {pct != null && <div className="h-1.5 rounded-full bg-white/10 overflow-hidden" data-testid="admin-academy-upload-bar"><div className="h-full bg-cyan-400 transition-[width]" style={{ width: `${pct}%` }} /></div>}
        <div className="flex gap-2">
          <input data-testid="admin-academy-youtube" className={inputCls} placeholder="or paste a YouTube link, e.g. https://youtu.be/…" value={f.youtube} onChange={(e) => setF({ ...f, youtube: e.target.value })} />
          <button type="button" data-testid="admin-academy-youtube-save" disabled={!!busy || !f.youtube.trim()} onClick={saveYoutube} className="btn-ghost !py-2 !px-4 text-sm whitespace-nowrap disabled:opacity-50">Use this link</button>
        </div>
        <p className="text-[11px] text-slate-500">Up to {mb(maxVideo)} per file. Keep this page open until the upload reaches 100%. Both kinds of video play inside the website.</p>
      </div>
      {msg && <div className="text-xs text-emerald-300" data-testid="admin-academy-msg">{msg}</div>}
      {err && <div className="text-xs text-rose-300" role="alert" data-testid="admin-academy-err">{err}</div>}
    </div>
  );
}
