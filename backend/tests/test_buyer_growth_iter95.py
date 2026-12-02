# Iteration 95: verify engine_growth fixes (clamped days echo, newest cycles kept) — read-only
import os
import pytest
import requests
from datetime import datetime, timedelta, timezone

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
FB_KEY = "AIzaSyCHQaCkzlfOdVB1-bzuJ_NnCE7vRFmT5WA"
G = f"{BASE_URL}/api/buyers/admin/engine/growth"


@pytest.fixture(scope="module")
def hdr():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={FB_KEY}",
                      json={"email": "admin@vametra.com", "password": "Shiv@12345", "returnSecureToken": True}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"firebase login failed {r.text[:200]}")
    return {"Authorization": f"Bearer {r.json()['idToken']}"}


def _check_points(d, days):
    pts = d["points"]
    assert pts == sorted(pts, key=lambda p: p["at"]), "points not ascending"
    if pts:
        assert pts[0]["net"] is None
        for a, b in zip(pts, pts[1:]):
            assert b["net"] == b["active"] - a["active"]
        assert d["first"] == pts[0]["active"] and d["latest"] == pts[-1]["active"]
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days, minutes=5)).isoformat()
        assert all(p["at"] >= cutoff for p in pts)
    assert d["daysWithLoss"] == len([p for p in pts if (p["net"] or 0) < 0])


# Clamp: days echo
@pytest.mark.parametrize("raw,expected", [(9999, 365), (7, 7), (90, 90), (0, 1), (-5, 1), (365, 365)])
def test_days_echo_clamped(hdr, raw, expected):
    r = requests.get(G, params={"days": raw}, headers=hdr, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["days"] == expected
    _check_points(d, expected)
    print(raw, "->", d["days"], len(d["points"]), d["latest"])


# Latest equals newest cycle (same across windows) and 7 <= 90 <= 365
def test_latest_consistent_across_windows(hdr):
    res = {k: requests.get(G, params={"days": k}, headers=hdr, timeout=60).json() for k in (7, 90, 9999)}
    lats = {k: v["latest"] for k, v in res.items()}
    ats = {k: v["points"][-1]["at"] for k, v in res.items() if v["points"]}
    assert len(set(ats.values())) == 1, ats
    assert len(set(lats.values())) == 1, lats
    assert len(res[7]["points"]) <= len(res[90]["points"]) <= len(res[9999]["points"])
    # newest point should be recent (within ~2 days) if engine runs daily
    print("lens", {k: len(v["points"]) for k, v in res.items()}, "latest", lats, "at", ats)


def test_auth_required():
    assert requests.get(G, timeout=30).status_code == 401
