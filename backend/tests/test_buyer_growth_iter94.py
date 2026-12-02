# Buyer growth endpoint (GET /api/buyers/admin/engine/growth) + engine regression — read-only
import os
import pytest
import requests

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


# Growth: shape + net math
def test_growth_shape_and_net(hdr):
    r = requests.get(G, params={"days": 90}, headers=hdr, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    for k in ("first", "latest", "added", "daysWithLoss", "losses", "points", "logRetention"):
        assert k in d
    pts = d["points"]
    assert len(pts) > 0
    for p in pts:
        for k in ("at", "active", "new24h", "merged", "hardDeleted", "net"):
            assert k in p
    assert pts[0]["net"] is None
    for a, b in zip(pts, pts[1:]):
        assert b["net"] == b["active"] - a["active"]
    assert d["first"] == pts[0]["active"] and d["latest"] == pts[-1]["active"]
    assert d["added"] == d["latest"] - d["first"]
    assert d["daysWithLoss"] == len([p for p in pts if (p["net"] or 0) < 0])
    assert all(p["net"] < 0 for p in d["losses"])
    lr = d["logRetention"]
    for k in ("cyclesStored", "oldestCycle", "jobRunsStored", "archivedDuplicates"):
        assert k in lr
    assert isinstance(lr["cyclesStored"], int) and lr["cyclesStored"] >= len(pts)
    print("first", d["first"], "latest", d["latest"], "added", d["added"], "loss", d["daysWithLoss"],
          "points", len(pts), "lr", lr)


# Growth: days param honoured / clamped
def test_growth_days_param(hdr):
    p90 = requests.get(G, params={"days": 90}, headers=hdr, timeout=60).json()["points"]
    r7 = requests.get(G, params={"days": 7}, headers=hdr, timeout=60)
    assert r7.status_code == 200
    assert len(r7.json()["points"]) <= len(p90)
    for v in (9999, 0, -5):
        r = requests.get(G, params={"days": v}, headers=hdr, timeout=60)
        assert r.status_code == 200, (v, r.text)
    r = requests.get(G, params={"days": "abc"}, headers=hdr, timeout=30)
    assert r.status_code == 422


# Growth: auth required
def test_growth_requires_admin():
    assert requests.get(G, timeout=30).status_code == 401
    assert requests.get(G, headers={"Authorization": "Bearer garbage"}, timeout=30).status_code == 401


# Regression: other engine/analytics endpoints
@pytest.mark.parametrize("path", ["/api/buyers/admin/engine/status", "/api/buyers/admin/engine/history",
                                  "/api/buyers/admin/engine/health", "/api/buyers/admin/engine/checkpoints",
                                  "/api/buyers/admin/analytics"])
def test_regression_endpoints(hdr, path):
    r = requests.get(f"{BASE_URL}{path}", headers=hdr, timeout=60)
    assert r.status_code == 200, r.text[:300]
    assert isinstance(r.json(), dict) and len(r.json()) > 0
    assert requests.get(f"{BASE_URL}{path}", timeout=30).status_code == 401
