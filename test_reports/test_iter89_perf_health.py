# Iteration 89: service health after background-job throttling changes (read-only GETs)
import os
import re
import time
import pytest
import requests
from dotenv import dotenv_values

BASE_URL = (os.environ.get('REACT_APP_BACKEND_URL') or dotenv_values('/app/frontend/.env')['REACT_APP_BACKEND_URL']).rstrip('/')


@pytest.fixture(scope="module")
def s():
    return requests.Session()


# Health
def test_health(s):
    r = s.get(f"{BASE_URL}/api/health", timeout=30)
    assert r.status_code == 200


# Sitemap
def test_sitemap_loc_count(s):
    r = s.get(f"{BASE_URL}/api/sitemap.xml", timeout=60)
    assert r.status_code == 200
    n = len(re.findall(r"<loc>", r.text))
    print("sitemap locs", n)
    assert n >= 900


# SEO matrix read path
def test_seo_matrix_fast(s):
    t = time.time()
    r = s.get(f"{BASE_URL}/api/seo/matrix", params={"limit": 3}, timeout=30)
    dt = time.time() - t
    print("matrix dt", round(dt, 2))
    assert r.status_code == 200
    assert dt < 5


# News feed (Google News works while GDELT is cooling down)
def test_news_feed_items(s):
    r = s.get(f"{BASE_URL}/api/news/feed", params={"topic": "all"}, timeout=60)
    assert r.status_code == 200
    d = r.json()
    print("news count", d.get("count"), "live", d.get("live"), "sources", d.get("sources"), "cached", d.get("cached"))
    assert d.get("count", 0) > 0
    assert len(d["items"]) > 0


def test_news_status(s):
    r = s.get(f"{BASE_URL}/api/news/status", timeout=30)
    assert r.status_code == 200
    assert "gdelt" in r.json()["adapters"]


# Trade intel status
def test_trade_intel_status(s):
    r = s.get(f"{BASE_URL}/api/trade-intel/status", timeout=30)
    assert r.status_code == 200
    print(str(r.json())[:300])
    assert r.json().get("ok") is True
