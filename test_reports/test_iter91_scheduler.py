# Iteration 91: VBIE scheduler starvation fix — health/heartbeat, history cleanup, schedule<->cron sync, legal revocation
import os, time, json, requests
from datetime import datetime, timezone, timedelta
from dotenv import dotenv_values

BASE = dotenv_values('/app/frontend/.env')['REACT_APP_BACKEND_URL'].rstrip('/')
TOK = dotenv_values('/app/backend/.env')['ADMIN_TOKEN']
H = {"X-Admin-Token": TOK, "Content-Type": "application/json"}
A = f"{BASE}/api/buyers/admin"
R = {}


def g(p, **kw):
    return requests.get(f"{A}{p}", headers=H, timeout=60, **kw)


def post(p, body=None):
    return requests.post(f"{A}{p}", headers=H, json=body or {}, timeout=60)


def put(p, body):
    return requests.put(f"{A}{p}", headers=H, json=body, timeout=60)


def jobs(h):
    return {j["_id"]: j for j in h["jobs"]}


def log(name, ok, info=""):
    R[name] = ok
    print(("PASS " if ok else "FAIL ") + name, info)


def next_daily(hour, minute):
    now = datetime.now(timezone.utc)
    t = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if t <= now:
        t += timedelta(days=1)
    return t


def main():
    step = os.environ.get("STEP", "all")
    if step in ("all", "health"):
        h1 = g("/engine/health").json()
        print("health1", h1["status"], h1["ticks"], h1["last_tick_at"], h1["jobs_total"], h1["jobs_enabled"])
        for j in h1["jobs"]:
            print("  ", j["_id"], "en", j.get("enabled"), "run", j.get("running"), j.get("last_status"),
                  "hb", j.get("running_heartbeat"), "due", j.get("next_due_at"), "cron", j.get("cron"),
                  "last", j.get("last_run_at"))
        log("health_status_healthy", h1["status"] == "healthy")
        log("8_jobs_all_enabled", h1["jobs_total"] == 8 and h1["jobs_enabled"] == 8,
            f"{h1['jobs_total']}/{h1['jobs_enabled']}")
        cutoff = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
        stale = [j["_id"] for j in h1["jobs"] if j.get("running") and (j.get("running_heartbeat") or "") < cutoff]
        log("no_stale_running_lock", not stale, stale)
        running = {j["_id"] for j in h1["jobs"] if j.get("running")}
        hist = g("/engine/history", params={"limit": 200}).json()["history"]
        bad = [(r["job"], r["started_at"]) for r in hist if r.get("status") == "running" and r["job"] not in running]
        log("no_orphan_running_history", not bad, bad)
        ab = [r for r in hist if r.get("status") == "aborted"]
        print("aborted rows:", len(ab), [(r["job"], r.get("error")) for r in ab[:5]])
        log("aborted_rows_have_restart_text", all(("restart" in (r.get("error") or "") or "redeploy" in (r.get("error") or "")) for r in ab))
        print("sleeping 65s for heartbeat...")
        time.sleep(65)
        h2 = g("/engine/health").json()
        d = (h2["ticks"] or 0) - (h1["ticks"] or 0)
        log("ticks_increase_by_2", d in (2, 3), f"delta={d}")
        log("health2_healthy", h2["status"] == "healthy")
        for jid in running:
            j2 = jobs(h2).get(jid, {})
            if j2.get("running"):
                log(f"heartbeat_advances_{jid}", j2.get("running_heartbeat") > jobs(h1)[jid].get("running_heartbeat", ""),
                    j2.get("running_heartbeat"))

    if step in ("all", "schedule"):
        s = g("/schedule").json()
        print("schedule", s.get("daily"), s.get("weekly"), s.get("monthly"))
        jb = jobs(g("/engine/health").json())
        log("daily_cron_sync", jb["daily_brain"]["cron"] == s["daily"], jb["daily_brain"]["cron"])
        log("weekly_cron_sync", jb["weekly_full"]["cron"] == s["weekly"] or jb["weekly_full"].get("running"),
            jb["weekly_full"]["cron"])
        log("monthly_cron_sync", jb["monthly_bulk"]["cron"] == s["monthly"], jb["monthly_bulk"]["cron"])
        r = put("/schedule", {"daily": {"hour": 3, "minute": 15}})
        log("put_schedule_200", r.status_code == 200, r.status_code)
        jb = jobs(g("/engine/health").json())
        db_ = jb["daily_brain"]
        exp = next_daily(3, 15)
        log("daily_cron_3_15", db_["cron"] == {"hour": 3, "minute": 15}, db_["cron"])
        log("daily_next_due_3_15", datetime.fromisoformat(db_["next_due_at"]) == exp, f"{db_['next_due_at']} vs {exp}")
        r = put("/schedule", {"daily": {"hour": 3, "minute": 0}})
        log("restore_put_200", r.status_code == 200)
        jb = jobs(g("/engine/health").json())
        db_ = jb["daily_brain"]
        log("daily_restored_3_00", db_["cron"] == {"hour": 3, "minute": 0} and
            datetime.fromisoformat(db_["next_due_at"]) == next_daily(3, 0), f"{db_['cron']} {db_['next_due_at']}")
        log("schedule_doc_restored", g("/schedule").json()["daily"] == {"hour": 3, "minute": 0})

    if step in ("all", "legal"):
        lg = g("/legal").json()["sources"]
        log("cz_ares_approved_initially", lg["cz_ares"]["approved"] is True, lg["cz_ares"])
        before = jobs(g("/engine/health").json())["src:cz_ares"]
        print("cz before", json.dumps({k: before.get(k) for k in ("enabled", "running", "last_status", "last_run_at", "next_due_at")}))
        try:
            r = post("/legal/cz_ares", {"legal_status": "revoked"})
            log("revoke_200", r.status_code == 200 and r.json()["sources"]["cz_ares"]["approved"] is False)
            r = post("/engine/jobs/src:cz_ares/run")
            log("queue_run", r.json().get("queued") is True, r.json())
            ok = False
            for _ in range(8):
                time.sleep(10)
                j = jobs(g("/engine/health").json())["src:cz_ares"]
                if j.get("enabled") is False and j.get("last_status") == "disabled_by_legal":
                    ok = True
                    break
            # tick may be blocked if another job occupies the slot — wait the full 75s window anyway
            log("cz_paused_by_legal", ok, {k: j.get(k) for k in ("enabled", "last_status", "running", "next_due_at")})
            log("cz_did_not_run", j.get("last_run_at") == before.get("last_run_at") and not j.get("running"),
                f"{j.get('last_run_at')} vs {before.get('last_run_at')}")
            hist = g("/engine/history", params={"limit": 50}).json()["history"]
            newrows = [r for r in hist if r["job"] == "src:cz_ares" and r["started_at"] > (before.get("last_run_at") or "")
                       and r["started_at"] > (datetime.now(timezone.utc) - timedelta(minutes=3)).isoformat()]
            log("no_new_cz_history_row", not newrows, newrows)
        finally:
            r = post("/legal/cz_ares", {"legal_status": "approved"})
            print("restore legal", r.status_code, r.json()["sources"]["cz_ares"])
            r = post("/engine/jobs/src:cz_ares/toggle", {"enabled": True})
            print("toggle", r.json())
            time.sleep(3)
            j = jobs(g("/engine/health").json())["src:cz_ares"]
            print("cz final", json.dumps({k: j.get(k) for k in ("enabled", "running", "last_status", "last_run_at", "next_due_at")}))
            log("cz_restored_approved", g("/legal").json()["sources"]["cz_ares"]["approved"] is True)
            log("cz_restored_enabled", j.get("enabled") is True)

    if step in ("all", "regression"):
        for p in ("/engine/status", "/list?limit=3"):
            r = g(p)
            log(f"reg {p}", r.status_code == 200, r.status_code)
        for p in ("/api/health", "/api/sitemap.xml"):
            r = requests.get(f"{BASE}{p}", timeout=60)
            log(f"reg {p}", r.status_code == 200, r.status_code)

    print("\nSUMMARY", sum(R.values()), "/", len(R))
    print([k for k, v in R.items() if not v])


main()
