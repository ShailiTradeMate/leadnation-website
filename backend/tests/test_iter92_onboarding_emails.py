# Iter92: onboarding welcome email + admin new-signup alert (no account creation)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
FB_KEY = "AIzaSyCHQaCkzlfOdVB1-bzuJ_NnCE7vRFmT5WA"
VAIBHAV_UID = "SPKdrHke3NNjWTpYwxHUzwLnZbO2"


def _token(email, pw):
    r = requests.post(
        f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={FB_KEY}",
        json={"email": email, "password": pw, "returnSecureToken": True}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"Firebase login failed for {email}: {r.text[:200]}")
    return r.json()["idToken"]


@pytest.fixture(scope="module")
def admin_h():
    return {"Authorization": f"Bearer {_token('admin@vametra.com', 'Shiv@12345')}"}


@pytest.fixture(scope="module")
def user_h():
    return {"Authorization": f"Bearer {_token('vaibhav@leadnation.app', 'Shiv@12345')}"}


# --- /onboarding/welcome auth + idempotency
def test_welcome_no_auth_401():
    r = requests.post(f"{BASE_URL}/api/onboarding/welcome", timeout=30)
    assert r.status_code == 401


def test_welcome_bad_token_401():
    r = requests.post(f"{BASE_URL}/api/onboarding/welcome", headers={"Authorization": "Bearer garbage"}, timeout=30)
    assert r.status_code == 401


def test_welcome_admin_already_sent(admin_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/welcome", headers=admin_h, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d == {"ok": True, "already_sent": True}


# --- /onboarding/admin/resend-welcome guards
def test_resend_no_auth():
    r = requests.post(f"{BASE_URL}/api/onboarding/admin/resend-welcome", json={"customer_id": "99999"}, timeout=30)
    assert r.status_code in (401, 403)


def test_resend_non_admin_user(user_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/admin/resend-welcome", headers=user_h,
                      json={"customer_id": "99999"}, timeout=60)
    assert r.status_code in (401, 403), r.text


def test_resend_unknown_customer_404(admin_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/admin/resend-welcome", headers=admin_h,
                      json={"customer_id": "99999"}, timeout=60)
    assert r.status_code == 404
    assert "not found" in r.json().get("detail", "").lower()


def test_resend_empty_body_404(admin_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/admin/resend-welcome", headers=admin_h, json={}, timeout=60)
    assert r.status_code == 404


# --- live Resend send for EXISTING account (sends real email to owner inboxes)
def test_resend_existing_vaibhav(admin_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/admin/resend-welcome", headers=admin_h,
                      json={"uid": VAIBHAV_UID}, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    print("RESEND RESPONSE:", d)
    assert d["ok"] is True
    assert d["uid"] == VAIBHAV_UID
    assert d["welcome"]["sent"] is True, d["welcome"]
    assert d["admin_alert"]["sent"] is True, d["admin_alert"]
    assert isinstance(d["welcome"].get("id"), str)


def test_welcome_vaibhav_now_already_sent(user_h):
    r = requests.post(f"{BASE_URL}/api/onboarding/welcome", headers=user_h, timeout=60)
    assert r.status_code == 200
    assert r.json() == {"ok": True, "already_sent": True}
