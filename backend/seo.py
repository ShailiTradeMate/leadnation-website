"""SEO/GEO surface: dynamic sitemap (auto-includes current + future programmatic
pages) and IndexNow instant-indexing (Bing / Yandex).

The sitemap is generated from the SAME in-code data the pages render from, so any
new country / product / corridor / industry / HSN / blog / academy page is picked
up automatically on the next crawl — no manual sitemap edits."""
import asyncio
import logging
import random
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import Response, PlainTextResponse
from core import db

logger = logging.getLogger(__name__)
router = APIRouter(tags=["seo"])

SITE = "https://vametra.com"

# IndexNow key (must match the file served at /{key}.txt on the frontend).
INDEXNOW_KEY = "a3f5c9e21b7d4680b2f1c8e4d9a70f36"

# CMS collection -> public URL prefix + hub page, used by the auto-ping.
CMS_URL_MAP = {
    "countries": ("/countries/", "/countries"),
    "products": ("/products/", "/products"),
    "corridors": ("/corridors/", "/corridors"),
    "industries": ("/industries/", "/industries"),
    "hsn_codes": ("/hsn/", "/tools/hsn-finder"),
    "blog": ("/blog/", "/blog"),
}


def _static_routes():
    return [
        ("/", "daily", "1.0"),
        ("/customs-compliance", "weekly", "0.9"),
        ("/expo", "daily", "0.8"),
        ("/trade-news", "daily", "0.8"),
        ("/contact", "monthly", "0.6"),
        ("/tools", "weekly", "1.0"),
        ("/tools/duty-calculator", "weekly", "1.0"),
        ("/tools/hsn-finder", "weekly", "1.0"),
        ("/tools/landed-cost-calculator", "weekly", "0.9"),
        ("/tools/export-incentive-finder", "weekly", "0.9"),
        ("/tools/product-research", "weekly", "0.9"),
        ("/tools/find-buyers", "weekly", "1.0"),
        ("/tools/fill-my-container", "weekly", "0.9"),
        ("/ai-assistant", "weekly", "0.95"),
        ("/brain", "weekly", "0.95"),
        ("/intelligence", "daily", "0.9"),
        ("/academy", "weekly", "0.9"),
        ("/countries", "weekly", "0.9"),
        ("/regions", "weekly", "0.9"),
        ("/export", "weekly", "0.95"),
        ("/products", "weekly", "0.9"),
        ("/corridors", "weekly", "0.9"),
        ("/industries", "weekly", "0.8"),
        ("/buyers", "daily", "0.9"),
        ("/blog", "daily", "0.8"),
        ("/pricing", "monthly", "0.7"),
        ("/about", "monthly", "0.9"),
        ("/services", "weekly", "0.7"),
        ("/legal/privacy", "yearly", "0.3"),
        ("/legal/terms", "yearly", "0.3"),
        ("/legal/cookies", "yearly", "0.3"),
        ("/legal/disclaimer", "yearly", "0.3"),
        ("/legal/refund", "yearly", "0.3"),
    ]


def _dynamic_routes():
    """All data-driven programmatic pages, pulled live from the app's data."""
    routes = []
    try:
        import engines
        for slug in getattr(engines, "COUNTRY_PROFILES", {}).keys():
            routes.append((f"/countries/{slug}", "weekly", "0.95"))
        ac = getattr(engines, "ACADEMY", {})
        for _lvl, items in (ac.items() if isinstance(ac, dict) else []):
            for it in (items or []):
                s = it.get("slug") if isinstance(it, dict) else it
                if s:
                    routes.append((f"/academy/{s}", "weekly", "0.85"))
    except Exception as exc:
        logger.warning("sitemap engines source: %s", exc)
    try:
        import content
        for slug in getattr(content, "PRODUCTS_DB", {}).keys():
            routes.append((f"/products/{slug}", "weekly", "0.95"))
        for slug in getattr(content, "CORRIDOR_DB", {}).keys():
            routes.append((f"/corridors/{slug}", "weekly", "0.95"))
        for slug in getattr(content, "INDUSTRY_DB", {}).keys():
            routes.append((f"/industries/{slug}", "weekly", "0.85"))
        for b in getattr(content, "BLOG_DB", []):
            s = b.get("slug") if isinstance(b, dict) else b
            if s:
                routes.append((f"/blog/{s}", "weekly", "0.85"))
    except Exception as exc:
        logger.warning("sitemap content source: %s", exc)
    try:
        import trade_tools
        for code in getattr(trade_tools, "HSN_DB", {}).keys():
            routes.append((f"/hsn/{code}", "weekly", "0.9"))
    except Exception as exc:
        logger.warning("sitemap trade_tools source: %s", exc)
    try:
        import services as services_mod
        for slug in getattr(services_mod, "SERVICES_DB", {}).keys():
            routes.append((f"/services/{slug}", "monthly", "0.8"))
    except Exception as exc:
        logger.warning("sitemap services source: %s", exc)
    return routes


async def _product_country_routes():
    """Gate-approved product x country guides only — never submit a noindex or thin page."""
    try:
        from core import db as _db
        urls = set()
        async for doc in _db.seo_matrix_cache.find({}, {"_id": 0, "rows": 1}):
            for r in doc.get("rows", []):
                if r.get("indexable") and r.get("url"):
                    urls.add(r["url"])
        return [(u, "monthly", "0.8") for u in sorted(urls)]
    except Exception as exc:
        logger.warning("sitemap product-country source: %s", exc)
        return []


async def _event_routes():
    """Live expo listings — each published event has a public /expo/{id} page."""
    try:
        from event_listings import EVENTS
        rows = await EVENTS.find({"status": "published"}, {"_id": 1}).to_list(2000)
        return [(f"/expo/{r['_id']}", "weekly", "0.7") for r in rows]
    except Exception as exc:
        logger.warning("sitemap expo source: %s", exc)
        return []


def all_public_urls():
    seen, out = set(), []
    for loc, freq, pri in _static_routes() + _dynamic_routes():
        if loc in seen:
            continue
        seen.add(loc)
        out.append((loc, freq, pri))
    return out


async def _lastmod_map():
    """Real per-URL change dates recorded by the auto-ping (Google trusts honest lastmod)."""
    try:
        from core import db
        rows = await db.seo_lastmod.find({}, {"_id": 0}).to_list(5000)
        return {r["path"]: r["lastmod"] for r in rows if r.get("path") and r.get("lastmod")}
    except Exception as exc:
        logger.warning("lastmod lookup: %s", exc)
        return {}


async def _region_routes():
    """Region hubs + product hubs — only the ones that pass the data gate."""
    out = []
    try:
        import seo_pages
        for slug in seo_pages.REGION_HUBS:
            data = await seo_pages.region_page(slug)
            if data.get("indexable"):
                out.append((data["url"], "weekly", "0.95"))
        guides = await seo_pages.guides_index()
        for p in guides["products"]:
            out.append((p["hub"], "weekly", "0.9"))
    except Exception as exc:
        logger.warning("sitemap region source: %s", exc)
    return out


async def _answer_routes():
    """Crawlable answer documents (GEO) — full page text for engines that don't run JS."""
    try:
        import seo_answers
        return [(f"/api/answers/html{p}", "weekly", "0.6") for p in await seo_answers.answer_paths()]
    except Exception as exc:
        logger.warning("sitemap answer source: %s", exc)
        return []


SITEMAP_TTL = 6 * 3600
_sitemap_building = False


async def _build_sitemap_xml() -> tuple[str, int]:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    async def section(coro, label, timeout=15):
        """A cold or failing data source must never hang the sitemap — Googlebot would get a
        gateway error instead of a valid file."""
        try:
            return await asyncio.wait_for(coro, timeout=timeout)
        except Exception as exc:
            logger.warning("sitemap section %s skipped: %r", label, exc)
            return []

    # Concurrent, so the worst case is one timeout (15s) rather than the sum of them.
    lastmods, events, matrix_rows, regions, answers = await asyncio.gather(
        section(_lastmod_map(), "lastmod", 8),
        section(_event_routes(), "expo"),
        section(_product_country_routes(), "product-country"),
        section(_region_routes(), "regions"),
        section(_answer_routes(), "answers"))
    lastmods = lastmods or {}
    urls = all_public_urls() + events + matrix_rows + regions + answers
    rows = "".join(
        f"<url><loc>{SITE}{loc}</loc><lastmod>{lastmods.get(loc, today)}</lastmod>"
        f"<changefreq>{freq}</changefreq><priority>{pri}</priority></url>"
        for loc, freq, pri in urls)
    xml = ('<?xml version="1.0" encoding="UTF-8"?>'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
           f"{rows}</urlset>")
    return xml, len(urls)


async def refresh_sitemap_cache(reason: str = "scheduled") -> dict:
    """Pre-build the sitemap document. A smaller result never replaces a bigger cached one —
    a section that timed out must not shrink what Google sees."""
    global _sitemap_building
    if _sitemap_building:
        return {"ok": False, "skipped": "building"}
    _sitemap_building = True
    try:
        xml, count = await _build_sitemap_xml()
        prev = await db.seo_sitemap_cache.find_one({"_id": "sitemap"}, {"xml": 0})
        if prev and count < int(prev.get("count", 0) * 0.9):
            logger.warning("sitemap rebuild (%s) has %s urls < cached %s — keeping cached copy",
                           reason, count, prev["count"])
            await db.seo_sitemap_cache.update_one(
                {"_id": "sitemap"}, {"$set": {"at": datetime.now(timezone.utc).isoformat()}})
            return {"ok": True, "kept": prev["count"], "rejected": count}
        await db.seo_sitemap_cache.replace_one(
            {"_id": "sitemap"},
            {"_id": "sitemap", "xml": xml, "count": count,
             "at": datetime.now(timezone.utc).isoformat()}, upsert=True)
        logger.info("sitemap cache refreshed (%s): %s urls", reason, count)
        return {"ok": True, "count": count}
    finally:
        _sitemap_building = False


@router.api_route("/sitemap.xml", methods=["GET", "HEAD"])
async def sitemap_xml():
    """Served from the pre-built document; stale copies are refreshed in the background so
    crawlers always get an instant, complete file."""
    cached = await db.seo_sitemap_cache.find_one({"_id": "sitemap"})
    if cached:
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(cached["at"])).total_seconds()
        if age > SITEMAP_TTL and not _sitemap_building:
            asyncio.get_running_loop().create_task(refresh_sitemap_cache("stale"))
        return Response(content=cached["xml"], media_type="application/xml",
                        headers={"X-Sitemap-Urls": str(cached.get("count", "")),
                                 "X-Sitemap-Built": cached["at"]})
    out = await refresh_sitemap_cache("cold")
    cached = await db.seo_sitemap_cache.find_one({"_id": "sitemap"})
    if cached:
        return Response(content=cached["xml"], media_type="application/xml",
                        headers={"X-Sitemap-Urls": str(cached.get("count", ""))})
    xml, _ = await _build_sitemap_xml()  # another worker is building — serve a live copy once
    logger.warning("sitemap served uncached: %s", out)
    return Response(content=xml, media_type="application/xml")


@router.post("/sitemap/refresh")
async def sitemap_refresh(x_admin_token: str = Header(default=None)):
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    return await refresh_sitemap_cache("admin")


async def indexnow_submit(urls: list) -> dict:
    """Notify Bing / Yandex (and IndexNow-participating engines) of new/changed URLs."""
    urls = [u if u.startswith("http") else f"{SITE}{u}" for u in (urls or []) if u]
    if not urls:
        return {"ok": False, "reason": "no urls"}
    payload = {"host": "vametra.com", "key": INDEXNOW_KEY,
               "keyLocation": f"{SITE}/{INDEXNOW_KEY}.txt", "urlList": urls[:10000]}
    try:
        async with httpx.AsyncClient(timeout=20) as cx:
            r = await cx.post("https://api.indexnow.org/indexnow", json=payload,
                              headers={"Content-Type": "application/json"})
        return {"ok": r.status_code in (200, 202), "status": r.status_code, "count": len(urls)}
    except Exception as exc:
        logger.warning("IndexNow submit failed: %s", exc)
        return {"ok": False, "reason": str(exc)}


@router.post("/seo/publish-batch")
async def seo_publish_batch(x_admin_token: str = Header(default=None)):
    """Admin: submit the whole published set (static + guides + hubs + regions) to IndexNow."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    paths = sorted({loc for loc, _f, _p in (all_public_urls() + await _event_routes()
                                            + await _product_country_routes() + await _region_routes())})
    urls = [p if p.startswith("http") else f"{SITE}{p}" for p in paths]
    chunks, results = [urls[i:i + 500] for i in range(0, len(urls), 500)], []
    for ch in chunks:
        results.append(await indexnow_submit(ch))
    notify_content_change(paths, source="publish-batch")
    return {"ok": True, "submitted": len(urls), "chunks": len(chunks), "results": results}


@router.post("/seo/indexnow")
async def seo_indexnow(body: dict = None, x_admin_token: str = Header(default=None)):
    """Admin: push URLs to IndexNow. Body {"urls": [...]}; empty => key marketing pages."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    urls = (body or {}).get("urls") or [loc for loc, _f, _p in _static_routes()]
    return await indexnow_submit(urls)


async def _ping_and_log(paths: list, source: str):
    """Record the change date, submit to IndexNow, keep an audit row."""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    try:
        from core import db
        for p in paths:
            await db.seo_lastmod.update_one({"path": p}, {"$set": {"path": p, "lastmod": today}}, upsert=True)
        result = await indexnow_submit(paths)
        await db.seo_pings.insert_one({"source": source, "paths": paths, "result": result,
                                       "at": datetime.now(timezone.utc).isoformat()})
        logger.info("IndexNow auto-ping [%s] %s -> %s", source, len(paths), result)
    except Exception as exc:
        logger.warning("auto-ping failed [%s]: %s", source, exc)


def notify_content_change(paths, source: str = "cms"):
    """Fire-and-forget: tell Bing/Yandex instantly and stamp lastmod for Google's next crawl.

    Never blocks or breaks the caller — scheduled on the running loop."""
    paths = sorted({p for p in (paths or []) if p and p.startswith("/")})
    if not paths:
        return
    try:
        asyncio.get_running_loop().create_task(_ping_and_log(paths, source))
    except RuntimeError:
        logger.warning("auto-ping skipped (no running loop): %s", source)


def cms_paths(collection: str, slug: str) -> list:
    """Detail page + its hub page for a CMS collection item."""
    prefix, hub = CMS_URL_MAP.get(collection, (None, None))
    if not prefix:
        return []
    return ([f"{prefix}{slug}"] if slug else []) + [hub]


@router.get("/seo/ping-log")
async def seo_ping_log(limit: int = 50, x_admin_token: str = Header(default=None)):
    """Admin: recent auto-ping activity (what was pushed, when, and the engine response)."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    from core import db
    rows = await db.seo_pings.find({}, {"_id": 0}).sort("at", -1).to_list(min(limit, 200))
    return {"count": len(rows), "pings": rows}


async def weekly_full_sweep(boot: bool = False):
    """Safety net: re-announce every public URL weekly so nothing is ever missed."""
    from core import db
    if boot:
        last = await db.seo_pings.find_one({"source": {"$in": ["weekly-sweep", "boot-sweep"]}},
                                           sort=[("at", -1)])
        if last and (datetime.now(timezone.utc) - datetime.fromisoformat(last["at"])).total_seconds() < 86400:
            logger.info("IndexNow boot sweep skipped (swept within 24h)")
            return {"ok": True, "skipped": "recently swept"}
    paths = ([loc for loc, _f, _p in all_public_urls()]
             + [loc for loc, _f, _p in await _event_routes()]
             + [loc for loc, _f, _p in await _product_country_routes()])
    result = await indexnow_submit(paths)
    try:
        await db.seo_pings.insert_one({"source": "boot-sweep" if boot else "weekly-sweep",
                                       "paths": [f"{len(paths)} urls"], "result": result,
                                       "at": datetime.now(timezone.utc).isoformat()})
    except Exception:
        pass
    logger.info("IndexNow sweep (%s): %s urls -> %s", "boot" if boot else "weekly", len(paths), result)
    return result


async def _boot_sweep():
    return await weekly_full_sweep(boot=True)


_seo_sched = None


async def _warm_matrix_cache(daily: bool = False):
    """Keep the product x country matrix cache fresh so region hubs never build on a user request.
    The 02:30 UTC run always rebuilds; boot runs only when the cache is stale."""
    try:
        import seo_pages
        out = await seo_pages.rebuild_matrix(if_stale=not daily)
        logger.info("SEO matrix cache warmed: %s", out)
        if out.get("ok") and not out.get("skipped"):
            await refresh_sitemap_cache("matrix-rebuilt")
    except Exception as exc:
        logger.warning("SEO matrix warm failed: %s", exc)


async def _refresh_sitemap_job():
    try:
        await refresh_sitemap_cache("scheduled")
    except Exception as exc:
        logger.warning("sitemap cache refresh failed: %s", exc)


async def _warm_page_cache():
    """Pre-build every guide payload. A cold tariff cache makes one guide take ~15s —
    far longer than the crawler pre-render worker waits — so this is what keeps
    Googlebot getting real HTML instead of the SPA shell."""
    import seo_pages
    if not await seo_pages._acquire_matrix_lock("pagewarm"):
        logger.info("SEO page warm skipped: another replica is warming")
        return
    try:
        out = await seo_pages.warm_page_cache()
        logger.info("SEO page cache warmed: %s/%s built (%s fresh skipped, %s failed), %s indexable",
                    out["built"], out["total"], out["skippedFresh"], out["failed"], out["indexable"])
    except Exception as exc:
        logger.warning("SEO page warm failed: %s", exc)
    finally:
        await seo_pages._release_matrix_lock("pagewarm")


async def _warm_prerender():
    """Keep crawler snapshots of the key static pages fresh (they expire hourly)."""
    try:
        import seo_pages
        out = await seo_pages.warm_prerender()
        logger.info("SEO prerender warmed: %s/%s complete, shells=%s, errors=%s, max %ss",
                    out["ok"], out["total"], out["shells"], out["errors"], out["maxSeconds"])
    except Exception as exc:
        logger.warning("SEO prerender warm failed: %s", exc)


def start_seo_scheduler():
    """Weekly IndexNow sweep (Mondays 01:10 UTC) + one sweep 3 min after boot."""
    global _seo_sched
    if _seo_sched:
        return
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.cron import CronTrigger
    from apscheduler.triggers.date import DateTrigger
    from datetime import timedelta
    _seo_sched = AsyncIOScheduler(timezone="UTC")

    def boot_at(minutes):
        # Staggered + jittered so a restart (or two replicas booting together) never fires
        # every warm job at once on a half-core pod.
        return DateTrigger(run_date=datetime.now(timezone.utc)
                           + timedelta(minutes=minutes, seconds=random.randint(0, 90)))

    _seo_sched.add_job(_warm_matrix_cache, CronTrigger(hour=2, minute=30), kwargs={"daily": True},
                       id="seo-matrix-warm", replace_existing=True)
    _seo_sched.add_job(_warm_matrix_cache, boot_at(20),
                       id="seo-matrix-warm-boot", replace_existing=True)
    _seo_sched.add_job(weekly_full_sweep, CronTrigger(day_of_week="mon", hour=1, minute=10),
                       id="indexnow-weekly", replace_existing=True)
    # Every 6h (cheap: entries fresher than 12h are skipped) so no payload ever reaches the
    # 24h TTL un-refreshed and a crawler never meets a cold ~15s tariff build.
    _seo_sched.add_job(_warm_page_cache, CronTrigger(hour="*/6", minute=10),
                       id="seo-page-warm", replace_existing=True)
    _seo_sched.add_job(_warm_page_cache,
                       boot_at(16),
                       id="seo-page-warm-boot", replace_existing=True)
    # Edge snapshots live ~60 min; re-render the ~35 key static pages every 45 min so an AI
    # assistant or Googlebot never triggers (and possibly times out on) a cold render.
    _seo_sched.add_job(_warm_prerender, CronTrigger(minute="5,50"),
                       id="seo-prerender-warm", replace_existing=True)
    _seo_sched.add_job(_warm_prerender,
                       boot_at(6),
                       id="seo-prerender-warm-boot", replace_existing=True)
    _seo_sched.add_job(_boot_sweep,
                       boot_at(3),
                       id="indexnow-boot", replace_existing=True)
    _seo_sched.add_job(_refresh_sitemap_job, CronTrigger(hour="*/6", minute=20),
                       id="sitemap-refresh", replace_existing=True)
    _seo_sched.add_job(_refresh_sitemap_job,
                       boot_at(1),
                       id="sitemap-refresh-boot", replace_existing=True)
    _seo_sched.start()
    logger.info("IndexNow sweep scheduler started (weekly + boot warm-up)")
