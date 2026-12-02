"""Vametra AI transactional email service (Resend) — production infrastructure.

Env-driven and NON-BLOCKING: if RESEND_API_KEY is missing the service logs and
no-ops so signup / payments / event submission / reports never break. Branded HTML
templates (Vametra AI Technologies Pvt Ltd · Vametra AI) covering the full
lifecycle: user, events, reports, payments and admin alerts. Shared by website AND
mobile app (same backend, same flow — an action from the app triggers the same email).
"""
import os
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional

import resend
from dotenv import load_dotenv

load_dotenv()

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "").strip()
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "Vametra AI <onboarding@resend.dev>").strip()
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "").strip()
EMAIL_LOGO_URL = os.environ.get("EMAIL_LOGO_URL", "").strip()
SITE = os.environ.get("PUBLIC_SITE_URL", "https://vametra.com").rstrip("/")

BRAND = "Vametra AI"
COMPANY = "Vametra AI Technologies Pvt Ltd"

if RESEND_API_KEY:
    resend.api_key = RESEND_API_KEY


# ---------------- Branded shell ----------------
def _shell(title: str, body_html: str, cta_label: str = "", cta_url: str = "") -> str:
    year = datetime.now(timezone.utc).year
    cta = ""
    if cta_label and cta_url:
        cta = (f'<tr><td style="padding:10px 0 4px 0;"><a href="{cta_url}" '
               f'style="display:inline-block;background:#00C2FF;color:#04121f;font-weight:700;'
               f'text-decoration:none;padding:12px 26px;border-radius:10px;font-size:14px;">'
               f'{cta_label}</a></td></tr>')
    return f"""<!doctype html><html><body style="margin:0;background:#05070f;font-family:Georgia,'Times New Roman',serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05070f;padding:28px 0;">
<tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#0b1120;border:1px solid #1c2740;border-radius:16px;overflow:hidden;">
<tr><td style="padding:24px 32px;border-bottom:1px solid #1c2740;">
  <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;letter-spacing:-0.3px;color:#ffffff;">Vametra<span style="color:#00C2FF;"> AI</span></div>
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:3px;color:#00C2FF;text-transform:uppercase;margin-top:5px;">Intelligence Beyond Borders</div>
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:2px;color:#6b7c99;text-transform:uppercase;margin-top:3px;">by Vametra AI Technologies Pvt Ltd</div>
</td></tr>
<tr><td style="padding:30px 32px;font-family:Arial,Helvetica,sans-serif;">
  <h1 style="color:#ffffff;font-size:20px;margin:0 0 14px 0;">{title}</h1>
  <div style="color:#c3ccdd;font-size:14px;line-height:1.6;">{body_html}</div>
  <table role="presentation" cellpadding="0" cellspacing="0">{cta}</table>
</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #1c2740;font-family:Arial,Helvetica,sans-serif;color:#5b6b86;font-size:11px;line-height:1.7;">
  <a href="{SITE}/legal/privacy" style="color:#8aa0c0;text-decoration:none;">Privacy Policy</a> &nbsp;·&nbsp;
  <a href="{SITE}/legal/terms" style="color:#8aa0c0;text-decoration:none;">Terms</a> &nbsp;·&nbsp;
  <a href="{SITE}/contact" style="color:#8aa0c0;text-decoration:none;">Contact</a><br/>
  &copy; {year} {COMPANY}. All rights reserved. Vametra AI is a product of {COMPANY}.<br/>
  <a href="{SITE}" style="color:#00C2FF;text-decoration:none;">{SITE.replace('https://', '')}</a>
</td></tr>
</table></td></tr></table></body></html>"""


def _rows(heading: str, pairs) -> str:
    """Labelled detail block used by request emails."""
    cells = "".join(
        f'<tr><td style="padding:4px 12px 4px 0;color:#7e8ea8;font-size:12px;white-space:nowrap;vertical-align:top;">{label}</td>'
        f'<td style="padding:4px 0;color:#e6edf8;font-size:13px;">{value if value not in (None, "") else "—"}</td></tr>'
        for label, value in pairs)
    return (f'<div style="margin:18px 0 0 0;"><div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;'
            f'color:#00C2FF;margin-bottom:6px;">{heading}</div>'
            f'<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">{cells}</table></div>')



def _amount_label(amount, currency):
    try:
        amount = float(amount)
    except Exception:
        return ""
    return f"\u20b9{amount:,.0f}" if str(currency).lower() == "inr" else f"${amount:,.2f}"


def _kv_row(label, val):
    if val in (None, "", "—"):
        return ""
    return (f'<tr><td style="padding:7px 12px;color:#8aa0c0;font-size:13px;border-bottom:1px solid #1c2740;">{label}</td>'
            f'<td style="padding:7px 12px;color:#eef3fb;font-size:13px;font-weight:600;text-align:right;border-bottom:1px solid #1c2740;">{val}</td></tr>')


def _detail_table(rows):
    body = "".join(_kv_row(l, v) for l, v in rows)
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            f'style="margin:14px 0;border:1px solid #1c2740;border-radius:10px;overflow:hidden;">{body}</table>')


def _benefits_ul(items):
    if not items:
        return ""
    lis = "".join(f'<li style="margin:4px 0;">{i}</li>' for i in items)
    return (f'<p style="margin:16px 0 6px;color:#ffffff;font-weight:700;">What your subscription unlocks</p>'
            f'<ul style="color:#c3ccdd;font-size:13px;line-height:1.6;padding-left:18px;margin:0;">{lis}</ul>')


def _tpl_subscription_success(c):
    rows = [
        ("Subscription", c.get("plan", "")),
        ("Amount paid", c.get("amountLabel", "")),
        ("Billing period", c.get("period", "")),
        ("Active until", str(c.get("until", ""))[:10]),
        ("Payment mode", (c.get("method", "") or "").upper()),
        ("Transaction ID", c.get("txnId", "")),
        ("Invoice", c.get("invoice", "")),
        ("User ID", c.get("userId", "")),
        ("Customer ID", c.get("customerId", "")),
        ("Registered email", c.get("email", "")),
    ]
    body = (f"<p>Hi {c.get('name', 'there')},</p>"
            f"<p>Thank you for subscribing — your <b>{c.get('plan', '')}</b> plan on {BRAND} is now "
            f"<b>active</b>. Here is your confirmation:</p>"
            + _detail_table(rows)
            + _benefits_ul(c.get("benefits", []))
            + f"<p style='margin-top:16px;'>You can manage or renew your plan anytime from your account. "
            f"{BRAND} is a product of {COMPANY}.</p>")
    return ("Your Vametra AI subscription is active ✅",
            _shell("Subscription active 🎉", body, "Manage my subscription", f"{SITE}/account?tab=billing"))


def _tpl_admin_payment_alert(c):
    rows = [
        ("Plan / item", c.get("plan", "")),
        ("Amount", c.get("amountLabel", "")),
        ("Gateway", (c.get("gateway", "") or "").title()),
        ("Payment mode", (c.get("method", "") or "").upper()),
        ("Transaction ID", c.get("txnId", "")),
        ("Invoice", c.get("invoice", "")),
        ("User ID", c.get("userId", "")),
        ("Customer ID", c.get("customerId", "")),
        ("Name", c.get("name", "")),
        ("Email", c.get("email", "")),
        ("Mobile", c.get("mobile", "")),
        ("Country", c.get("country", "")),
        ("Region", c.get("region", "")),
        ("Active until", str(c.get("until", ""))[:10]),
    ]
    body = f"<p>A new payment was captured on {BRAND}:</p>" + _detail_table(rows)
    return (f"[Vametra AI] Payment received · {c.get('amountLabel', '')} · {c.get('plan', '')}",
            _shell("New payment received 💳", body, "Open admin CMS", f"{SITE}/admin-cms"))


# ---------------- Templates (kind -> builder(ctx) -> (subject, html)) ----------------
def _b(name):
    return lambda c: BUILDERS[name](c)


BUILDERS = {
    # ---- User ----
    "account_created": lambda c: ("Welcome to Vametra AI", _shell(
        "Your Vametra AI account is ready 🎉",
        f"<p>Hi {c.get('name','there')},</p><p>Welcome aboard! Your Customer ID is "
        f"<b>{c.get('customerId','—')}</b>. Use it to sign in on the website and the Vametra AI app "
        f"— one identity across both.</p><p>Start by building a Trade Command Center report or "
        f"exploring live trade intelligence.</p>",
        "Open Vametra AI", SITE)),
    "welcome": lambda c: BUILDERS["account_created"](c),
    "security_alert": lambda c: ("Security notification · Vametra AI", _shell(
        "A security event on your account",
        f"<p>Hi {c.get('name','there')},</p><p>{c.get('message','We detected a security-related change on your account.')} "
        f"If this wasn't you, secure your account immediately.</p>",
        "Review account", f"{SITE}/account")),
    "verify_submitted": lambda c: ("Your Vametra AI Verified Buyer application", _shell(
        "Application received — we're verifying you 🔎",
        f"<p>Hi {c.get('name','there')},</p><p>Thanks for applying to become a <b>Verified Buyer</b> on {BRAND}. "
        f"Here are the details we received:</p>"
        + _detail_table([
            ("User ID", c.get("userId", "—")),
            ("Registered mobile", c.get("mobile", "—")),
            ("Registered email", c.get("email", "—")),
            ("Country", c.get("country", "—")),
            ("Document submitted", c.get("docName", "—")),
            ("Status", (c.get("status", "") or "").replace("_", " ").title()),
        ])
        + (f"<p><b>You're now a Verified Member 🎉</b></p>" if c.get("status") == "verified"
           else "<p>Our team is reviewing your submission — you'll get the Verified Member badge once approved (usually within 24–48h).</p>")
        + "<p>Welcome to the Vametra AI network — <i>Intelligence Beyond Borders</i>.</p>",
        "View my account", f"{SITE}/account")),
    "verified_weekly": lambda c: ("[Vametra AI] Your weekly Verified Buyer summary", _shell(
        "Your weekly Vametra AI summary 📊",
        f"<p>Hi {c.get('name','there')},</p><p>Here's your Verified Buyer account status this week:</p>"
        + _detail_table([
            ("Customer ID", c.get("customerId", "—")),
            ("Buyer ID", c.get("geid", "—")),
            ("Status", "Verified ✅"),
        ])
        + "<p>Your verified profile is live and visible to active subscribers across the Vametra AI website and app. "
        "Keep your details up to date to attract more trade partners.</p>",
        "Open my account", f"{SITE}/account")),

    # ---- Admin / sub-admin ----
    "subadmin_allocation": lambda c: (f"[Vametra AI] {c.get('count', 0)} buyer review(s) assigned to you", _shell(
        "New review requests assigned to you 📋",
        f"<p>Hi {c.get('name','there')},</p><p>The main admin has assigned "
        f"<b>{c.get('count', 0)}</b> Verified Buyer application(s) to you for review:</p>"
        + _detail_table([(f"{u.get('customerId','—')} · {u.get('name','—')}",
                          f"{u.get('company','—')} — {u.get('email','—')}") for u in (c.get("users") or [])])
        + "<p>Please review and approve or reject each one from your sub-admin console.</p>",
        "Open sub-admin console", f"{SITE}/admin-cms")),
    "admin_pending_digest": lambda c: (f"[Vametra AI] {c.get('pending', 0)} buyer approval(s) pending", _shell(
        "Nightly approvals digest 🌙",
        f"<p>Daily summary of Verified Buyer applications awaiting review:</p>"
        + _detail_table([
            ("Total pending review", c.get("pending", 0)),
            ("Not yet allocated", c.get("unassigned", 0)),
        ])
        + "<p>Open the admin console to allocate the unassigned requests to your sub-admins.</p>",
        "Allocate now", f"{SITE}/admin-cms")),

    # ---- Verified Buyer lifecycle (Brain-owned user notifications) ----
    "verify_approved": lambda c: ("You're now a Vametra AI Verified Buyer 🎉", _shell(
        "Verification approved ✅",
        f"<p>Hi {c.get('name','there')},</p><p>Great news — your Verified Buyer application has been "
        f"<b>approved</b>. Your verified badge is now live across the Vametra AI website and app.</p>"
        + _detail_table([
            ("Customer ID", c.get("customerId", "—")),
            ("Buyer ID (GEID)", c.get("geid", "—")),
            ("Status", "Verified ✅"),
            ("Reviewed by", c.get("reviewer", "Vametra AI verification team")),
        ])
        + (f"<p><b>Note from our team:</b> {c.get('note')}</p>" if c.get("note") else "")
        + "<p>Keep your company details current — the Brain watches your profile and will always "
          "tell you when something changes.</p>",
        "View my verified profile", f"{SITE}/account")),
    "verify_rejected": lambda c: ("Update on your Vametra AI verification", _shell(
        "Verification could not be approved",
        f"<p>Hi {c.get('name','there')},</p><p>After review, your Verified Buyer application could not "
        f"be approved at this time.</p>"
        + _detail_table([("Reason", c.get("note") or c.get("reason") or "Submitted details could not be verified."),
                         ("Reviewed by", c.get("reviewer", "Vametra AI verification team"))])
        + "<p>You're welcome to correct the details and re-apply — our team is happy to help.</p>",
        "Re-apply now", f"{SITE}/verify")),
    "verify_correction": lambda c: ("Action needed on your Vametra AI verification", _shell(
        "We need a small correction ✍️",
        f"<p>Hi {c.get('name','there')},</p><p>Our verification team reviewed your application and needs "
        f"a correction before it can be approved:</p>"
        + (f"<ul>{''.join('<li>' + str(f) + '</li>' for f in (c.get('fields') or []))}</ul>"
           if c.get("fields") else "")
        + (f"<p><b>Note:</b> {c.get('note')}</p>" if c.get("note") else "")
        + "<p>Update the highlighted details and resubmit — it usually takes less than 2 minutes.</p>",
        "Fix my application", f"{SITE}/verify")),
    "profile_changed": lambda c: ("Your Vametra AI profile was updated", _shell(
        "Profile update on your account 🔔",
        f"<p>Hi {c.get('name','there')},</p><p>The Vametra AI Brain detected the following change(s) on "
        f"your profile{(' (made by ' + str(c.get('actor')) + ')') if c.get('actor') else ''}:</p>"
        + _detail_table([(ch.get("label", "Field"), f"{ch.get('from','—')} → {ch.get('to','—')}")
                         for ch in (c.get("changes") or [])])
        + "<p>If you did not request this change, reply to this email or contact support right away.</p>",
        "Review my profile", f"{SITE}/account")),
    "document_updated": lambda c: ("A document on your Vametra AI account was updated", _shell(
        "Document updated 📄",
        f"<p>Hi {c.get('name','there')},</p><p>Our verification team updated a document on your account:</p>"
        + _detail_table([("Document", c.get("docLabel", "Business document")),
                         ("File", c.get("filename", "—")),
                         ("Updated by", c.get("actor", "Vametra AI team"))])
        + (f"<p><b>Note:</b> {c.get('note')}</p>" if c.get("note") else "")
        + "<p>You can view every document on your account at any time.</p>",
        "View my documents", f"{SITE}/account")),
    "account_removed": lambda c: ("Your Vametra AI verification records were removed", _shell(
        "Records removed",
        f"<p>Hi {c.get('name','there')},</p><p>As requested / following review, your Verified Buyer "
        f"application and related records have been removed from the Vametra AI platform.</p>"
        + _detail_table([("Reason", c.get("note") or "Removed by the Vametra AI team"),
                         ("Removed by", c.get("actor", "Vametra AI team"))])
        + "<p>Your sign-in identity and Customer ID are unaffected. You can re-apply for verification "
          "any time.</p>",
        "Contact support", f"{SITE}/contact")),
    "subscription_granted": lambda c: ("A Vametra AI subscription was added to your account 🎁", _shell(
        "Subscription activated",
        f"<p>Hi {c.get('name','there')},</p><p>The Vametra AI team has activated a subscription on your "
        f"account — no payment required.</p>"
        + _detail_table([("Plan", c.get("plan", "—")),
                         ("Active until", str(c.get("until", ""))[:10] or "—"),
                         ("Reason", c.get("note") or "Granted by the Vametra AI team")])
        + "<p>You now have full access to gated buyer intelligence and unlimited report downloads.</p>",
        "Start exploring", f"{SITE}/buyers")),
    "subscription_revoked": lambda c: ("Your Vametra AI subscription was updated", _shell(
        "Subscription removed",
        f"<p>Hi {c.get('name','there')},</p><p>A subscription on your account has been deactivated.</p>"
        + _detail_table([("Plan", c.get("plan", "—")),
                         ("Reason", c.get("note") or "Updated by the Vametra AI team")])
        + "<p>You can subscribe again at any time to restore full access.</p>",
        "View plans", f"{SITE}/account?tab=billing")),

    # ---- Two-tier sign-off (internal) ----
    "admin_signoff_request": lambda c: (
        f"[Vametra AI] Sign-off needed · {c.get('decision','review')} · {c.get('userName','buyer')}", _shell(
            "A sub-admin needs your final sign-off ✍️",
            f"<p>{c.get('subadmin','A sub-admin')} completed a review and recommends "
            f"<b>{(c.get('decision') or '').upper()}</b>:</p>"
            + _detail_table([
                ("Buyer", c.get("userName", "—")),
                ("Email", c.get("userEmail", "—")),
                ("Company", c.get("company", "—")),
                ("Customer ID", c.get("customerId", "—")),
                ("Recommendation", (c.get("decision") or "").title()),
                ("Reviewer note", c.get("note") or "—"),
            ])
            + "<p>Nothing has been communicated to the buyer yet — the decision only becomes final "
              "after your sign-off in the admin console.</p>",
            "Open sign-off queue", f"{SITE}/admin-cms")),
    "signoff_declined": lambda c: (
        f"[Vametra AI] Your recommendation was returned · {c.get('userName','buyer')}", _shell(
            "Recommendation returned for another look",
            f"<p>Hi {c.get('name','there')},</p><p>The main admin returned your "
            f"<b>{(c.get('decision') or 'review').upper()}</b> recommendation for "
            f"<b>{c.get('userName','the buyer')}</b>.</p>"
            + _detail_table([("Main admin note", c.get("note") or "—")])
            + "<p>Please re-check the submission and resubmit your recommendation.</p>",
            "Open my console", f"{SITE}/admin-cms")),

    "admin_delete_request": lambda c: (
        f"[Vametra AI] Hard-delete approval needed · {c.get('userName','user')}", _shell(
            "A sub-admin has requested a hard delete 🗑️",
            f"<p>{c.get('subadmin','A sub-admin')} has requested permanent deletion of a user and "
            f"needs your approval:</p>"
            + _detail_table([
                ("User", c.get("userName", "—")), ("Email", c.get("userEmail", "—")),
                ("Customer ID", c.get("customerId", "—")),
                ("Business case", c.get("note") or "—"),
            ])
            + "<p>Nothing has been deleted yet. Approving in the admin console erases this user "
              "from every system — identity registry, shared profile, sign-in account, verification "
              "records, documents and payments — with an archived copy kept for audit.</p>",
            "Review delete requests", f"{SITE}/admin-cms")),

    # ---- Events ----
    "submitted": lambda c: ("Your event submission was received", _shell(
        "We've received your event 🎉",
        f"<p>Hi {c.get('name','there')},</p><p>Thanks for submitting "
        f"<b>{c.get('eventName','your event')}</b> to the Vametra AI Expo &amp; Events Engine. "
        f"Reference: <b>{str(c.get('eventId',''))[:8].upper()}</b>.</p>"
        f"<p>Next: complete the listing payment to send it for admin review.</p>",
        "View my submission", f"{SITE}/expo/submit")),
    "payment_success": lambda c: ("Payment received — event under review", _shell(
        "Payment successful ✅",
        f"<p>Hi {c.get('name','there')},</p><p>We received your payment of "
        f"<b>{c.get('amountLabel','')}</b> for listing <b>{c.get('eventName','')}</b> "
        f"({c.get('durationDays',30)} days). Invoice: <b>{c.get('invoice','')}</b>.</p>"
        f"<p>Your event is queued for admin review. We'll email you once it's approved.</p>",
        "Track status", f"{SITE}/expo")),
    "under_review": lambda c: ("Your event is under review", _shell(
        "Under admin review 🔍",
        f"<p>Hi {c.get('name','there')},</p><p><b>{c.get('eventName','')}</b> is being reviewed for "
        f"quality and compliance. This usually takes less than 24 hours.</p>")),
    "approved": lambda c: ("Your event has been approved", _shell(
        "Approved! 🚀",
        f"<p>Hi {c.get('name','there')},</p><p><b>{c.get('eventName','')}</b> has been approved and will "
        f"now be published on the Vametra AI website and mobile app.</p>",
        "See it live", f"{SITE}/expo")),
    "published": lambda c: ("Your event is now live", _shell(
        "You're live 🌍",
        f"<p>Hi {c.get('name','there')},</p><p><b>{c.get('eventName','')}</b> is now published and visible "
        f"across the Vametra AI network until <b>{str(c.get('expiresAt',''))[:10]}</b>.</p>",
        "View listing", f"{SITE}/expo")),
    "rejected": lambda c: ("Update on your event submission", _shell(
        "Submission needs changes",
        f"<p>Hi {c.get('name','there')},</p><p>After review, <b>{c.get('eventName','')}</b> could not be "
        f"approved.</p><p><b>Reason:</b> {c.get('reason','Does not meet listing guidelines.')}</p>"
        f"<p>You're welcome to revise and resubmit; any payment is handled per our refund policy.</p>",
        "Resubmit", f"{SITE}/expo/submit")),
    "expiring": lambda c: ("Your event listing expires soon", _shell(
        "Expiring soon ⏳",
        f"<p>Hi {c.get('name','there')},</p><p>Your listing <b>{c.get('eventName','')}</b> expires on "
        f"<b>{str(c.get('expiresAt',''))[:10]}</b>. Renew to keep it visible.</p>",
        "Renew listing", f"{SITE}/expo/submit")),
    "expired": lambda c: ("Your event listing has expired", _shell(
        "Listing expired",
        f"<p>Hi {c.get('name','there')},</p><p>Your listing <b>{c.get('eventName','')}</b> has expired and "
        f"is no longer shown. You can relist anytime.</p>",
        "Relist", f"{SITE}/expo/submit")),

    # ---- Trade Command Center / Reports ----
    "report_generated": lambda c: ("Your trade report is ready", _shell(
        "Report generated ✅",
        f"<p>Hi {c.get('name','there')},</p><p>Your Trade Command Center report "
        f"<b>{c.get('reportTitle','')}</b> has been generated{(' · Invoice ' + c['invoice']) if c.get('invoice') else ''}. "
        f"You can view and download it anytime from your account.</p>",
        "Open my reports", f"{SITE}/account?tab=downloads")),
    "report_pdf": lambda c: ("Your trade report PDF", _shell(
        "Here's your report",
        f"<p>Hi {c.get('name','there')},</p><p>Attached / linked is your report "
        f"<b>{c.get('reportTitle','')}</b>. Thank you for using Vametra AI.</p>",
        "View report", c.get("reportUrl", f"{SITE}/account?tab=downloads"))),
    "shared_report": lambda c: (f"{c.get('sharedBy','A Vametra AI user')} shared a trade report with you", _shell(
        "A trade report was shared with you",
        f"<p>{c.get('sharedBy','A Vametra AI user')} shared the report <b>{c.get('reportTitle','')}</b> with you.</p>",
        "View report", c.get("reportUrl", SITE))),

    # ---- Payments / Subscriptions ----
    "subscription_success": _tpl_subscription_success,
    "admin_payment_alert": _tpl_admin_payment_alert,
    "payment_failed": lambda c: ("Your Vametra AI payment could not be completed", _shell(
        "Payment not completed",
        f"<p>Hi {c.get('name','there')},</p><p>We couldn't complete your recent payment for "
        f"<b>{c.get('item','your purchase')}</b>. No amount has been charged. Please try again.</p>",
        "Retry payment", f"{SITE}/account?tab=billing")),
    "renewal_reminder": lambda c: ("Your Vametra AI subscription renews soon", _shell(
        "Renewal reminder ⏳",
        f"<p>Hi {c.get('name','there')},</p><p>Your <b>{c.get('plan','')}</b> subscription expires on "
        f"<b>{str(c.get('until',''))[:10]}</b>. Renew to keep unlimited downloads.</p>",
        "Renew now", f"{SITE}/account?tab=billing")),

    # ---- Verified Buyers (VBIE) ----
    "buyers_added": lambda c: ("New verified buyers added to Vametra AI", _shell(
        "Fresh verified buyers are in 🌍",
        f"<p>Hi {c.get('name','there')},</p><p>We've just added <b>{c.get('count','new')}</b> newly "
        f"verified buyers to the Vametra AI Verified Buyer Intelligence Engine"
        f"{(' across ' + str(c.get('markets')) + ' markets') if c.get('markets') else ''}. "
        f"Sourced from {c.get('sources','official government trade sources')} and sanctions-screened.</p>"
        f"<p>Check the website or app for the latest buyer intelligence. Please note buyer records are "
        f"aggregated from public official sources — always verify details directly with the buyer before "
        f"doing business.</p>",
        "See new buyers", f"{SITE}/buyers")),
    "buyer_changed": lambda c: (f"Update on a buyer you're watching · {c.get('buyer','')}", _shell(
        "A buyer you watch just changed 🔔",
        f"<p>Hi there,</p><p>There's a new update on <b>{c.get('buyer','a buyer')}</b> that you're "
        f"watching in Vametra AI: <b>{c.get('summary','details changed')}</b>.</p>"
        f"<p>Open Vametra AI to review the latest verified intelligence.</p>",
        "View buyer", f"{SITE}/buyers/{c.get('geid','')}")),
    "weekly_report": lambda c: ("[Vametra AI] Weekly Intelligence Report", _shell(
        "Weekly VBIE Intelligence Summary 📊",
        f"<p>Here's this week's Verified Buyer Intelligence summary:</p>"
        f"<ul>"
        f"<li><b>{c.get('new_buyers',0)}</b> new buyers added</li>"
        f"<li><b>{c.get('updated',0)}</b> buyers updated</li>"
        f"<li><b>{c.get('merged',0)}</b> duplicates merged · <b>{c.get('removed',0)}</b> obsolete records removed</li>"
        f"<li><b>{c.get('dissolved',0)}</b> companies dissolved/inactive</li>"
        f"<li><b>{c.get('total',0)}</b> total verified buyers · LEI coverage <b>{c.get('lei_pct',0)}%</b></li>"
        f"</ul><p>Download the full report from the admin console.</p>",
        "Open admin", f"{SITE}/admin-cms")),

    # ---- Admin alerts ----
    "admin_new_submission": lambda c: ("[Vametra AI] New event submission", _shell(
        "New event submitted for review",
        f"<p>A new event listing needs review:</p><p><b>{c.get('eventName','')}</b><br/>"
        f"Country: {c.get('country','')} · Category: {c.get('category','')}<br/>"
        f"Contact: {c.get('contactName','')} ({c.get('contactEmail','')})</p>",
        "Open admin", f"{SITE}/admin-cms")),
    "admin_new_lead": lambda c: ("[Vametra AI] New lead captured", _shell(
        "New lead",
        f"<p>A new lead just came in:</p><p><b>{c.get('name','')}</b><br/>"
        f"{c.get('email','')} · {c.get('phone','')}<br/>Country: {c.get('country','')} · Source: {c.get('source','')}</p>",
        "View leads", f"{SITE}/admin-cms")),
}


def _service_request_body(c: dict, greeting: bool = True) -> str:
    return (
        (f"<p>Hello Vametra AI team,</p>" if greeting else "")
        + f"<p><b>{c.get('name','')}</b> ({c.get('email','')}) has requested <b>{c.get('service','')}</b>.</p>"
        f"{_rows('Request', [('Service', c.get('service'))] + ([('Entity type', c.get('entity'))] if c.get('entity') else []) + [('Request ID', c.get('requestId')), ('Submitted', c.get('submittedAt')), ('Notes', c.get('message') or '—')])}"
        f"{_rows('Submitted details', [('Name', c.get('name')), ('Email', c.get('email')), ('Phone', c.get('phone')), ('Company', c.get('company') or '—'), ('Country', c.get('country'))])}"
        f"{_rows('Vametra account', c.get('profileRows') or [])}"
        f"<p style=\"color:#5b6485;font-size:11px;margin-top:14px;\">Ref: SR-{c.get('requestId','')} · Please keep this reference in your reply.</p>")


BUILDERS.update({
    # ---- Nudge a registered customer to apply for Verified Buyer ----
    "verify_nudge": lambda c: (
        "Get your Vametra AI Verified Buyer badge — your profile is one step away",
        _shell("You're one step from Verified Buyer status ✅",
               f"<p>Hi {c.get('name','there')},</p>"
               f"<p>Thank you for joining {BRAND}"
               + (f" (Customer ID <b>{c.get('customerId')}</b>)" if c.get("customerId") else "")
               + ". Your account is active, but your <b>Verified Buyer</b> application is still pending — "
                 "it takes about 5 minutes and unlocks the parts of the platform that bring you trade partners.</p>"
               + (f"<div style=\"margin:16px 0;padding:14px 16px;border-left:3px solid #00C2FF;background:#0f1631;"
                  f"border-radius:0 12px 12px 0;white-space:pre-wrap;line-height:1.6;\">{_esc(c.get('note'))}</div>"
                  if c.get("note") else "")
               + "<p style='margin-top:16px'><b>What you get once verified</b></p>"
               + _benefits_ul([
                   "A Verified Buyer badge and a Buyer ID (GEID) on your public profile",
                   "Visibility to subscribed importers, exporters and suppliers searching your products",
                   "Your verified contact details shared only with genuine, subscribed trade partners",
                   "Priority support from the Vametra AI trade desk and your dedicated CA",
                   "Trust signals that shorten negotiations — buyers deal faster with verified companies",
               ])
               + "<p style='margin-top:14px'><b>What you need to keep handy:</b> a business document "
                 "(GST / IEC / Udyam / incorporation certificate), your company details and a quick selfie "
                 "for the liveness check.</p>"
               + f"<p style='margin-top:14px'>Apply here: <a href=\"{SITE}/verify\" style=\"color:#00C2FF;\">{SITE}/verify</a>"
                 f" &nbsp;·&nbsp; Your account: <a href=\"{SITE}/account\" style=\"color:#00C2FF;\">{SITE}/account</a></p>"
               + f"<p style='margin-top:14px'>Need help? Just reply to this email"
               + (f" or WhatsApp us on {c.get('waNumber')}" if c.get("waNumber") else "")
               + ". — "
               + (c.get("senderName") or "Team Vametra AI") + "</p>",
               "Apply for Verified Buyer", f"{SITE}/verify")),
    # ---- New customer signed up (admin alert) ----
    "new_signup": lambda c: (
        f"[Vametra AI] New customer · {c.get('customerId','')} · {c.get('company') if c.get('company') not in (None, '', '—') else c.get('email','')}",
        _shell("A new customer has onboarded 🎉",
               f"<p>Hello Vametra AI team,</p>"
               f"<p><b>{c.get('name','')}</b> ({c.get('email','')}) just created an account on {BRAND}.</p>"
               + _detail_table([
                   ("Customer ID", c.get("customerId")),
                   ("Name", c.get("name")),
                   ("Email", c.get("email")),
                   ("Mobile", c.get("mobile")),
                   ("User category", c.get("role")),
                   ("Country", c.get("country")),
                   ("City / State", c.get("location")),
                   ("Company", c.get("company")),
                   ("Company email", c.get("companyEmail")),
                   ("Company contact", c.get("companyPhone")),
                   ("Products / services", c.get("products")),
                   ("Sign-up method", c.get("provider")),
                   ("Verification status", c.get("verificationStatus")),
                   ("Signed up", c.get("signedUpAt")),
               ])
               + "<p style='margin-top:14px'>A welcome email has been sent to the customer with "
                 "admin@vametra.com in copy, so you can reply to them directly from that thread.</p>",
               "Open admin users", f"{SITE}/admin-cms")),
    "meta_token_expiry": lambda c: (
        f"[Vametra AI] Meta Ads token expires in {c.get('daysLeft')} day(s)", _shell(
            "Renew the Meta Ads access token",
            f"<p>Hi {c.get('name', 'Vaibhav')},</p>"
            f"<p>The long-lived Meta Marketing API token used for ads reporting in Admin → Marketing "
            f"expires on <strong>{c.get('expiresAt')}</strong> ({c.get('daysLeft')} day(s) left). "
            f"After that the Facebook Ads panel and token-based reads go dark.</p>"
            + _detail_table([("Ad account", c.get("adAccount")), ("Token type", c.get("type")),
                             ("Expires", c.get("expiresAt")), ("Data access until", c.get("dataAccessExpiresAt"))])
            + "<p style='margin-top:14px'><strong>How to renew (5 min):</strong> open Graph API Explorer → app "
            "“Vametra Ads” → generate a new User token with ads_read / ads_management → save it as "
            "META_ACCESS_TOKEN in the Emergent secrets card → ask the builder to run the token exchange.</p>",
            "Open Graph API Explorer", "https://developers.facebook.com/tools/explorer")),
})

BUILDERS.update({
    # ---- Service request: one email to admin only ----
    "service_request": lambda c: (f"Vametra Service Request · {c.get('service','')}", _shell(
        f"Service request · {c.get('service','')}",
        _service_request_body(c)
        + f"<p style=\"margin-top:18px;\">Reply to this email to reach the requester at {c.get('email','')}.</p>")),
    # ---- Allocation: same email + Allocation block, sent to the CA (customer + admin in CC) ----
    "service_allocation": lambda c: (f"Vametra Service Request · {c.get('service','')} · Allocated to Vametra CA", _shell(
        f"Allocated to Vametra CA · {c.get('service','')}",
        f"<p>Hello <b>{c.get('caName') or 'CA'}</b>,</p>"
        f"<p>This service request has been allocated to you by Vametra AI. The customer and admin@vametra.com are in copy.</p>"
        f"{_rows('Allocation', [('Allocated CA', c.get('caName')), ('CA email', c.get('caEmail')), ('Allocated on', c.get('allocatedAt')), ('Allocated by', c.get('allocatedBy'))] + ([('Note from admin', c.get('note'))] if c.get('note') else []))}"
        + _service_request_body(c, greeting=False)
        + f"<p style=\"margin-top:18px;\">Contact the customer directly: "
        f"<a href=\"mailto:{c.get('email','')}?subject=Vametra%20Service%20Request%20%C2%B7%20{c.get('requestId','')}\" style=\"color:#00C2FF;\">{c.get('email','')}</a></p>")),
    # ---- Message to customer (admin or CA) — same template + message block; same subject so inboxes thread it ----
    "service_message": lambda c: (f"Vametra Service Request · {c.get('service','')} · Allocated to Vametra CA", _shell(
        f"Message about your {c.get('service','')} request",
        f"<p>Hello <b>{c.get('name','')}</b>,</p>"
        f"<p>You have a new message from <b>{c.get('senderName') or 'Vametra AI'}</b>"
        f"{' (your Vametra CA)' if c.get('senderRole') == 'CA' else ''} about your service request. Simply reply to this email to continue the conversation.</p>"
        f"<div style=\"margin:18px 0;padding:16px 18px;border-left:3px solid #00C2FF;background:#0f1631;border-radius:0 12px 12px 0;white-space:pre-wrap;line-height:1.6;\">{_esc(c.get('messageText',''))}</div>"
        + (f"<p style=\"font-size:13px;\">📎 Attached: {_esc(', '.join(c.get('attachmentNames') or []))}</p>" if c.get('attachmentNames') else "")
        + f"<p style=\"color:#8b95b5;font-size:12px;\">Sent {c.get('sentAt','')}" + (f" · Your CA: {c.get('caName')}" if c.get('caName') else "") + "</p>"
        + _service_request_body(c, greeting=False))),
    # ---- Customer replied without CA/admin on the thread → copy to them ----
    "service_reply_forward": lambda c: (f"Vametra Service Request · {c.get('service','')} · Allocated to Vametra CA", _shell(
        f"Customer reply · {c.get('service','')}",
        f"<p>Hello Vametra team,</p>"
        f"<p><b>{c.get('name','')}</b> ({c.get('email','')}) replied to the service-request thread but you were not on the email. Here is the reply:</p>"
        f"<div style=\"margin:18px 0;padding:16px 18px;border-left:3px solid #22c55e;background:#0f1631;border-radius:0 12px 12px 0;white-space:pre-wrap;line-height:1.6;\">{_esc(c.get('messageText',''))}</div>"
        f"<p style=\"color:#8b95b5;font-size:12px;\">Received {c.get('sentAt','')} · Reply to this email to answer the customer directly.</p>"
        + _service_request_body(c, greeting=False))),
})


def _esc(s: str) -> str:
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# ---------------- Core send ----------------
async def send(kind: str, to_email: Optional[str], ctx: dict = None,
               cc: Optional[list] = None, reply_to: Optional[str] = None,
               attachments: Optional[list] = None):
    """Fire-and-forget branded email. Fails soft (never raises). attachments: [{filename, content(bytes)}]"""
    ctx = ctx or {}
    if not to_email:
        return {"sent": False, "reason": "no recipient"}
    if kind not in BUILDERS:
        return {"sent": False, "reason": f"unknown template {kind}"}
    try:
        subject, html = BUILDERS[kind](ctx)
    except Exception as exc:
        logging.warning("Email template %s failed: %s", kind, exc)
        return {"sent": False, "error": str(exc)}
    if not RESEND_API_KEY:
        logging.info("[email:mock] %s -> %s cc=%s (%s)", kind, to_email, cc or [], subject)
        return {"sent": False, "mocked": True, "reason": "RESEND_API_KEY not set"}
    try:
        params = {"from": SENDER_EMAIL, "to": [to_email], "subject": subject, "html": html}
        if cc:
            params["cc"] = [e for e in cc if e and e != to_email]
        if reply_to:
            params["reply_to"] = reply_to
        if attachments:
            params["attachments"] = [{"filename": a["filename"], "content": list(a["content"])} for a in attachments]
        res = await asyncio.to_thread(resend.Emails.send, params)
        return {"sent": True, "id": (res or {}).get("id")}
    except Exception as exc:
        # Retry once on Resend free-tier rate limit (2 req/s) so lifecycle emails don't drop.
        if "Too many requests" in str(exc) or "429" in str(exc):
            try:
                await asyncio.sleep(1.2)
                res = await asyncio.to_thread(resend.Emails.send, params)
                return {"sent": True, "id": (res or {}).get("id"), "retried": True}
            except Exception as exc2:
                exc = exc2
        logging.warning("Email send failed (%s -> %s): %s", kind, to_email, exc)
        return {"sent": False, "error": str(exc)}


async def notify_admin(kind: str, ctx: dict = None):
    """Send an admin alert to ADMIN_EMAIL (no-op if unset)."""
    if not ADMIN_EMAIL:
        logging.info("[email:admin skipped] %s (ADMIN_EMAIL unset)", kind)
        return {"sent": False, "reason": "ADMIN_EMAIL unset"}
    return await send(kind, ADMIN_EMAIL, ctx)


# Backwards-compatible alias used by the events module.
send_event_email = send
