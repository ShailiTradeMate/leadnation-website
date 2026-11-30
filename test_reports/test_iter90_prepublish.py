# Iteration 90 — pre-publish health check: VBIE scheduler, approved sources, emails, SEO, engines
import os
import re
import time
from datetime import datetime, timezone, timedelta

import pytest
import requests
from dotenv import dotenv_values

FE_ENV = dotenv_values('/app/frontend/.env')
BE_ENV = dotenv_values('/app/backend/.env')
BASE_URL = FE_ENV['REACT_APP_BACKEND_URL'].rstrip('/')
API = f"{BASE_URL}/api"
ADMIN = {"X-Admin-Token": BE_ENV['ADMIN_TOKEN']}
APPROVED = {"eu_ted", "uk_companies_house", "cid_canada", "no_brreg", "cz_ares", "gleif", "trade_gov_csl"}
EXPECTED_JOBS = {"weekly_full", "daily_brain", "monthly_bulk", "src:eu_ted", "src:uk_companies_house",
                 "src:cid_canada", "src:no_brreg", "src:cz_ares"}
LEAD_STATE = {}


def _get(path, admin=False, **kw):
    return requests.get(f"{API}{path}", headers=ADMIN if admin else {}, timeout=60, **kw)


# ---------------- VBIE scheduler (fixed bug) ----------------
class TestVbieScheduler:
    def test_health_and_ticks_increase(self):
        r1 = _get("/buyers/admin/engine/health", admin=True)
        assert r1.status_code == 200, r1.text[:300]
        h1 = r1.json()
        print("health1", {k: h1.get(k) for k in ("status", "ticks", "last_tick_at", "boot_at", "last_error",
                                                   "jobs_total", "jobs_enabled", "jobs_failing", "jobs_retrying")})
        assert h1["status"] == "healthy"
        jobs = {j["_id"]: j for j in h1["jobs"]}
        assert set(jobs) == EXPECTED_JOBS, set(jobs)
        assert all(j.get("enabled") for j in jobs.values())
        for jid, j in jobs.items():
            print(jid, j.get("running"), j.get("running_since"), j.get("last_status"), j.get("next_due_at"))
            assert not (j.get("running") and j.get("last_status") == "reclaimed")
        running_now = [j for j in jobs.values() if j.get("running")]
        time.sleep(62)
        h2 = _get("/buyers/admin/engine/health", admin=True).json()
        print("ticks", h1["ticks"], "->", h2["ticks"], "running_during:", [j["_id"] for j in running_now])
        assert h2["status"] == "healthy"
        assert h2["ticks"] > h1["ticks"]

    def test_history_has_daily_brain_today(self):
        r = _get("/buyers/admin/engine/history", admin=True)
        assert r.status_code == 200
        d = r.json()
        runs = d.get("history") or d.get("runs") or d.get("items") or (d if isinstance(d, list) else [])
        assert runs, d
        for x in runs[:10]:
            print(x.get("job"), x.get("status"), x.get("started_at"), x.get("finished_at"), x.get("catchup"))
        db_runs = [x for x in runs if x.get("job") == "daily_brain" and str(x.get("started_at", "")).startswith("2026-11-30")]
        assert db_runs, "no 2026-11-30 daily_brain run"
        assert db_runs[0]["status"] in ("running", "success"), db_runs[0]


# ---------------- Approved-source filter ----------------
class TestApprovedSources:
    def test_legal_matrix(self):
        r = _get("/buyers/admin/legal", admin=True)
        assert r.status_code == 200
        src = r.json()["sources"]
        approved = {k for k, v in src.items() if v.get("approved")}
        print("approved", sorted(approved), "pending", sorted(set(src) - approved))
        assert approved == APPROVED

    def test_engine_status_schedule(self):
        r = _get("/buyers/admin/engine/status", admin=True)
        assert r.status_code == 200
        d = r.json()
        print("schedule", d.get("schedule"))
        assert (d.get("schedule") or {}).get("enabled") is True
        assert d.get("cycles"), "cycles empty"

    def test_buyers_provenance_approved(self):
        r = _get("/buyers/admin/list", admin=True, params={"limit": 5})
        assert r.status_code == 200
        d = r.json()
        items = d.get("items") or d.get("buyers") or []
        assert items, d
        bad = []
        for b in items:
            sids = {p.get("source_id") or p.get("source") for p in (b.get("provenance") or [])}
            print(b.get("geid"), b.get("legal_name"), sids)
            bad += [s for s in sids if s and s not in APPROVED]
        assert not bad, bad


# ---------------- Emails ----------------
class TestEmails:
    def test_events_engine_status(self):
        r = _get("/events/engine/status")
        assert r.status_code == 200
        print("events/engine/status", r.text[:600])
        assert "resend" in r.text.lower()

    def test_lead_and_resend_delivery(self):
        t0 = datetime.now(timezone.utc) - timedelta(seconds=30)
        r = requests.post(f"{API}/leads", json={"name": "Health Check", "email": "healthcheck@example.com",
                                                 "message": "pre-publish check – ignore", "source": "contact-page"}, timeout=60)
        assert r.status_code == 200, r.text
        LEAD_STATE["id"] = r.json()["id"]
        print("lead id", LEAD_STATE["id"])
        hdr = {"Authorization": f"Bearer {BE_ENV['RESEND_API_KEY']}"}
        found = None
        for _ in range(12):
            time.sleep(5)
            rr = requests.get("https://api.resend.com/emails", params={"limit": 5}, headers=hdr, timeout=30)
            if rr.status_code != 200:
                print("resend list", rr.status_code, rr.text[:200])
                continue
            for e in rr.json().get("data", []):
                ca = datetime.fromisoformat(e["created_at"].replace(" ", "T").replace("+00", "+00:00"))
                if ca >= t0 and BE_ENV['ADMIN_EMAIL'] in (e.get("to") or []):
                    found = e
            if found and found.get("last_event") in ("delivered", "sent"):
                break
        print("resend", found and {k: found.get(k) for k in ("id", "to", "subject", "last_event", "created_at")})
        assert found, "no Resend email to ADMIN_EMAIL found"
        assert found.get("last_event") in ("delivered", "sent")


# ---------------- SEO ----------------
class TestSeo:
    def test_sitemap(self):
        r = _get("/sitemap.xml")
        assert r.status_code == 200
        n = r.text.count("<loc>")
        print("sitemap locs", n, "X-Sitemap-Urls", r.headers.get("X-Sitemap-Urls"))
        assert 900 <= n <= 1100
        assert r.headers.get("X-Sitemap-Urls")

    def test_warm_status(self):
        r = _get("/seo/warm-status", admin=True)
        assert r.status_code == 200
        d = r.json()
        print("pageCache", d.get("pageCache"))
        print("matrix", d.get("matrix"))
        print("prerender", d.get("prerender"))
        pc = d.get("pageCache") or {}
        m = d.get("matrix") or {}
        assert m.get("partial") is False
        assert m.get("rows") == 440 or m.get("total") == 440, m

    def test_robots(self):
        r = requests.get(f"{API}/robots.txt", timeout=30)
        if r.status_code != 200 or "sitemap" not in r.text.lower():
            r = requests.get(f"{BASE_URL}/robots.txt", timeout=30)
        print("robots", r.status_code, r.text[:300])
        assert r.status_code == 200 and "sitemap" in r.text.lower()

    def test_page_data(self):
        r = _get("/seo/page-data/agarbatti/bangladesh")
        assert r.status_code == 200
        d = r.json()
        keys = set(d.keys()) | set((d.get("sections") or {}).keys())
        print("page-data keys", sorted(keys))
        for k in ("duty", "demand", "buyers"):
            assert k in keys

    def test_googlebot_prerender(self):
        t = time.time()
        r = requests.get(f"{BASE_URL}/export/agarbatti/to/bangladesh", timeout=30,
                         headers={"User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"})
        el = time.time() - t
        print("googlebot", r.status_code, round(el, 2), len(r.text), re.search(r"<title>(.*?)</title>", r.text, re.S))
        assert r.status_code == 200 and "<html" in r.text.lower() and el < 5


# ---------------- Engines ----------------
class TestEngines:
    def test_trade_intel(self):
        s = _get("/trade-intel/status").json()
        print("ti status", s)
        assert s.get("ok") is True and s.get("comtradeEnabled") is True
        st = _get("/trade-intel/stats", params={"hs": "330741"}).json()
        assert st.get("ok") is True

    def test_news(self):
        f = _get("/news/feed")
        assert f.status_code == 200
        d = f.json()
        items = d.get("items") or []
        print("news items", len(items))
        assert len(items) > 0
        s = _get("/news/status")
        print("news status", s.status_code, s.text[:300])
        assert s.status_code == 200

    def test_expo_list(self):
        r = _get("/events/list")
        assert r.status_code == 200
        d = r.json()
        items = d.get("items") or d.get("events") or []
        print("events", len(items), d.get("total"))
        assert len(items) > 0

    def test_duty_meta(self):
        d = _get("/duty/meta").json()
        print("duty meta", {k: v for k, v in d.items() if "efresh" in k or "updated" in k.lower()})
        lr = d.get("lastRefresh") or d.get("last_refresh")
        assert lr
        ts = datetime.fromisoformat(str(lr).replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        assert datetime.now(timezone.utc) - ts < timedelta(days=7)

    def test_marketing_overview(self):
        r = _get("/admin/marketing/overview", admin=True, params={"range": "last_7d"})
        assert r.status_code == 200
        d = r.json()
        print("marketing", d.get("windsorConfigured"), d.get("errors"))
        assert d.get("windsorConfigured") is True
        assert not d.get("errors")

    def test_meta_status(self):
        r = _get("/admin/meta/status", admin=True)
        assert r.status_code == 200
        d = r.json()
        print("meta status", {k: v for k, v in d.items() if k != "accounts"})
        assert d.get("ok") is True
