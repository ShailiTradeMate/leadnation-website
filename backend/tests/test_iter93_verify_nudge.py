# Iteration 93 — Verified-Buyer nudge (GET preview / POST send) + verify_nudge WA template admin CRUD
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
FB_KEY = "AIzaSyCHQaCkzlfOdVB1-bzuJ_NnCE7vRFmT5WA"
OWNER_UID = "zY1lT4cGilf6nKTrwtK8IpJRskq1"      # 00002 vaibhav.deshmane@vametra.com (owner, safe to email)
NO_MOBILE_UID = "h6cMeJ081cgFlROZ6VKykqqedIO2"  # 00021 — no mobile on file (only used for failing WA POST)
REAL_CUSTOMER_UID = "zeuM0BIoaPXpx44xmvHWLCj9xL53"  # 00023 — REAL customer: GET preview ONLY
NOTE = "TEST_iter93 personal line <b>hi</b>"
CREATED_NUDGE_IDS = []


@pytest.fixture(scope="module")
def h():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={FB_KEY}",
                      json={"email": "admin@vametra.com", "password": "Shiv@12345", "returnSecureToken": True}, timeout=30)
    if r.status_code != 200:
        pytest.skip("admin firebase login failed")
    return {"Authorization": f"Bearer {r.json()['idToken']}"}


def _get(h, uid, **params):
    return requests.get(f"{BASE_URL}/api/admin/users/{uid}/nudge", headers=h, params=params, timeout=60)


# --- preview ---
def test_preview_owner_has_links_benefits_and_email(h):
    r = _get(h, OWNER_UID)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["customer"]["customerId"] == "00002"
    assert d["customer"]["status"] == "not_applied"
    t = d["whatsapp"]["text"]
    assert "https://vametra.com/verify" in t and "https://vametra.com/account" in t
    assert "Verified Buyer badge" in t
    assert d["whatsapp"]["link"].startswith("https://wa.me/91")
    e = d["email"]
    assert e["to"] == "vaibhav.deshmane@vametra.com"
    assert e["cc"] == "admin@vametra.com"
    assert e["subject"] and "Verified Buyer" in e["subject"]
    assert "/verify" in e["html"] and "/account" in e["html"] and "What you get once verified" in e["html"]
    assert isinstance(d["history"], list)


def test_preview_no_mobile_empty_link(h):
    d = _get(h, NO_MOBILE_UID).json()
    assert d["customer"]["phone"] in (None, "")
    assert d["whatsapp"]["link"] == ""
    assert "https://vametra.com/verify" in d["whatsapp"]["text"]


def test_preview_real_customer_get_only(h):
    r = _get(h, REAL_CUSTOMER_UID)
    assert r.status_code == 200
    assert r.json()["email"]["to"] == "info@sanrachnaeco.com"


def test_preview_note_injected_and_escaped(h):
    d = _get(h, OWNER_UID, note=NOTE).json()
    assert NOTE in d["whatsapp"]["text"]
    assert "TEST_iter93 personal line" in d["email"]["html"]
    assert "&lt;b&gt;hi&lt;/b&gt;" in d["email"]["html"]  # HTML-escaped in email


def test_preview_unknown_uid(h):
    r = _get(h, "does-not-exist-uid-xyz")
    assert r.status_code in (403, 404), r.status_code


# --- auth ---
def test_auth_required():
    assert requests.get(f"{BASE_URL}/api/admin/users/{OWNER_UID}/nudge", timeout=30).status_code == 401
    assert requests.post(f"{BASE_URL}/api/admin/users/{OWNER_UID}/nudge", json={"channel": "email"}, timeout=30).status_code == 401


def test_bad_channel_422(h):
    r = requests.post(f"{BASE_URL}/api/admin/users/{OWNER_UID}/nudge", headers=h, json={"channel": "sms"}, timeout=30)
    assert r.status_code == 422


# --- send ---
def test_whatsapp_no_mobile_400(h):
    before = len(_get(h, NO_MOBILE_UID).json()["history"])
    r = requests.post(f"{BASE_URL}/api/admin/users/{NO_MOBILE_UID}/nudge", headers=h, json={"channel": "whatsapp"}, timeout=30)
    assert r.status_code == 400
    assert "mobile" in r.json().get("detail", "").lower()
    assert len(_get(h, NO_MOBILE_UID).json()["history"]) == before  # nothing logged


def test_send_email_owner(h):
    r = requests.post(f"{BASE_URL}/api/admin/users/{OWNER_UID}/nudge", headers=h,
                      json={"channel": "email", "note": NOTE}, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["ok"] is True and d["email"]["sent"] is True
    CREATED_NUDGE_IDS.append(d["nudge"]["at"])  # NOTE: API strips _id and exposes no id field
    assert d["nudge"]["channel"] == "email" and d["nudge"]["whatsappText"] is None
    hist = _get(h, OWNER_UID).json()["history"]
    assert hist[0]["at"] == d["nudge"]["at"] and hist[0]["note"] == NOTE and hist[0]["channel"] == "email"


def test_send_whatsapp_owner_with_mobile(h):
    r = requests.post(f"{BASE_URL}/api/admin/users/{OWNER_UID}/nudge", headers=h,
                      json={"channel": "whatsapp", "note": NOTE}, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["email"] is None
    assert d["whatsapp"]["link"].startswith("https://wa.me/917020691832")
    CREATED_NUDGE_IDS.append(d["nudge"]["at"])
    assert d["nudge"]["whatsappText"]


def test_contact_note_written(h):
    r = requests.get(f"{BASE_URL}/api/admin/users/{OWNER_UID}/notes", headers=h, timeout=30)
    if r.status_code == 405 or r.status_code == 404:
        pytest.skip("no notes list endpoint")
    body = r.json()
    items = body if isinstance(body, list) else body.get("notes") or body.get("items") or []
    assert any("Verified Buyer nudge sent" in (n.get("note") or "") for n in items)


# --- verify_nudge WhatsApp template admin CRUD ---
def test_template_listed_update_render_reset(h):
    r = requests.get(f"{BASE_URL}/api/admin/whatsapp-templates", headers=h, timeout=30)
    assert r.status_code == 200
    item = next(i for i in r.json()["items"] if i["key"] == "verify_nudge")
    assert item["customized"] is False
    try:
        p = requests.put(f"{BASE_URL}/api/admin/whatsapp-templates/verify_nudge", headers=h,
                         json={"template": "TEST_TPL Hi {{name}} go {{verify_link}}"}, timeout=30)
        assert p.status_code == 200 and p.json()["customized"] is True
        t = _get(h, OWNER_UID).json()["whatsapp"]["text"]
        assert t == "TEST_TPL Hi Vaibhav Deshmane go https://vametra.com/verify"
    finally:
        rs = requests.post(f"{BASE_URL}/api/admin/whatsapp-templates/verify_nudge/reset", headers=h, timeout=30)
    assert rs.status_code == 200 and rs.json()["customized"] is False
    assert "Verified Buyer" in _get(h, OWNER_UID).json()["whatsapp"]["text"]


def test_template_endpoints_need_auth():
    assert requests.get(f"{BASE_URL}/api/admin/whatsapp-templates", timeout=30).status_code in (401, 403)


def test_print_created_ids():
    print("CREATED_NUDGE_IDS", CREATED_NUDGE_IDS)
