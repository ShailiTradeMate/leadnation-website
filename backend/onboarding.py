"""New-customer onboarding notifications.

Account creation happens on the shared DigitalOcean identity backend, so the
website never had a hook to send the welcome mail or to alert admin@vametra.com
about a new signup. The frontend calls POST /onboarding/welcome right after
registration (and once per session for accounts that predate this hook); the
send is idempotent per uid via db.onboarding_emails.
"""
import logging
import asyncio
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from pymongo.errors import DuplicateKeyError

from core import db, require_admin
from firebase_auth import require_user
import emailer
import verify

router = APIRouter(prefix="/onboarding")
log = logging.getLogger("onboarding")

SENT = db.onboarding_emails


def _ctx(uid: str, profile: dict, user: dict) -> dict:
    company = profile.get("company_details") or {}
    products = profile.get("products") or []
    if isinstance(products, str):
        products = [products]
    return {
        "uid": uid,
        "name": profile.get("name") or profile.get("full_name") or "there",
        "customerId": profile.get("customer_id") or "—",
        "email": profile.get("email") or user.get("email") or "",
        "mobile": profile.get("mobile") or profile.get("mobile_number") or "—",
        "country": profile.get("country") or "—",
        "location": ", ".join([x for x in [profile.get("city"), profile.get("state")] if x]) or "—",
        "role": profile.get("user_role") or profile.get("category") or profile.get("role") or "—",
        "company": company.get("company_name") or profile.get("company_name") or "—",
        "companyEmail": company.get("company_email") or profile.get("company_email") or "—",
        "companyPhone": company.get("company_phone") or profile.get("company_phone") or "—",
        "products": ", ".join(products) or "—",
        "provider": profile.get("provider") or ("google" if "google" in str(user.get("firebase", {})) else "password"),
        "verificationStatus": (profile.get("verification_status") or "not applied").replace("_", " "),
        "signedUpAt": (profile.get("created_at") or datetime.now(timezone.utc).isoformat())[:19].replace("T", " ") + " UTC",
    }


async def _notify(uid: str, profile: dict, user: dict) -> dict:
    ctx = _ctx(uid, profile, user)
    to = ctx["email"]
    cc = [emailer.ADMIN_EMAIL] if emailer.ADMIN_EMAIL else None
    welcome = await emailer.send("account_created", to, ctx, cc=cc) if to else {"sent": False, "reason": "no email"}
    alert = await emailer.notify_admin("new_signup", ctx)
    await SENT.update_one(
        {"_id": uid},
        {"$set": {"customerId": ctx["customerId"], "email": to, "name": ctx["name"],
                  "sent_at": datetime.now(timezone.utc).isoformat(),
                  "welcome": welcome, "admin_alert": alert}},
        upsert=True,
    )
    return {"welcome": welcome, "admin_alert": alert}


async def _profile_async(uid: str, authorization: Optional[str]) -> dict:
    """Same merge as verify._profile, but the blocking DO call runs off the event loop."""
    do = await asyncio.to_thread(verify._do_get_profile, uid, authorization)
    shared = await db.profiles.find_one({"uid": uid}) or {}
    shared = {k: v for k, v in shared.items() if k != "_id"}
    ov = await verify._get_overlay(uid)
    return verify._merge_supplement(verify._merge_supplement(ov, shared), do)


@router.post("/welcome")
async def welcome(user: dict = Depends(require_user), authorization: Optional[str] = Header(default=None)):
    """Idempotently send the welcome mail (admin in CC) + the admin new-signup alert."""
    uid = user.get("uid")
    if await SENT.find_one({"_id": uid}):
        return {"ok": True, "already_sent": True}
    profile = await _profile_async(uid, authorization)
    if not profile.get("customer_id"):
        return {"ok": False, "reason": "customer id not allocated yet"}
    # Claim the uid atomically so two tabs cannot both send.
    try:
        await SENT.insert_one({"_id": uid, "claimed_at": datetime.now(timezone.utc).isoformat()})
    except DuplicateKeyError:
        return {"ok": True, "already_sent": True}
    res = await _notify(uid, profile, user)
    if not (res["welcome"].get("sent") or res["admin_alert"].get("sent")):
        await SENT.delete_one({"_id": uid})   # nothing went out — allow a retry
        return {"ok": False, "already_sent": False, **res}
    return {"ok": True, "already_sent": False, **res}


class ResendReq(BaseModel):
    uid: Optional[str] = None
    customer_id: Optional[str] = None


@router.post("/admin/resend-welcome")
async def admin_resend(body: ResendReq, _: dict = Depends(require_admin),
                       authorization: Optional[str] = Header(default=None)):
    """Admin backfill for customers who signed up before this hook existed."""
    uid = body.uid
    if not uid and body.customer_id:
        doc = (await db.profiles.find_one({"customer_id": body.customer_id})
               or await db.do_users_cache.find_one({"customer_id": body.customer_id}) or {})
        uid = doc.get("uid")
    if not uid:
        raise HTTPException(404, "User not found — pass uid or a known customer_id")
    profile = await _profile_async(uid, authorization)
    if not profile.get("email"):
        raise HTTPException(404, "No email on file for this user — the account may no longer exist")
    res = await _notify(uid, profile, {"uid": uid})
    return {"ok": True, "uid": uid, "customerId": profile.get("customer_id"), **res}
