"""Vametra AI API — thin entrypoint. Domain logic lives in routers + brain/."""
import asyncio
import logging

import memwatch
memwatch.tune()

from fastapi import APIRouter, FastAPI
from starlette.middleware.cors import CORSMiddleware

from core import client, db  # noqa: F401  (db kept for shell/debug)

# Domain routers
import reference, engines, search, leads, trade_tools, ai, content, services, admin, analytics, customs, auth, trade_intel, duty_engine, compile_engine, costing_engine, projects
from monetize import pay_router, dl_router, acc_router, hook_router
from pricing import pricing_router, get_config as get_pricing_config
import events, adapters, simulation, decision_engine
import storage, news_engine, event_listings, vbie
import vbie_connectors, vbie_admin, seo, seo_pages, verify, tools_brain
import export_incentives, seo_answers, service_desk, wa_templates, marketing, meta_ads, cron_hooks
import onboarding
import trade_docs
import subadmin
import admin_ops
import admin_approvals
import academy
import buyer_membership
import buyer_admin_actions
from admin import CMS_COLLECTIONS, _seed_collection
from auth import seed_settings
from firebase_auth import init_firebase

# Brain (Phase 7 intelligence layer)
from brain.routes import router as brain_router
from brain.explore import router as brain_explore_router
from brain.admin_routes import router as brain_admin_router
from brain.knowledge import seed_knowledge_base

app = FastAPI(title="Vametra AI — Global Trade Intelligence API")

api_router = APIRouter(prefix="/api")
for mod in (reference, engines, search, leads, trade_tools, ai, content, services, admin, analytics, customs, auth, trade_intel, duty_engine, compile_engine, costing_engine, projects, events, adapters, simulation, decision_engine, storage, news_engine, event_listings, vbie, seo, seo_pages, verify, tools_brain, subadmin, admin_ops,
            export_incentives, seo_answers, service_desk, wa_templates, marketing, meta_ads, cron_hooks, onboarding):
    api_router.include_router(mod.router)
api_router.include_router(trade_docs.router)
api_router.include_router(academy.router)
api_router.include_router(academy.admin)
from core import require_admin as _require_admin
api_router.include_router(memwatch.make_router(_require_admin))
api_router.include_router(brain_router)
api_router.include_router(brain_explore_router)
api_router.include_router(admin_approvals.router)
api_router.include_router(buyer_membership.router)
api_router.include_router(buyer_admin_actions.router)
api_router.include_router(brain_admin_router)
for r in (pay_router, dl_router, acc_router, hook_router, pricing_router):
    api_router.include_router(r)
api_router.include_router(vbie_admin.admin_router)
api_router.include_router(vbie_admin.notif_router)

app.include_router(api_router)


@app.get("/health")
@app.get("/api/health")
async def health():
    return {"ok": True}

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=__import__("os").environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def _startup():
    """Only what requests need immediately; seeding, engines and schedulers run in the
    background so the pod answers health probes within seconds of boot."""
    init_firebase()
    memwatch.start()
    asyncio.create_task(_deferred_startup())


async def _deferred_startup():
    await asyncio.sleep(2)
    try:
        import mail_inbox
        asyncio.get_event_loop().create_task(mail_inbox.run_forever())
    except Exception as exc:
        logging.warning("Mail inbox poller init failed: %s", exc)
    try:
        storage.init_storage()
    except Exception as exc:
        logging.warning("Storage init failed: %s", exc)
    try:
        await event_listings.seed_events()
    except Exception as exc:
        logging.warning("Event seed failed: %s", exc)
    try:
        import expo_live
        expo_live.start_expo_engine()
    except Exception as exc:
        logging.warning("Expo engine init failed: %s", exc)
    try:
        news_engine.start_news_refresh()
    except Exception as exc:
        logging.warning("Trade News scheduler init failed: %s", exc)
    try:
        import seo
        seo.start_seo_scheduler()
    except Exception as exc:
        logging.warning("SEO auto-ping scheduler init failed: %s", exc)
    try:
        await trade_intel.ensure_hs_directory()
    except Exception as exc:
        logging.warning("HS directory init failed: %s", exc)
    try:
        import hs_resolver
        await hs_resolver.ensure_alias_memory()
    except Exception as exc:
        logging.warning("HS alias memory init failed: %s", exc)
    for name, source in CMS_COLLECTIONS.items():
        try:
            await _seed_collection(name, source)
        except Exception as exc:
            logging.warning("Seed failed for %s: %s", name, exc)
    try:
        await seed_knowledge_base()
    except Exception as exc:
        logging.warning("Knowledge base seed failed: %s", exc)
    try:
        from buyer_membership import backfill_member_categories
        await backfill_member_categories()
    except Exception as exc:
        logging.warning("Member category backfill failed: %s", exc)
    try:
        await academy.seed()
    except Exception as exc:
        logging.warning("Academy seed failed: %s", exc)
    try:
        await seed_settings()
    except Exception as exc:
        logging.warning("Settings seed failed: %s", exc)
    try:
        await subadmin.seed_subadmins()
    except Exception as exc:
        logging.warning("Sub-admin seed failed: %s", exc)
    try:
        await get_pricing_config()
    except Exception as exc:
        logging.warning("Pricing config seed failed: %s", exc)
    try:
        await duty_engine.seed_rodtep()
        duty_engine.start_scheduler()
    except Exception as exc:
        logging.warning("Duty engine init failed: %s", exc)
    try:
        await vbie.seed_vbie()
        import vbie_scheduler
        vbie_scheduler.start()
        verify.start_weekly_digest()
        subadmin.start_pending_digest()
        # Only auto-ingest on startup if we don't already have a sizeable corpus (avoids re-runs on reload).
        _real = await db.entities.count_documents({"entity_type": "buyer", "sample": {"$ne": True}})
        if _real < 1000:
            asyncio.create_task(vbie_connectors.run_ingestion(trigger="startup"))
    except Exception as exc:
        logging.warning("VBIE init failed: %s", exc)
    try:
        await _ensure_indexes()
    except Exception as exc:
        logging.warning("Index creation failed: %s", exc)


async def _ensure_indexes():
    """Production performance/stability: idempotent indexes on hot collections."""
    await db.trade_projects.create_index("owner")
    await db.trade_projects.create_index([("owner", 1), ("updatedAt", -1)])
    await db.trade_project_scenarios.create_index([("projectId", 1), ("owner", 1)])
    await db.trade_project_events.create_index([("projectId", 1), ("at", -1)])
    await db.trade_project_events.create_index("owner")
    await db.trade_project_brain_history.create_index([("projectId", 1), ("at", -1)])
    await db.payment_transactions.create_index("owner")
    await db.downloads.create_index("owner")
    await db.subscriptions.create_index("owner")
    await db.email_captures.create_index("email", unique=True)
    await db.paywall_events.create_index("event")
    await db.expo_listings.create_index([("status", 1), ("startDate", 1)])
    await db.expo_listings.create_index("owner")
    await db.event_payments.create_index("eventId")
    await db.uploaded_files.create_index("owner")
    await db.trade_news_admin.create_index([("featured", -1), ("createdAt", -1)])
    await db.news_items.create_index([("publishedAt", -1)])
    await db.expo_listings.create_index([("status", 1), ("endDate", 1)])
    await db.expo_listings.create_index([("source", 1), ("status", 1)])
    # VBIE buyer graph (additive; entity graph shared with identity spine)
    await db.entities.create_index([("entity_type", 1), ("status", 1), ("merged_into", 1)])
    await db.entities.create_index([("trust.score", -1)])
    await db.entities.create_index([("country", 1)])
    await db.entities.create_index([("corridors", 1)])
    await db.entities.create_index([("hs_families", 1)])
    await db.buyer_claims.create_index([("geid", 1), ("created_at", -1)])
    await db.entities.create_index([("entity_type", 1), ("created_at", -1)])
    await db.entities.create_index([("entity_type", 1), ("sector", 1)])
    # VBIE recurring engine (persistent job store + history + checkpoints)
    await db.vbie_jobs.create_index([("enabled", 1), ("running", 1), ("next_due_at", 1)])
    await db.vbie_job_history.create_index([("job", 1), ("started_at", -1)])
    await db.vbie_job_history.create_index([("started_at", -1)])
    logging.info("MongoDB indexes ensured for Command Center collections.")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
