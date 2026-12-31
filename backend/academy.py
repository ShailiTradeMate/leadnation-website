"""Vametra AI Academy: one Import Export course (parts with video + Brain notes), exam and certificate."""
import os
import re
import hmac
import time
import uuid
import hashlib
import asyncio
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import emailer
import llm_util
from core import db, require_admin, resolve_admin_identity
from firebase_auth import require_user
from storage import APP_NAME, get_provider
from academy_data import LESSONS, QUESTIONS
from academy_cert import build_certificate

router = APIRouter(prefix="/academy")
LES, QS, PROG, CERT, VID, META = (db.academy_lessons, db.academy_questions, db.academy_progress,
                                  db.academy_certificates, db.academy_videos, db.academy_meta)
COURSE = "Import Export Business Course"
MIN_SECONDS = 180
PASS_PCT = 70
CHUNK = 4 * 1024 * 1024
MAX_VIDEO = 600 * 1024 * 1024
CACHE_DIR = "/tmp/academy_video"
BRAIN = ("You are Vametra Brain, the trade tutor of Vametra AI. You teach import export to beginners, mostly "
         "from India, in very simple English with correct, current facts. No markdown, no headings.")


def _now():
    return datetime.now(timezone.utc)


def _pub(d):
    return {k: v for k, v in d.items() if k != "_id"}


async def _lessons(active=True):
    return await LES.find({"deleted": {"$ne": True}, **({"active": True} if active else {})}).sort("order", 1).to_list(500)


async def _questions(active=True):
    return await QS.find({"deleted": {"$ne": True}, **({"active": True} if active else {})}).sort("order", 1).to_list(500)


# ---------------- Seed + Brain notes ----------------
async def _brain_body(title, summary):
    out = await llm_util.generate(BRAIN, (
        f"Course part: {title}\nSummary: {summary}\n\nWrite the study notes for this part as EXACTLY 10 lines. "
        "Each line is one complete, practical sentence of 18 to 30 words. Cover what it is, why it matters, "
        "how it is done step by step, a real example with numbers where useful, a common mistake and one tip. "
        "Output only the 10 lines, one per line, without numbering or bullets."), session=f"academy-{uuid.uuid4().hex[:8]}")
    lines = [re.sub(r"^[\s\-\*\d\.\)]+", "", x).strip() for x in (out or "").splitlines() if x.strip()]
    return "\n".join(lines[:10]) if len(lines) >= 6 else None


async def _fill_bodies():
    for les in await LES.find({"bodySource": "summary"}).sort("order", 1).to_list(500):
        body = await _brain_body(les["title"], les.get("summary", ""))
        if body:
            await LES.update_one({"_id": les["_id"], "bodySource": "summary"}, {"$set": {"body": body, "bodySource": "brain"}})


async def seed():
    if await LES.count_documents({}) == 0:
        await LES.insert_many([{"_id": f"p{i + 1:02d}", "id": f"p{i + 1:02d}", "order": i + 1, "title": t, "summary": s,
                                "body": s, "bodySource": "summary", "video": None, "active": True}
                               for i, (t, s) in enumerate(LESSONS)])
    if await QS.count_documents({}) == 0:
        await QS.insert_many([{"_id": f"q{i + 1:02d}", "id": f"q{i + 1:02d}", "order": i + 1, "category": c, "question": q,
                               "options": o, "answer": a, "explanation": e, "active": True}
                              for i, (c, q, o, a, e) in enumerate(QUESTIONS)])
    from brain.knowledge import KB, _entry
    for i, (t, s) in enumerate(LESSONS):
        e = _entry("learning", f"import-export-course-part-{i + 1}", t, s, ["learning", "academy", "import export course"], {"part": i + 1, "to": "/academy"})
        await KB.replace_one({"id": e["id"]}, e, upsert=True)
    asyncio.create_task(_fill_bodies())
    asyncio.create_task(_alert_loop())
    asyncio.create_task(_batch_mail_loop())


# ---------------- Access ----------------
async def _person(claims):
    from admin_ops import _user_doc
    u = await _user_doc(claims["uid"]) or {}
    return {"name": (u.get("full_name") or u.get("name") or claims.get("name") or "").strip(),
            "email": (claims.get("email") or u.get("email") or "").strip()}


async def _has_access(claims, authorization):
    from vbie import _has_active_sub
    if await _has_active_sub(claims["uid"]):
        return True
    return bool(await resolve_admin_identity(claims, authorization))


IST = timezone(timedelta(hours=5, minutes=30))


async def _batch():
    """Batch start (UTC ISO). No date set means the course is open."""
    starts = (await META.find_one({"_id": "batch"}) or {}).get("startsAt") or ""
    return {"startsAt": starts, "open": not starts or datetime.fromisoformat(starts) <= _now()}


async def _frozen(claims, authorization):
    if (await _batch())["open"]:
        return False
    return not await resolve_admin_identity(claims, authorization)


async def _learner(claims: dict = Depends(require_user), authorization: Optional[str] = Header(default=None)):
    if not await _has_access(claims, authorization):
        raise HTTPException(402, "This course is for subscribed users. Please subscribe to continue.")
    if await _frozen(claims, authorization):
        raise HTTPException(423, "The course has not started yet. It opens on the batch start date.")
    return claims


async def _progress(uid):
    return await PROG.find_one({"_id": uid}) or {"_id": uid, "started": {}, "done": {}, "passed": False}


def _state(lessons, prog):
    """Per-part state: done, or open (first part not done), or locked. Everything opens once the exam is passed."""
    out, opened = {}, False
    for les in lessons:
        if les["id"] in prog.get("done", {}):
            out[les["id"]] = "done"
        elif prog.get("passed") or not opened:
            out[les["id"]] = "open" if les.get("video") or prog.get("passed") else "locked"
            opened = True
        else:
            out[les["id"]] = "locked"
    return out


# ---------------- Public ----------------
@router.get("/course")
async def course():
    lessons = await _lessons()
    return {"course": COURSE, "minSeconds": MIN_SECONDS, "passPct": PASS_PCT, "batch": await _batch(),
            "questions": await QS.count_documents({"active": True}),
            "parts": [{"id": x["id"], "n": i + 1, "title": x["title"], "summary": x.get("summary", ""),
                       "hasVideo": bool(x.get("video"))} for i, x in enumerate(lessons)]}


# ---------------- Learner ----------------
@router.get("/me")
async def me(claims: dict = Depends(require_user), authorization: Optional[str] = Header(default=None)):
    access = await _has_access(claims, authorization)
    lessons, prog = await _lessons(), await _progress(claims["uid"])
    state = _state(lessons, prog)
    frozen = await _frozen(claims, authorization)
    if frozen:
        state = {k: "locked" for k in state}
    cert = await CERT.find_one({"uid": claims["uid"]})
    asyncio.create_task(_storage_alert())
    return {"access": access, "frozen": frozen, **(await _person(claims)), "state": state,
            "done": sum(1 for v in state.values() if v == "done"), "total": len(lessons),
            "examUnlocked": access and not frozen and bool(lessons) and (prog.get("passed") or all(v == "done" for v in state.values())),
            "passed": bool(prog.get("passed")), "bestScore": prog.get("bestScore"), "attempts": len(prog.get("attempts", [])),
            "certificate": {"number": cert["number"], "issued": cert["issued"], "sentAt": cert.get("sentAt")} if cert else None}


def _secret_sync(doc):
    return doc["value"].encode()


async def _secret():
    doc = await META.find_one({"_id": "video_secret"})
    if not doc:
        doc = {"_id": "video_secret", "value": secrets.token_hex(32)}
        await META.update_one({"_id": "video_secret"}, {"$setOnInsert": doc}, upsert=True)
        doc = await META.find_one({"_id": "video_secret"})
    return _secret_sync(doc)


async def _sign(vid, exp):
    return hmac.new(await _secret(), f"{vid}.{exp}".encode(), hashlib.sha256).hexdigest()[:40]


async def _video_out(video):
    if not video:
        return None
    if video["kind"] == "youtube":
        return {"kind": "youtube", "youtubeId": video["youtubeId"]}
    exp = (int(time.time()) // 3600 + 9) * 3600
    return {"kind": "upload", "url": f"/api/academy/video/{video['videoId']}?exp={exp}&sig={await _sign(video['videoId'], exp)}"}


async def _open_lesson(lid, uid):
    lessons = await _lessons()
    les = next((x for x in lessons if x["id"] == lid), None)
    if not les:
        raise HTTPException(404, "This part was not found.")
    prog = await _progress(uid)
    st = _state(lessons, prog)[lid]
    if st == "locked":
        raise HTTPException(403, "Finish the earlier parts first." if les.get("video") else "The video for this part is being added. It will open as soon as it is ready.")
    return les, lessons, prog, st


@router.get("/lessons/{lid}")
async def lesson(lid: str, claims: dict = Depends(_learner)):
    les, lessons, prog, st = await _open_lesson(lid, claims["uid"])
    started = prog.get("started", {}).get(lid)
    if not started:
        started = _now().isoformat()
        await PROG.update_one({"_id": claims["uid"]}, {"$set": {f"started.{lid}": started}}, upsert=True)
    idx = lessons.index(les)
    return {"id": lid, "n": idx + 1, "total": len(lessons), "title": les["title"], "body": les.get("body", ""),
            "byBrain": les.get("bodySource") == "brain", "video": await _video_out(les.get("video")),
            "done": st == "done", "minSeconds": MIN_SECONDS,
            "elapsed": int((_now() - datetime.fromisoformat(started)).total_seconds()),
            "nextId": lessons[idx + 1]["id"] if idx + 1 < len(lessons) else None}


@router.post("/lessons/{lid}/complete")
async def complete(lid: str, claims: dict = Depends(_learner)):
    _les, _l, prog, st = await _open_lesson(lid, claims["uid"])
    if st != "done" and not _les.get("video"):
        raise HTTPException(400, "This part can be marked as done after its video is added.")
    if st != "done":
        started = prog.get("started", {}).get(lid)
        if not started or (_now() - datetime.fromisoformat(started)).total_seconds() < MIN_SECONDS - 5:
            raise HTTPException(400, "Please spend at least 3 minutes on this part before marking it as done.")
        await PROG.update_one({"_id": claims["uid"]}, {"$set": {f"done.{lid}": _now().isoformat()}}, upsert=True)
    return {"ok": True}


class AskIn(BaseModel):
    question: str


@router.post("/lessons/{lid}/ask")
async def ask(lid: str, body: AskIn, claims: dict = Depends(_learner)):
    les, *_ = await _open_lesson(lid, claims["uid"])
    q = (body.question or "").strip()[:500]
    if len(q) < 3:
        raise HTTPException(400, "Please type your question.")
    out = await llm_util.generate(BRAIN, f"The student is studying the course part \"{les['title']}\".\nNotes:\n{les.get('body', '')}\n\n"
                                  f"Student question: {q}\n\nAnswer in 3 to 6 short, clear sentences.", session=f"academy-ask-{claims['uid']}-{lid}")
    if not out:
        raise HTTPException(503, "The Brain is busy right now. Please try again in a moment.")
    return {"answer": out}


# ---------------- Exam ----------------
async def _exam_ready(uid):
    lessons, prog = await _lessons(), await _progress(uid)
    if not prog.get("passed") and not (lessons and all(v == "done" for v in _state(lessons, prog).values())):
        raise HTTPException(403, "Complete every part of the course to open the exam.")
    return prog


@router.get("/exam")
async def exam(claims: dict = Depends(_learner)):
    await _exam_ready(claims["uid"])
    return {"passPct": PASS_PCT, "questions": [{"id": q["id"], "category": q["category"], "question": q["question"],
                                                "options": q["options"]} for q in await _questions()]}


class ExamIn(BaseModel):
    answers: dict


@router.post("/exam/submit")
async def submit(body: ExamIn, claims: dict = Depends(_learner)):
    prog = await _exam_ready(claims["uid"])
    qs = await _questions()
    if not qs:
        raise HTTPException(400, "The exam is not ready yet.")
    review, cats = [], {}
    for q in qs:
        mine = body.answers.get(q["id"])
        ok = mine == q["answer"]
        c = cats.setdefault(q["category"], {"category": q["category"], "correct": 0, "total": 0})
        c["total"] += 1
        c["correct"] += 1 if ok else 0
        review.append({"id": q["id"], "category": q["category"], "question": q["question"], "options": q["options"],
                       "yours": mine, "answer": q["answer"], "correct": ok, "explanation": q.get("explanation", "")})
    correct = sum(1 for r in review if r["correct"])
    score = round(correct * 100 / len(qs))
    passed = correct * 100 >= PASS_PCT * len(qs)
    uid = claims["uid"]
    await PROG.update_one({"_id": uid}, {
        "$push": {"attempts": {"at": _now().isoformat(), "score": score, "passed": passed}},
        "$set": {"passed": bool(prog.get("passed") or passed), "bestScore": max(score, prog.get("bestScore") or 0)}}, upsert=True)
    cert = None
    if passed:
        cert = await _ensure_cert(claims, max(score, prog.get("bestScore") or 0))
    weak = [c["category"] for c in cats.values() if c["correct"] < c["total"]]
    coach = await llm_util.generate(BRAIN, (
        f"A student scored {score}% ({correct} of {len(qs)}) in the import export exam; pass mark is {PASS_PCT}%. "
        f"Weak areas: {', '.join(weak) or 'none'}. Wrong questions: {'; '.join(r['question'] for r in review if not r['correct'])[:1500] or 'none'}. "
        "Give short personal feedback in 3 to 4 sentences: what they did well, what to revise and one next step."),
        session=f"academy-coach-{uid}") if len(qs) else None
    return {"score": score, "correct": correct, "total": len(qs), "passed": passed, "passPct": PASS_PCT,
            "categories": list(cats.values()), "review": review, "coach": coach,
            "certificate": {"number": cert["number"], "issued": cert["issued"]} if cert else None}


# ---------------- Certificate ----------------
async def _ensure_cert(claims, score):
    cert = await CERT.find_one({"uid": claims["uid"]})
    if cert:
        return cert
    seq = await META.find_one_and_update({"_id": "cert_seq"}, {"$inc": {"n": 1}}, upsert=True, return_document=True)
    person = await _person(claims)
    cert = {"_id": uuid.uuid4().hex, "uid": claims["uid"], "number": f"VAM-IE-{_now().year}-{seq['n']:05d}",
            "name": person["name"] or person["email"].split("@")[0], "email": person["email"], "score": score,
            "issued": _now().strftime("%d %B %Y"), "issuedAt": _now().isoformat()}
    await CERT.insert_one(cert)
    return cert


async def _my_cert(claims):
    cert = await CERT.find_one({"uid": claims["uid"]})
    if not cert:
        raise HTTPException(404, "Pass the exam to get your certificate.")
    return cert, build_certificate(cert["name"], cert["number"], cert["issued"], cert["score"], COURSE)


@router.post("/certificate/send")
async def send_certificate(claims: dict = Depends(_learner)):
    cert, pdf = await _my_cert(claims)
    email = (await _person(claims))["email"]
    if not email:
        raise HTTPException(400, "Your account has no registered email address.")
    res = await emailer.send("academy_certificate", email, {"name": cert["name"], "number": cert["number"], "score": cert["score"],
                                                            "issued": cert["issued"], "course": COURSE},
                             attachments=[{"filename": f"Vametra-Certificate-{cert['number']}.pdf", "content": pdf}])
    if not res.get("sent"):
        raise HTTPException(502, "We could not send the email just now. Please try again in a minute.")
    await CERT.update_one({"_id": cert["_id"]}, {"$set": {"sentAt": _now().isoformat(), "email": email}})
    return {"ok": True, "email": email}


@router.get("/certificate/download")
async def download_certificate(claims: dict = Depends(_learner)):
    cert, pdf = await _my_cert(claims)
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="Vametra-Certificate-{cert["number"]}.pdf"'})


emailer.BUILDERS["academy_certificate"] = lambda c: (
    f"Your Vametra AI certificate · {c.get('course', '')}", emailer._shell(
        "Congratulations, you passed!",
        f"<p>Hi {c.get('name', 'there')},</p><p>You have completed the <b>{c.get('course', '')}</b> and passed the final exam. "
        f"Your certificate is attached to this email as a PDF.</p>"
        + emailer._detail_table([("Certificate No.", c.get("number")), ("Name on certificate", c.get("name")),
                                 ("Exam score", f"{c.get('score')}%"), ("Date of issue", c.get("issued"))])
        + "<p>You can now watch any part of the course again at any time.</p>",
        "Open the Academy", f"{emailer.SITE}/academy"))
emailer.BUILDERS["academy_storage_alert"] = lambda c: (
    "[Vametra AI] 500 users onboarded: should we add cloud storage now?", emailer._shell(
        "Time to review video storage",
        "<p>Hi Vaibhav,</p><p>We now have 500 users onboarded. Should we add cloud storage now, since we have load on the "
        "website? Here are the details:</p>"
        + emailer._detail_table([("Users onboarded", c.get("users")), ("Active subscribers", c.get("subscribers")),
                                 ("Course learners", c.get("learners")), ("Certificates issued", c.get("certificates")),
                                 ("Uploaded videos", c.get("videos")), ("Video storage used", c.get("videoSize")),
                                 ("YouTube videos", c.get("youtube"))])
        + "<p>Reply to the builder with a yes to move course videos to dedicated cloud storage with a CDN.</p>",
        "Open admin", f"{emailer.SITE}/admin-cms"))


async def _stats():
    vids = await VID.find({}, {"size": 1}).to_list(2000)
    size = sum(v.get("size", 0) for v in vids)
    return {"users": max(await db.users.count_documents({}), await db.do_users_cache.count_documents({})),
            "subscribers": await db.subscriptions.count_documents({"status": "active"}),
            "learners": await PROG.count_documents({}), "passed": await PROG.count_documents({"passed": True}),
            "certificates": await CERT.count_documents({}), "videos": len(vids),
            "videoSize": f"{size / 1024 / 1024:.0f} MB", "youtube": await LES.count_documents({"video.kind": "youtube"})}


_alert_checked = 0.0


async def _storage_alert():
    global _alert_checked
    if time.time() - _alert_checked < 3600:
        return
    _alert_checked = time.time()
    try:
        if await META.find_one({"_id": "storage_alert"}):
            return
        s = await _stats()
        if s["users"] < 500:
            return
        res = await emailer.notify_admin("academy_storage_alert", s)
        if res.get("sent"):
            await META.insert_one({"_id": "storage_alert", "at": _now().isoformat(), "stats": s})
    except Exception as exc:
        logging.warning("academy storage alert failed: %s", exc)


emailer.BUILDERS["academy_batch_open"] = lambda c: (
    f"Your batch has started · {COURSE}", emailer._shell(
        "Your import export course is now open",
        f"<p style='margin:0 0 14px;'>Hi {emailer._esc(c.get('name') or 'there')},</p>"
        f"<p style='margin:0 0 14px;'>Your batch of the <strong>{COURSE}</strong> has started. All the videos, the Vametra Brain notes, "
        "the exam and your certificate are open for you from now.</p>"
        "<p style='margin:0;'>Sign in with your registered email and start with Part 1.</p>",
        "Start Part 1", f"{emailer.SITE}/academy?tab=learn"))


async def _batch_mails():
    """Once per batch start: email every enrolled user (admin in CC). Claimed per user so restarts never resend."""
    starts = (await _batch())["startsAt"]
    if not starts:
        return 0
    age = (_now() - datetime.fromisoformat(starts)).total_seconds()
    if age < 0 or age > 86400:
        return 0
    sent = 0
    async for s in db.subscriptions.find({"status": "active"}, {"owner": 1, "until": 1}):
        try:
            if datetime.fromisoformat(s["until"]) <= _now():
                continue
        except Exception:
            continue
        person = await _person({"uid": s["owner"]})
        if not person["email"]:
            continue
        key = f"{starts}|{s['owner']}"
        try:
            await db.academy_batch_mails.insert_one({"_id": key, "email": person["email"], "at": _now().isoformat()})
        except Exception:
            continue
        res = await emailer.send("academy_batch_open", person["email"], {"name": person["name"]},
                                 cc=[emailer.ADMIN_EMAIL] if emailer.ADMIN_EMAIL else None)
        if res.get("sent"):
            sent += 1
        else:
            await db.academy_batch_mails.delete_one({"_id": key})
        await asyncio.sleep(0.6)
    return sent


async def _batch_mail_loop():
    while True:
        try:
            await _batch_mails()
        except Exception as exc:
            logging.warning("academy batch mail failed: %s", exc)
        await asyncio.sleep(60)


async def _alert_loop():
    while True:
        await _storage_alert()
        await asyncio.sleep(6 * 3600)


# ---------------- Video streaming (chunked objects, Range support) ----------------
CACHE_MAX = 300 * 1024 * 1024


def _prune_cache():
    files = []
    for root, _d, names in os.walk(CACHE_DIR):
        for n in names:
            try:
                st = os.stat(os.path.join(root, n))
                files.append((st.st_atime, st.st_size, os.path.join(root, n)))
            except OSError:
                pass
    total = sum(f[1] for f in files)
    for _at, size, path in sorted(files):
        if total <= CACHE_MAX:
            break
        try:
            os.remove(path)
            total -= size
        except OSError:
            pass


def _chunk_bytes(vid, i):
    path = os.path.join(CACHE_DIR, vid, str(i))
    if os.path.exists(path):
        with open(path, "rb") as f:
            return f.read()
    data, _ = get_provider().get(f"{APP_NAME}/academy/videos/{vid}/{i}.bin")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{uuid.uuid4().hex}"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)
    _prune_cache()
    return data


@router.get("/video/{vid}")
async def video(vid: str, exp: int, sig: str, request: Request):
    if exp < time.time() or not hmac.compare_digest(sig, await _sign(vid, exp)):
        raise HTTPException(403, "This video link has expired. Please reload the page.")
    v = await VID.find_one({"_id": vid, "ready": True})
    if not v:
        raise HTTPException(404, "Video not found")
    size, ctype = v["size"], v.get("contentType") or "video/mp4"
    base = {"Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600"}
    m = re.match(r"bytes=(\d*)-(\d*)", request.headers.get("range", ""))
    if not m:
        async def gen():
            for i in range(v["chunks"]):
                yield await asyncio.to_thread(_chunk_bytes, vid, i)
        return StreamingResponse(gen(), media_type=ctype, headers={**base, "Content-Length": str(size)})
    start = int(m.group(1)) if m.group(1) else max(0, size - int(m.group(2) or 0))
    if start >= size:
        return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
    i = start // CHUNK
    end = min(int(m.group(2)) if m.group(1) and m.group(2) else size - 1, (i + 1) * CHUNK - 1, size - 1)
    data = await asyncio.to_thread(_chunk_bytes, vid, i)
    part = data[start - i * CHUNK:end - i * CHUNK + 1]
    return Response(part, status_code=206, media_type=ctype,
                    headers={**base, "Content-Range": f"bytes {start}-{end}/{size}", "Content-Length": str(len(part))})


# ---------------- Admin ----------------
admin = APIRouter(prefix="/academy/admin", dependencies=[Depends(require_admin)])


@admin.get("")
async def admin_all():
    vids = {v["_id"]: v for v in await VID.find({}).to_list(2000)}
    lessons = []
    for x in await _lessons(active=False):
        x = _pub(x)
        if (x.get("video") or {}).get("kind") == "upload":
            v = vids.get(x["video"]["videoId"]) or {}
            x["video"] = {**x["video"], "filename": v.get("filename"), "size": v.get("size")}
        lessons.append(x)
    return {"lessons": lessons, "questions": [_pub(q) for q in await _questions(active=False)], "stats": await _stats(),
            "chunk": CHUNK, "maxVideo": MAX_VIDEO, "batch": await _batch_admin()}


async def _batch_admin():
    b = await _batch()
    enrolled = 0
    async for s in db.subscriptions.find({"status": "active"}, {"until": 1}):
        try:
            enrolled += datetime.fromisoformat(s["until"]) > _now()
        except Exception:
            pass
    ist = datetime.fromisoformat(b["startsAt"]).astimezone(IST).strftime("%Y-%m-%dT%H:%M") if b["startsAt"] else ""
    return {**b, "ist": ist, "enrolled": enrolled}


class BatchIn(BaseModel):
    ist: str = ""


@admin.put("/batch")
async def set_batch(body: BatchIn):
    """Admin types the start date and time in IST; stored as UTC. Empty clears it (course open)."""
    starts = ""
    if body.ist.strip():
        try:
            starts = datetime.strptime(body.ist.strip()[:16], "%Y-%m-%dT%H:%M").replace(tzinfo=IST).astimezone(timezone.utc).isoformat()
        except ValueError:
            raise HTTPException(400, "Enter a valid date and time.")
    await META.update_one({"_id": "batch"}, {"$set": {"startsAt": starts}}, upsert=True)
    return await _batch_admin()


class LessonIn(BaseModel):
    title: Optional[str] = None
    summary: Optional[str] = None
    body: Optional[str] = None
    order: Optional[float] = None
    active: Optional[bool] = None
    youtube: Optional[str] = None
    removeVideo: Optional[bool] = None


def _youtube_id(link):
    m = re.search(r"(?:v=|youtu\.be/|embed/|shorts/|live/)([A-Za-z0-9_-]{11})", link or "") or re.fullmatch(r"([A-Za-z0-9_-]{11})", (link or "").strip())
    if not m:
        raise HTTPException(400, "That does not look like a YouTube link.")
    return m.group(1)


def _lesson_patch(body: LessonIn):
    patch = {k: v for k, v in body.model_dump().items() if v is not None and k in ("title", "summary", "body", "order", "active")}
    if "body" in patch:
        patch["bodySource"] = "admin"
    if body.youtube:
        patch["video"] = {"kind": "youtube", "youtubeId": _youtube_id(body.youtube)}
    elif body.removeVideo:
        patch["video"] = None
    return patch


@admin.post("/lessons")
async def add_lesson(body: LessonIn):
    if not (body.title or "").strip():
        raise HTTPException(400, "Please type the name of this part.")
    last = await LES.find_one(sort=[("order", -1)])
    lid = f"p{uuid.uuid4().hex[:8]}"
    doc = {"_id": lid, "id": lid, "order": (last or {}).get("order", 0) + 1, "summary": "", "body": "", "bodySource": "admin",
           "video": None, "active": True, **_lesson_patch(body)}
    await LES.insert_one(doc)
    return _pub(doc)


@admin.put("/lessons/{lid}")
async def edit_lesson(lid: str, body: LessonIn):
    res = await LES.update_one({"_id": lid}, {"$set": _lesson_patch(body)})
    if not res.matched_count:
        raise HTTPException(404, "Part not found")
    return _pub(await LES.find_one({"_id": lid}))


@admin.delete("/lessons/{lid}")
async def delete_lesson(lid: str):
    await LES.update_one({"_id": lid}, {"$set": {"deleted": True, "active": False}})
    return {"ok": True}


@admin.post("/lessons/{lid}/brain")
async def brain_notes(lid: str):
    les = await LES.find_one({"_id": lid})
    if not les:
        raise HTTPException(404, "Part not found")
    body = await _brain_body(les["title"], les.get("summary", ""))
    if not body:
        raise HTTPException(503, "The Brain could not write the notes just now. Please try again.")
    await LES.update_one({"_id": lid}, {"$set": {"body": body, "bodySource": "brain"}})
    return {"body": body}


@admin.post("/lessons/{lid}/video")
async def upload_chunk(lid: str, uploadId: str = Form(...), index: int = Form(...), total: int = Form(...),
                       size: int = Form(...), filename: str = Form(""), contentType: str = Form("video/mp4"),
                       file: UploadFile = File(...)):
    if not re.fullmatch(r"[a-f0-9]{32}", uploadId) or total < 1 or index < 0 or index >= total:
        raise HTTPException(400, "Invalid upload.")
    if size > MAX_VIDEO or total > MAX_VIDEO // CHUNK + 1:
        raise HTTPException(413, "This video is too large (max 600 MB).")
    if not await LES.find_one({"_id": lid}):
        raise HTTPException(404, "Part not found")
    data = await file.read()
    if len(data) > CHUNK or (index < total - 1 and len(data) != CHUNK):
        raise HTTPException(400, "Invalid chunk size.")
    try:
        await asyncio.to_thread(get_provider().put, f"{APP_NAME}/academy/videos/{uploadId}/{index}.bin", data, "application/octet-stream")
    except Exception as exc:
        logging.error("academy video chunk failed: %s", exc)
        raise HTTPException(502, "Upload failed. Please retry.")
    await VID.update_one({"_id": uploadId}, {"$set": {"size": size, "chunks": total, "filename": filename[:200],
                                                    "contentType": contentType if contentType.startswith("video/") else "video/mp4",
                                                    "lesson": lid, "updatedAt": _now().isoformat()},
                                           "$addToSet": {"got": index}}, upsert=True)
    v = await VID.find_one({"_id": uploadId})
    if len(v.get("got", [])) < total:
        return {"ok": True, "done": False}
    await VID.update_one({"_id": uploadId}, {"$set": {"ready": True}})
    await LES.update_one({"_id": lid}, {"$set": {"video": {"kind": "upload", "videoId": uploadId}}})
    return {"ok": True, "done": True}


class QuestionIn(BaseModel):
    category: str
    question: str
    options: list[str]
    answer: int
    explanation: str = ""
    order: Optional[float] = None
    active: bool = True


def _q_doc(body: QuestionIn):
    kept = [(i, o.strip()) for i, o in enumerate(body.options) if o and o.strip()]
    opts = [o for _, o in kept]
    answer = next((n for n, (i, _) in enumerate(kept) if i == body.answer), None)
    if not body.question.strip() or len(opts) < 2 or answer is None:
        raise HTTPException(400, "A question needs its text, at least 2 options and a correct answer that is not blank.")
    return {"category": body.category.strip() or "General", "question": body.question.strip(), "options": opts,
            "answer": answer, "explanation": body.explanation.strip(), "active": body.active}


@admin.post("/questions")
async def add_question(body: QuestionIn):
    last = await QS.find_one(sort=[("order", -1)])
    qid = f"q{uuid.uuid4().hex[:8]}"
    doc = {"_id": qid, "id": qid, "order": body.order if body.order is not None else (last or {}).get("order", 0) + 1, **_q_doc(body)}
    await QS.insert_one(doc)
    return _pub(doc)


@admin.put("/questions/{qid}")
async def edit_question(qid: str, body: QuestionIn):
    patch = _q_doc(body)
    if body.order is not None:
        patch["order"] = body.order
    res = await QS.update_one({"_id": qid}, {"$set": patch})
    if not res.matched_count:
        raise HTTPException(404, "Question not found")
    return _pub(await QS.find_one({"_id": qid}))


@admin.delete("/questions/{qid}")
async def delete_question(qid: str):
    await QS.update_one({"_id": qid}, {"$set": {"deleted": True, "active": False}})
    return {"ok": True}


class SuggestIn(BaseModel):
    topic: str


@admin.post("/questions/brain")
async def brain_question(body: SuggestIn):
    out = await llm_util.generate_json(BRAIN, (
        f"Write one multiple choice exam question for an import export course on the topic: {body.topic[:200]}. "
        'JSON shape: {"question": str, "options": [4 strings], "answer": index of correct option (0-3), "explanation": one sentence}.'),
        session=f"academy-q-{uuid.uuid4().hex[:8]}")
    if not isinstance(out, dict) or not out.get("question") or len(out.get("options") or []) < 2:
        raise HTTPException(503, "The Brain could not write a question just now. Please try again.")
    return {"question": str(out["question"]), "options": [str(o) for o in out["options"]][:4],
            "answer": int(out.get("answer") or 0), "explanation": str(out.get("explanation") or "")}
