"""SEO/GEO page data engine.

Serves the aggregated, source-attributed payload behind the indexable SEO surfaces
(product x country, country, corridor, region) and decides — mechanically — whether a
combination has enough REAL data to deserve indexing.

Nothing here fabricates figures. Every number carries a source and an as-of date:
  * Import duty / preferential rate .. World Bank WITS / UNCTAD TRAINS   (duty_engine)
  * India export benefit ............ DGFT Appendix 4R (RoDTEP)          (duty_engine)
  * World demand / top importers .... OEC World (CEPII BACI / UN Comtrade) (trade_intel)
  * Verified buyers ................. Vametra VBIE (db.entities, public visibility rules)
  * Expos ........................... Vametra expo engine (live feeds)
  * Trade news ...................... Vametra news engine (live feeds)

If a section has no data it is returned as null and the page must not invent it.
"""
import asyncio
import logging
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Header, HTTPException, Query
from fastapi.encoders import jsonable_encoder

from core import db, ADMIN_TOKEN
import duty_engine
import trade_intel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/seo", tags=["seo-pages"])

INDIA = "356"

# ---------------------------------------------------------------- catalogues
# Products the owner approved for the first product x country batch.
PRODUCTS = {
    "basmati-rice": {
        "name": "Basmati Rice", "sector": "Agri & Foods",
        "hs": ["100630"], "primaryHs": "100630",
        "aka": ["basmati", "rice", "milled rice"],
    },
    "fresh-vegetables": {
        "name": "Fresh Vegetables", "sector": "Agri & Foods",
        "hs": ["070310", "070200", "070190"], "primaryHs": "070310",
        "aka": ["onion", "tomato", "potato", "vegetables"],
    },
    "fresh-fruits": {
        "name": "Fresh Fruits", "sector": "Agri & Foods",
        "hs": ["080450", "080610", "080390"], "primaryHs": "080450",
        "aka": ["mango", "grapes", "banana", "fruits"],
    },
    "agarbatti": {
        "name": "Agarbatti & Incense Sticks", "sector": "Home & Furnishings",
        "hs": ["330741"], "primaryHs": "330741",
        "aka": ["agarbatti", "incense sticks", "dhoop"],
    },
    "indian-spices": {
        "name": "Indian Spices", "sector": "Agri & Foods",
        "hs": ["091030", "090411", "090930"], "primaryHs": "091030",
        "aka": ["turmeric", "pepper", "cumin", "spices"],
    },
    "cotton-textiles": {
        "name": "Cotton Textiles & Apparel", "sector": "Textiles & Apparel",
        "hs": ["520100", "620342", "630260"], "primaryHs": "620342",
        "aka": ["cotton", "garments", "apparel", "home textiles"],
    },
    "pharmaceuticals": {
        "name": "Pharmaceuticals", "sector": "Pharma & Healthcare",
        "hs": ["300490", "300420"], "primaryHs": "300490",
        "aka": ["medicines", "formulations", "generic drugs"],
    },
    "engineering-machinery": {
        "name": "Engineering Goods & Machinery", "sector": "Industrial Machinery",
        "hs": ["847989", "841989", "730890"], "primaryHs": "847989",
        "aka": ["machinery", "machine parts", "engineering goods", "structures"],
    },
}

REGIONS = {
    "europe": {
        "name": "Europe", "codes": ["826", "276", "250", "380", "528", "724", "643", "616",
                                     "756", "056", "752", "348", "203", "620", "300", "372",
                                     "578", "208", "246", "040"]},
    "middle-east": {
        "name": "Middle East", "codes": ["784", "682", "634", "512", "414", "048", "376", "792", "818"]},
    "asia-pacific": {
        "name": "Asia Pacific", "codes": ["156", "392", "036", "702", "410", "360", "764",
                                           "458", "704", "608", "554", "586", "050", "144"]},
    "americas": {"name": "Americas", "codes": ["842", "124", "076", "484", "032", "152", "170", "604"]},
    "africa": {"name": "Africa", "codes": ["710", "566", "404", "204"]},
}

_SLUG_FIX = {
    "united-states": "usa", "united-arab-emirates": "uae", "united-kingdom": "uk",
    "south-korea": "south-korea", "czechia": "czechia",
}


def _slugify(name: str) -> str:
    s = name.lower().replace("&", "and")
    s = "".join(ch if ch.isalnum() else "-" for ch in s)
    while "--" in s:
        s = s.replace("--", "-")
    s = s.strip("-")
    return _SLUG_FIX.get(s, s)


def _build_countries():
    region_of = {}
    for rslug, r in REGIONS.items():
        for c in r["codes"]:
            region_of[c.lstrip("0") or "0"] = rslug
    out = {}
    for code, name in duty_engine.COUNTRIES:
        key = code.lstrip("0") or "0"
        out[_slugify(name)] = {
            "code": code, "name": name, "slug": _slugify(name),
            "region": region_of.get(key, "other"),
        }
    return out


COUNTRIES = _build_countries()
COUNTRY_BY_CODE = {v["code"].lstrip("0"): v for v in COUNTRIES.values()}

# Sufficiency gate — a page is only indexable when the core trade facts are real.
WEIGHTS = {"duty": 40, "demand": 30, "buyers": 15, "expos": 8, "news": 7}
INDEX_THRESHOLD = 70


# ---------------------------------------------------------------- sections
async def _duty_section(hs6: str, destination: str):
    try:
        d = await duty_engine.duty_and_benefits(hs6, origin=INDIA, destination=destination)
    except Exception as exc:
        logger.warning("duty section %s/%s: %s", hs6, destination, exc)
        return None
    if not d.get("ok") or not (d.get("importDuty") or d.get("exportBenefit")):
        return None
    return {
        "hsCode": d["hsCode"],
        "importDuty": d.get("importDuty"),
        "preferential": d.get("preferential"),
        "exportBenefit": d.get("exportBenefit"),
        "indiaBreakdown": d.get("indiaBreakdown"),
        "notes": d.get("notes") or [],
    }


async def _demand_section(hs6: str, country_name: str):
    try:
        s = await trade_intel.trade_stats(hs6)
    except Exception as exc:
        logger.warning("demand section %s: %s", hs6, exc)
        return None
    if not s.get("ok"):
        return None
    detail = None
    if country_name:
        try:
            detail = await trade_intel.importer_detail(hs6, country_name)
        except Exception as exc:
            logger.warning("importer detail %s/%s: %s", hs6, country_name, exc)
    return {
        "source": s.get("source"), "year": (detail or {}).get("year") or s.get("year"),
        "description": s.get("description"),
        "worldImportsUSD": s.get("totalWorldTradeUSD"),
        "countryImportsUSD": (detail or {}).get("countryImportsUSD"),
        "countryShare": (detail or {}).get("countryShare"),
        "countryRank": (detail or {}).get("countryRank"),
        "countriesReporting": (detail or {}).get("countriesReporting"),
        "topImporters": (s.get("topImporters") or [])[:8],
        "topExporters": (s.get("topExporters") or [])[:8],
        "trend": (s.get("trend") or [])[-6:],
    }


async def _buyer_section(country_name: str, hs_list, sector: str):
    """Real counts only. Coverage is currently Europe-heavy — never imply otherwise."""
    try:
        from buyer_membership import PUBLIC_Q
        base = dict(PUBLIC_Q)
        q = {**base, "$or": [{"country_name": country_name}, {"country": country_name}]}
        total = await db.entities.count_documents(q)
        by_hs = 0
        if total:
            fams = sorted({h for hs in hs_list for h in (hs, hs[:4], hs[:2])})
            by_hs = await db.entities.count_documents({**q, "hs_families": {"$in": fams}})
        by_sector = await db.entities.count_documents({**q, "sector": sector}) if total else 0
    except Exception as exc:
        logger.warning("buyer section %s: %s", country_name, exc)
        return {"covered": False, "total": 0, "matchingHs": 0, "matchingSector": 0}
    return {"covered": total > 0, "total": total, "matchingHs": by_hs,
            "matchingSector": by_sector,
            "note": None if total else "Buyer coverage for this market is being ingested — "
                                       "verified records are published only after sanctions screening."}


async def _expo_section(country_name: str, limit: int = 4):
    now = datetime.now(timezone.utc).isoformat()
    try:
        rows = await db.expo_listings.find(
            {"status": "published", "country": country_name},
            {"_id": 0, "id": 1, "name": 1, "city": 1, "startDate": 1, "sector": 1, "website": 1},
        ).sort("startDate", 1).to_list(limit)
        if not rows:
            rows = await db.expo_events.find(
                {"country": country_name, "starts_at": {"$gte": now}},
                {"_id": 0, "id": 1, "title": 1, "location": 1, "starts_at": 1, "url": 1, "source": 1},
            ).sort("starts_at", 1).to_list(limit)
    except Exception as exc:
        logger.warning("expo section %s: %s", country_name, exc)
        return []
    return rows


async def _news_section(country_name: str, limit: int = 4):
    cutoff = (datetime.now(timezone.utc) - timedelta(days=120)).isoformat()
    try:
        rows = await db.news_items.find(
            {"country": country_name, "publishedAt": {"$gte": cutoff}},
            {"_id": 0, "id": 1, "title": 1, "source": 1, "url": 1, "publishedAt": 1, "excerpt": 1},
        ).sort("publishedAt", -1).to_list(limit)
    except Exception as exc:
        logger.warning("news section %s: %s", country_name, exc)
        return []
    return rows


def _score(duty, demand, buyers, expos, news):
    s = 0
    if duty and duty.get("importDuty"):
        s += WEIGHTS["duty"]
    if demand and demand.get("worldImportsUSD"):
        s += WEIGHTS["demand"]
    if buyers and buyers.get("covered"):
        s += WEIGHTS["buyers"]
    if expos:
        s += WEIGHTS["expos"]
    if news:
        s += WEIGHTS["news"]
    return s


# ---------------------------------------------------------------- routes
@router.get("/catalogue")
async def catalogue():
    """Products, countries and regions that the SEO surfaces are allowed to render."""
    return {
        "products": [{"slug": k, **{x: v[x] for x in ("name", "sector", "hs", "primaryHs")}}
                     for k, v in PRODUCTS.items()],
        "countries": sorted(COUNTRIES.values(), key=lambda c: c["name"]),
        "regions": [{"slug": k, "name": v["name"], "countries":
                     [COUNTRY_BY_CODE[c.lstrip("0")]["slug"] for c in v["codes"]
                      if c.lstrip("0") in COUNTRY_BY_CODE]}
                    for k, v in REGIONS.items()],
        "indexThreshold": INDEX_THRESHOLD,
        "weights": WEIGHTS,
    }


PAGE_CACHE_TTL = 86400


async def _build_page_data(product: str, country: str, p: dict, c: dict):
    """Compute one guide payload. Sections run concurrently — the duty lookup is the
    slow leg (up to ~15s on a cold tariff cache) and must not be serialised behind it."""
    import asyncio
    hs = p["primaryHs"]
    duty, demand, buyers, expos, news, related = await asyncio.gather(
        _duty_section(hs, c["code"]),
        _demand_section(hs, c["name"]),
        _buyer_section(c["name"], p["hs"], p["sector"]),
        _expo_section(c["name"]),
        _news_section(c["name"]),
        _related_links(product, country),
    )

    score = _score(duty, demand, buyers, expos, news)
    indexable = bool(score >= INDEX_THRESHOLD and duty and duty.get("importDuty")
                     and demand and demand.get("worldImportsUSD"))

    sources = []
    if duty:
        sources.append({"field": "duty", "name": "World Bank WITS / UNCTAD TRAINS",
                        "asOf": (duty.get("importDuty") or {}).get("year")})
        if duty.get("exportBenefit"):
            sources.append({"field": "exportBenefit", "name": duty["exportBenefit"].get("source"),
                            "asOf": duty["exportBenefit"].get("effectiveDate")})
    if demand:
        sources.append({"field": "demand", "name": demand.get("source"), "asOf": demand.get("year")})
    if buyers and buyers.get("covered"):
        sources.append({"field": "buyers", "name": "Vametra Verified Buyer Intelligence (VBIE)",
                        "asOf": datetime.now(timezone.utc).strftime("%Y-%m-%d")})

    return {
        "ok": True,
        "product": {"slug": product, **{k: p[k] for k in ("name", "sector", "hs", "primaryHs")}},
        "country": c,
        "url": f"/export/{product}/to/{country}",
        "related": related,
        "duty": duty, "demand": demand, "buyers": buyers, "expos": expos, "news": news,
        "dataScore": score, "indexable": indexable,
        "sources": sources,
        "disclaimer": "Tariff and incentive figures are the latest officially published rates from the "
                      "sources shown and may lag the current year. Verify against the destination "
                      "customs tariff and DGFT notifications before contracting or shipping.",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/page-data/{product}/{country}")
async def product_country_page(product: str, country: str, force: bool = False):
    """Served from a 24h cache so the crawler pre-render worker always gets a fast
    response — a cold build can take ~15s, long enough for the worker to give up and
    serve the bare SPA shell to Googlebot."""
    p = PRODUCTS.get(product)
    c = COUNTRIES.get(country)
    if not p or not c:
        raise HTTPException(status_code=404, detail="Unknown product or country")

    cache_id = f"{product}:{country}"
    if not force:
        cached = await db.seo_page_cache.find_one({"_id": cache_id})
        if cached:
            # Stale-while-revalidate: a request never waits on a cold rebuild when any
            # copy exists — the edge pre-render worker would time out and cache a shell.
            if _cache_age(cached) >= PAGE_CACHE_TTL:
                asyncio.get_running_loop().create_task(_refresh_page_bg(product, country, p, c))
            return {**cached["payload"], "cachedAt": cached["at"]}

    payload = await _build_page_data(product, country, p, c)
    await _store_page(cache_id, payload)
    return payload


def _cache_age(cached) -> float:
    return (datetime.now(timezone.utc) - datetime.fromisoformat(cached["at"])).total_seconds()


async def _store_page(cache_id: str, payload: dict):
    await db.seo_page_cache.replace_one(
        {"_id": cache_id},
        {"_id": cache_id, "payload": payload, "at": datetime.now(timezone.utc).isoformat()},
        upsert=True)


_refreshing: set = set()


async def _refresh_page_bg(product, country, p, c):
    cache_id = f"{product}:{country}"
    if cache_id in _refreshing:
        return
    _refreshing.add(cache_id)
    try:
        await _store_page(cache_id, await _build_page_data(product, country, p, c))
    except Exception as exc:
        logger.warning("page cache bg refresh %s: %s", cache_id, exc)
    finally:
        _refreshing.discard(cache_id)


async def warm_page_cache(limit: int = 1000, force: bool = False):
    """Pre-build every guide payload so no crawler request ever pays the cold cost.
    Oldest cache entries go first; entries fresher than half the TTL are skipped unless
    forced; failures are retried so an upstream tariff hiccup cannot leave a hole."""
    started = datetime.now(timezone.utc)
    sem = asyncio.Semaphore(4)
    ages = {d["_id"]: d["at"] async for d in db.seo_page_cache.find({}, {"at": 1})}
    combos = [(ps, p, cs, c) for ps, p in PRODUCTS.items() for cs, c in COUNTRIES.items()]
    combos.sort(key=lambda x: ages.get(f"{x[0]}:{x[2]}", ""))  # missing/oldest first
    combos = combos[:limit]
    skipped, failed_ids, durations = 0, [], []

    async def one(idx, ps, p, cs, c):
        nonlocal skipped
        cache_id = f"{ps}:{cs}"
        at = ages.get(cache_id)
        if not force and at and _cache_age({"at": at}) < PAGE_CACHE_TTL / 2:
            skipped += 1
            cached = await db.seo_page_cache.find_one({"_id": cache_id}, {"payload.indexable": 1})
            return (cached or {}).get("payload", {}).get("indexable")
        await asyncio.sleep(0.25 * (idx % 4))
        async with sem:
            for attempt, backoff in ((1, 5), (2, 15), (3, 0)):
                t0 = datetime.now(timezone.utc)
                try:
                    payload = await _build_page_data(ps, cs, p, c)
                    await _store_page(cache_id, payload)
                    durations.append((datetime.now(timezone.utc) - t0).total_seconds())
                    return payload["indexable"]
                except Exception as exc:
                    logger.warning("page cache warm %s (attempt %s): %s", cache_id, attempt, exc)
                    if backoff:
                        await asyncio.sleep(backoff)
        failed_ids.append(cache_id)
        return None

    res = await asyncio.gather(*[one(i, *x) for i, x in enumerate(combos)])
    built = [r for r in res if r is not None]
    report = {"built": len(durations), "skippedFresh": skipped, "failed": len(failed_ids),
              "failedIds": failed_ids[:20], "indexable": sum(1 for r in built if r),
              "total": len(combos),
              "maxBuildSeconds": round(max(durations), 2) if durations else 0,
              "avgBuildSeconds": round(sum(durations) / len(durations), 2) if durations else 0}
    await _log_warm_run("page-data", started, report)
    return report


# Crawler pre-render snapshots expire after ~1h (cache-control max-age=3600). These static
# brand/hub pages have no backend data cache to protect them, so a first visit by an AI
# assistant or Googlebot after expiry pays a full render — and may time out into a shell.
PRERENDER_PATHS = [
    "/", "/about", "/contact", "/pricing", "/tools", "/tools/duty-calculator", "/tools/hsn-finder",
    "/tools/landed-cost-calculator", "/tools/export-incentive-finder", "/tools/find-buyers",
    "/tools/fill-my-container", "/tools/product-research", "/export", "/buyers", "/countries",
    "/corridors", "/customs-compliance", "/industries", "/academy", "/services", "/blog",
] + [f"/export/{p}" for p in PRODUCTS] + [f"/regions/{r}" for r in REGIONS] + [
    f"/countries/{c}" for c in ("india", "uae", "usa", "australia", "armenia")] + [
    f"/corridors/india-to-{c}" for c in ("uae", "usa", "australia", "armenia")] + [
    f"/products/{p}" for p in ("basmati-rice", "agarbatti", "spices", "textiles", "pharmaceuticals")] + [
    f"/industries/{i}" for i in ("agriculture", "food-processing", "textiles", "chemicals",
                                 "pharmaceuticals", "engineering", "handicrafts", "fmcg")]
PRERENDER_UA = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
SITE = "https://vametra.com"


async def warm_prerender(paths=None):
    """Request each key page as a crawler so the edge keeps a fresh, complete snapshot.
    Records word count per page: a snapshot under 150 words is flagged as a shell."""
    import re
    import httpx
    started = datetime.now(timezone.utc)
    paths = paths or PRERENDER_PATHS
    sem = asyncio.Semaphore(2)
    results = []

    async def one(path):
        async with sem:
            t0 = datetime.now(timezone.utc)
            row = {"path": path}
            try:
                async with httpx.AsyncClient(timeout=45, follow_redirects=True,
                                             headers={"User-Agent": PRERENDER_UA}) as cli:
                    r = await cli.get(f"{SITE}{path}")
                body = re.sub(r"<script.*?</script>|<style.*?</style>", " ", r.text, flags=re.S)
                words = len(re.sub(r"<[^>]+>", " ", body).split())
                row.update({"status": r.status_code, "words": words,
                            "renderedBy": r.headers.get("x-rendered-by"),
                            "title": bool(re.search(r"<title>[^<]+</title>", r.text)),
                            "shell": words < 150})
            except Exception as exc:
                row.update({"status": None, "error": str(exc)[:160], "shell": True})
            row["seconds"] = round((datetime.now(timezone.utc) - t0).total_seconds(), 2)
            results.append(row)
            await asyncio.sleep(0.25)

    await asyncio.gather(*[one(p) for p in paths])
    shells = [r["path"] for r in results if r.get("shell")]
    report = {"total": len(results), "ok": sum(1 for r in results if r.get("status") == 200 and not r["shell"]),
              "shells": shells, "errors": [r["path"] for r in results if r.get("error")],
              "maxSeconds": max((r["seconds"] for r in results), default=0),
              "pages": sorted(results, key=lambda r: r["path"])}
    if shells:
        logger.warning("prerender warm: %s shell snapshots: %s", len(shells), shells)
    await _log_warm_run("prerender", started, report)
    return report


async def _log_warm_run(kind: str, started: datetime, report: dict):
    try:
        await db.seo_warm_runs.insert_one({
            "kind": kind, "startedAt": started.isoformat(),
            "finishedAt": datetime.now(timezone.utc).isoformat(),
            "seconds": round((datetime.now(timezone.utc) - started).total_seconds(), 1),
            "report": report})
        old = await db.seo_warm_runs.find({"kind": kind}, {"_id": 1}).sort("startedAt", -1).skip(60).to_list(500)
        if old:
            await db.seo_warm_runs.delete_many({"_id": {"$in": [o["_id"] for o in old]}})
    except Exception as exc:
        logger.warning("warm run log: %s", exc)


@router.get("/warm-status")
async def warm_status(x_admin_token: str = Header(default=None)):
    """Admin: last page-data and prerender warm runs, plus page-cache freshness."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    out = {}
    for kind in ("page-data", "prerender"):
        runs = await db.seo_warm_runs.find({"kind": kind}, {"_id": 0}).sort("startedAt", -1).to_list(5)
        out[kind] = {"last": runs[0] if runs else None, "recent": [
            {k: r[k] for k in ("startedAt", "seconds")} | {"summary": {
                k: v for k, v in r["report"].items() if k not in ("pages", "failedIds")}}
            for r in runs]}
    ages = [_cache_age(d) async for d in db.seo_page_cache.find({}, {"at": 1})]
    out["pageCache"] = {"entries": len(ages), "expected": len(PRODUCTS) * len(COUNTRIES),
                        "oldestHours": round(max(ages) / 3600, 1) if ages else None,
                        "staleOverTtl": sum(1 for a in ages if a >= PAGE_CACHE_TTL)}
    m = await db.seo_matrix_cache.find_one({"_id": "matrix:all:all"})
    lock = await db.seo_locks.find_one({"_id": "lock:matrix:all:all"})
    out["matrix"] = {"cachedAt": (m or {}).get("at"), "rows": len((m or {}).get("rows", [])),
                     "indexable": sum(1 for r in (m or {}).get("rows", []) if r.get("indexable")),
                     "partial": bool((m or {}).get("partial")),
                     "buildingHere": "matrix:all:all" in _matrix_building,
                     "lockUntil": (lock or {}).get("until")}
    return out


_facts_cache = {"at": None, "data": None}


@router.get("/facts")
async def facts():
    """Live, verifiable platform figures for the dated data blocks on every public page.
    Nothing here is typed in by hand — every number is counted from the database."""
    now = datetime.now(timezone.utc)
    if _facts_cache["data"] and (now - _facts_cache["at"]).total_seconds() < 3600:
        return _facts_cache["data"]
    from vbie import PUBLIC_Q
    from trade_intel import HS_MAP_COLL
    q = dict(PUBLIC_Q)
    rows, generated = await _approved_rows()
    data = {
        "asOf": now.strftime("%B %Y"),
        "asOfDate": now.date().isoformat(),
        "hsCodes": await HS_MAP_COLL.count_documents({}),
        "tariffCountries": len(COUNTRIES),
        "buyerRecords": await db.entities.count_documents(q),
        "buyerCountries": len([c for c in await db.entities.distinct("country_name", q) if c]),
        "buyerSectors": len([s for s in await db.entities.distinct("sector", q) if s]),
        "guides": len(rows),
        "products": len(PRODUCTS),
        "regions": len(REGIONS),
        "guidesGeneratedAt": generated,
        "sources": {
            "tariff": "World Bank WITS / UNCTAD TRAINS",
            "demand": "OEC World (CEPII BACI / UN Comtrade)",
            "hs": "WCO HS-2022",
            "incentives": "DGFT Appendix 4R (RoDTEP)",
            "buyers": "Official trade registries, contact-verified and sanctions-screened",
        },
    }
    _facts_cache.update(at=now, data=data)
    return data


MATRIX_TTL = 86400
MATRIX_LOCK_MINUTES = 6  # short lease, renewed every flush — a dead builder frees it fast
_matrix_building: set = set()


def _matrix_age(doc) -> float:
    return (datetime.now(timezone.utc) - datetime.fromisoformat(doc["at"])).total_seconds()


def _matrix_payload(doc, min_score: int, limit: int, **extra):
    rows = [r for r in doc["rows"] if r["dataScore"] >= min_score][:limit]
    return {"count": len(rows), "indexable": sum(1 for r in rows if r["indexable"]),
            "cachedAt": doc["at"], "partial": bool(doc.get("partial")), "rows": rows, **extra}


async def _acquire_matrix_lock(cache_id: str) -> bool:
    """Cross-replica lease: production runs 2 pods and both used to rebuild at boot."""
    now = datetime.now(timezone.utc)
    try:
        res = await db.seo_locks.find_one_and_update(
            {"_id": f"lock:{cache_id}",
             "$or": [{"until": {"$exists": False}}, {"until": {"$lt": now.isoformat()}}]},
            {"$set": {"until": (now + timedelta(minutes=MATRIX_LOCK_MINUTES)).isoformat()}},
            upsert=False)
        if res is None:
            exists = await db.seo_locks.find_one({"_id": f"lock:{cache_id}"})
            if exists:
                return False
            await db.seo_locks.insert_one(
                {"_id": f"lock:{cache_id}",
                 "until": (now + timedelta(minutes=MATRIX_LOCK_MINUTES)).isoformat()})
        return True
    except Exception as exc:
        logger.warning("matrix lock %s: %s", cache_id, exc)
        return True


async def _renew_matrix_lock(cache_id: str):
    try:
        await db.seo_locks.update_one(
            {"_id": f"lock:{cache_id}"},
            {"$set": {"until": (datetime.now(timezone.utc)
                                + timedelta(minutes=MATRIX_LOCK_MINUTES)).isoformat()}})
    except Exception:
        pass


async def _release_matrix_lock(cache_id: str):
    try:
        await db.seo_locks.delete_one({"_id": f"lock:{cache_id}"})
    except Exception:
        pass


async def rebuild_matrix(product: str = None, region: str = None, if_stale: bool = False) -> dict:
    """Full recompute of the product x country matrix, persisted incrementally so a pod
    restart or a severed request never throws away the rows already scored."""
    cache_id = f"matrix:{product or 'all'}:{region or 'all'}"
    if if_stale:
        cur = await db.seo_matrix_cache.find_one({"_id": cache_id}, {"rows": 0})
        if cur and not cur.get("partial") and _matrix_age(cur) < MATRIX_TTL:
            return {"ok": True, "skipped": "cache fresh", "cachedAt": cur["at"]}
    if cache_id in _matrix_building:
        return {"ok": False, "skipped": "already building on this replica"}
    if not await _acquire_matrix_lock(cache_id):
        return {"ok": False, "skipped": "another replica holds the build lock"}
    _matrix_building.add(cache_id)
    started = datetime.now(timezone.utc)
    prev = await db.seo_matrix_cache.find_one({"_id": cache_id})
    prev_rows = [r for r in (prev or {}).get("rows", []) if r.get("indexable")]
    sem = asyncio.Semaphore(3)  # gentle on a half-core pod: this is a background job, not a request
    done: list = []

    async def flush(final: bool):
        done_urls = {r["url"] for r in done}
        rows = list(done)
        if not final:  # never shrink the published set mid-build — carry the old rows over
            rows += [r for r in (prev or {}).get("rows", []) if r.get("url") not in done_urls]
            await _renew_matrix_lock(cache_id)
        rows.sort(key=lambda r: (-r["dataScore"], -(r["countryImportsUSD"] or 0)))
        if not any(r["indexable"] for r in rows):
            if final and prev_rows:
                # A trade-data outage makes every row fail the gate; never let that overwrite
                # a good snapshot — it would silently drop ~800 URLs from the live sitemap.
                logger.warning("SEO matrix rebuild had 0 indexable rows (trade data unavailable)"
                               " — keeping previous snapshot of %s indexable rows from %s",
                               len(prev_rows), prev.get("at"))
            return
        await db.seo_matrix_cache.replace_one(
            {"_id": cache_id},
            {"_id": cache_id, "rows": rows, "at": datetime.now(timezone.utc).isoformat(),
             "partial": not final, "builtRows": len(rows)}, upsert=True)

    async def row(ps, p, cs, c, demand):
        async with sem:
            duty = await _duty_section(p["primaryHs"], c["code"])
            buyers = await _buyer_section(c["name"], p["hs"], p["sector"])
            expos = await _expo_section(c["name"], 1)
            news = await _news_section(c["name"], 1)
            d_country = None
            if demand:
                try:
                    d_country = await trade_intel.importer_detail(p["primaryHs"], c["name"])
                except Exception:
                    d_country = None
            score = _score(duty, demand, buyers, expos, news)
            done.append({
                "url": f"/export/{ps}/to/{cs}", "product": ps, "country": cs,
                "region": c["region"], "dataScore": score,
                "indexable": bool(score >= INDEX_THRESHOLD and duty and demand),
                "dutyRate": ((duty or {}).get("importDuty") or {}).get("rate"),
                "countryImportsUSD": (d_country or {}).get("countryImportsUSD"),
                "countryRank": (d_country or {}).get("countryRank"),
                "buyers": (buyers or {}).get("total", 0),
            })
            if len(done) % 40 == 0:
                await flush(final=False)

    try:
        tasks = []
        for ps in ([product] if product else list(PRODUCTS)):
            p = PRODUCTS.get(ps)
            if not p:
                continue
            demand = await _demand_section(p["primaryHs"], "")
            for cs, c in COUNTRIES.items():
                if (region and c["region"] != region) or c["code"] == INDIA:
                    continue
                tasks.append(row(ps, p, cs, c, demand))
        await asyncio.gather(*tasks)
        await flush(final=True)
        secs = round((datetime.now(timezone.utc) - started).total_seconds(), 1)
        logger.info("SEO matrix %s rebuilt: %s rows, %s indexable in %ss", cache_id, len(done),
                    sum(1 for r in done if r["indexable"]), secs)
        return {"ok": True, "rows": len(done), "indexable": sum(1 for r in done if r["indexable"]),
                "seconds": secs}
    finally:
        _matrix_building.discard(cache_id)
        await _release_matrix_lock(cache_id)


def _schedule_matrix_rebuild(product=None, region=None):
    try:
        asyncio.get_running_loop().create_task(rebuild_matrix(product, region))
    except RuntimeError:
        pass


@router.get("/matrix")
async def matrix(min_score: int = Query(0, ge=0, le=100), product: str = None,
                 region: str = None, limit: int = 400, force: bool = False):
    """Score every allowed product x country combination — drives publishing decisions
    and feeds the sitemap (only indexable rows are ever submitted). Served from the 24h
    cache only; a cold or stale cache is rebuilt in the background (a cold rebuild is
    440 rows of tariff + trade lookups and far exceeds any edge/proxy timeout)."""
    if not isinstance(min_score, int):  # called directly (warmers, cold-cache fallbacks)
        min_score = 0
    cache_id = f"matrix:{product or 'all'}:{region or 'all'}"
    if force:
        report = await rebuild_matrix(product, region)
        if not report.get("ok"):
            return {"count": 0, "indexable": 0, "rows": [], **report}
    cached = await db.seo_matrix_cache.find_one({"_id": cache_id})
    if cached and not cached.get("partial") and _matrix_age(cached) < MATRIX_TTL:
        return _matrix_payload(cached, min_score, limit)
    if not force:
        _schedule_matrix_rebuild(product, region)
    if cached:  # stale or partial but real — serve it rather than block
        return _matrix_payload(cached, min_score, limit, stale=True, building=True)
    return {"count": 0, "indexable": 0, "rows": [], "building": True}


@router.post("/matrix/rebuild")
async def matrix_rebuild_now(x_admin_token: str = Header(default=None), wait: bool = False):
    """Admin: start a matrix rebuild on this replica (background unless wait=true)."""
    if x_admin_token != ADMIN_TOKEN:
        raise HTTPException(status_code=403, detail="admin only")
    if wait:
        return await rebuild_matrix()
    _schedule_matrix_rebuild()
    return {"ok": True, "started": True}


IMPORTABLE_CACHES = ("seo_matrix_cache", "seo_page_cache", "duty_cache", "trade_cache")


@router.post("/cache-import")
async def cache_import(payload: dict, x_admin_token: str = Header(default=None)):
    """Admin: seed a cold deployment's SEO caches from a warm one (same schema, same code)
    so the sitemap and export guides are complete minutes after a DB switch, not hours."""
    if x_admin_token != ADMIN_TOKEN:
        raise HTTPException(status_code=403, detail="admin only")
    coll = payload.get("collection")
    docs = payload.get("docs") or []
    if coll not in IMPORTABLE_CACHES or not isinstance(docs, list):
        raise HTTPException(status_code=400, detail="collection must be one of %s" % (IMPORTABLE_CACHES,))
    written = 0
    for doc in docs:
        if not isinstance(doc, dict) or "_id" not in doc:
            continue
        await db[coll].replace_one({"_id": doc["_id"]}, doc, upsert=True)
        written += 1
    return {"ok": True, "collection": coll, "written": written}


@router.get("/cache-export")
async def cache_export(collection: str, skip: int = 0, limit: int = 50,
                       x_admin_token: str = Header(default=None)):
    """Admin: page through a cache collection (feeds /cache-import on another deployment)."""
    if x_admin_token != ADMIN_TOKEN:
        raise HTTPException(status_code=403, detail="admin only")
    if collection not in IMPORTABLE_CACHES:
        raise HTTPException(status_code=400, detail="collection must be one of %s" % (IMPORTABLE_CACHES,))
    docs = await db[collection].find({}).skip(skip).limit(min(limit, 100)).to_list(100)
    for d in docs:
        d["_id"] = str(d["_id"])
    total = await db[collection].count_documents({})
    return {"collection": collection, "total": total, "skip": skip,
            "docs": jsonable_encoder(docs)}


@router.post("/warm-pages")
async def warm_pages(x_admin_token: str = Header(default=None), limit: int = 1000, force: bool = False):
    """Admin: pre-build every guide payload so crawler requests are always warm."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    return await warm_page_cache(limit=limit, force=force)


@router.post("/warm-prerender")
async def warm_prerender_now(x_admin_token: str = Header(default=None)):
    """Admin: refresh the crawler snapshots of every key static page right now."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    return await warm_prerender()


@router.post("/refresh-all")
async def refresh_all(x_admin_token: str = Header(default=None)):
    """Admin: force-refresh every live data source behind the SEO pages."""
    import os
    if x_admin_token != os.environ.get("ADMIN_TOKEN", "leadnation-admin-2026"):
        raise HTTPException(status_code=403, detail="admin only")
    report = {}

    try:
        report["dutyAndRodtep"] = await duty_engine.refresh_all()
    except Exception as exc:
        report["dutyAndRodtep"] = f"error: {exc}"
    try:
        await db.trade_cache.delete_many({})
        await db.trade_hs_map.delete_many({})
        trade_intel._HS_MAP = {}
        mp = await trade_intel._load_hs_map()
        report["tradeStats"] = f"cache cleared, HS directory rebuilt ({len(mp)} codes)"
    except Exception as exc:
        report["tradeStats"] = f"error: {exc}"
    try:
        import news_engine
        report["news"] = await news_engine.refresh_news(trigger="admin-refresh-all")
    except Exception as exc:
        report["news"] = f"error: {exc}"
    try:
        import expo_live
        report["expos"] = await expo_live.run_engine(trigger="admin-refresh-all")
    except Exception as exc:
        report["expos"] = f"error: {exc}"

    report["at"] = datetime.now(timezone.utc).isoformat()
    return {"ok": True, "report": report}


# ---------------------------------------------------------------- region hubs
REGION_HUBS = {
    "europe": {
        "name": "Europe", "demonym": "European",
        "intro": ("Europe is the deepest verified-buyer market on Vametra AI and the most "
                  "document-driven: EU import duty is set by the Union's Common Customs Tariff, "
                  "so the rate is identical in every member state, while VAT, labelling and "
                  "product-conformity rules are national. Pick a country below to see the real "
                  "applied tariff for your product, the market's own import demand and the "
                  "verified importers we hold."),
        "facts": [
            "EU member states share one external tariff (Common Customs Tariff), so the duty rate is the same whichever member state clears the goods.",
            "Import VAT, labelling and conformity requirements are national — always check the destination state, not just 'the EU'.",
            "Agri-food consignments need SPS/phytosanitary documentation and EU-registered establishments for products of animal origin.",
            "The UK and Switzerland are outside the EU customs union — they set their own tariffs.",
        ],
    },
    "middle-east": {
        "name": "Middle East", "demonym": "Middle Eastern",
        "intro": ("The Gulf is the fastest-moving re-export and consumption hub for Asian and "
                  "African exporters: GCC states apply a 5% common external tariff on most goods "
                  "and 5% VAT in most members, and India's CEPA with the UAE removes duty on a "
                  "large share of tariff lines. Verified buyer records for this region are still "
                  "being ingested — demand figures below are real; buyer coverage is labelled "
                  "honestly per country."),
        "facts": [
            "GCC customs union applies a 5% common external tariff on most goods, with exemptions for many foodstuffs and medicines.",
            "VAT is 5% in the UAE, Bahrain, Oman and Qatar (0% on some goods) and 15% in Saudi Arabia.",
            "India–UAE CEPA removes or reduces duty on a large share of tariff lines — check the preferential rate before quoting.",
            "Saudi Arabia requires SABER/SASO conformity for regulated products; the UAE requires ESMA/MoIAT conformity for many categories.",
        ],
    },
    "asia-pacific": {
        "name": "Asia Pacific", "demonym": "Asia-Pacific",
        "intro": ("Asia Pacific holds the largest import volumes on earth and the widest tariff "
                  "spread — from zero-duty Singapore and Hong Kong to heavily protected "
                  "agri-food lines. It is also the densest FTA network in the world (ASEAN, "
                  "RCEP, CPTPP, bilateral CEPAs), so the preferential rate for your origin often "
                  "matters more than the MFN rate."),
        "facts": [
            "Tariffs vary enormously by country and product — always check the specific destination, not a regional average.",
            "RCEP, ASEAN and bilateral CEPAs can cut duty to zero for qualifying origin — certificates of origin are decisive.",
            "Japan, South Korea and Australia enforce strict food-safety, labelling and quarantine rules on agri-food imports.",
            "Singapore and Hong Kong are low/zero-duty re-export hubs rather than final-consumption markets.",
        ],
    },
    "americas": {
        "name": "Americas", "demonym": "American",
        "intro": ("The Americas split into two very different tariff worlds: USMCA North America, "
                  "where the United States classifies at 10-digit HTS and duty depends heavily on "
                  "origin rules, and Mercosur-led South America, where a common external tariff and "
                  "local registration requirements decide whether your price works at all. Demand is "
                  "large and dollar-denominated, and clearance is document-strict."),
        "facts": [
            "The United States classifies imports at 10-digit HTS level and charges duty on FOB value, not CIF — the same HS6 can carry several different US rates.",
            "US imports may also attract trade-remedy duties (Section 301, anti-dumping, countervailing) that sit on top of the MFN rate and are not visible in MFN tariff data.",
            "Mercosur members (Brazil, Argentina, Paraguay, Uruguay) apply a common external tariff, and Brazil adds federal and state taxes on import that often exceed the duty itself.",
            "Food, pharma and cosmetics need prior registration with the destination regulator (US FDA, Brazil ANVISA, Mexico COFEPRIS) before the first shipment can clear.",
        ],
    },
    "africa": {
        "name": "Africa", "demonym": "African",
        "intro": ("Africa is the fastest-growing import market for Indian agri-food, pharma and "
                  "engineering goods, and the most procedurally demanding: most countries sit inside "
                  "a regional customs union with a common external tariff, and many require "
                  "pre-shipment conformity assessment before the goods leave your port."),
        "facts": [
            "Most African states apply a regional common external tariff — ECOWAS, EAC, SADC or SACU — so the rate follows the bloc, not just the country.",
            "AfCFTA tariff liberalisation is phasing in between members; it does not reduce duty on goods arriving from outside Africa.",
            "Several markets require pre-export conformity assessment with a certificate issued before shipment — Nigeria SONCAP, Kenya PVoC, Tanzania PVoC, Egypt GOEIC registration.",
            "Letters of credit and documentary collection remain common; confirm the bank and FX-availability position before shipping on open account.",
        ],
    },
}

REGION_INDEX_MIN_GUIDES = 3


async def _region_rows(slug: str):
    """Matrix rows for a region, from the 24h matrix cache (computed on demand)."""
    cached = await db.seo_matrix_cache.find_one({"_id": "matrix:all:all"})
    fresh = cached and (datetime.now(timezone.utc)
                        - datetime.fromisoformat(cached["at"])).total_seconds() < 86400
    if fresh:
        return [r for r in cached["rows"] if r.get("region") == slug], cached["at"]
    own = await db.seo_matrix_cache.find_one({"_id": f"matrix:all:{slug}"})
    if own and (datetime.now(timezone.utc)
                - datetime.fromisoformat(own["at"])).total_seconds() < 86400:
        return own["rows"], own["at"]
    if cached:  # stale but real — serve it rather than block the page
        return [r for r in cached["rows"] if r.get("region") == slug], cached["at"]
    built = await matrix(region=slug, limit=1000)
    return built["rows"], datetime.now(timezone.utc).isoformat()


@router.get("/regions")
async def region_index():
    out = []
    for slug, hub in REGION_HUBS.items():
        rows, at = await _region_rows(slug)
        per_country = {}
        for r in rows:
            per_country[r["country"]] = max(per_country.get(r["country"], 0), r.get("buyers") or 0)
        out.append({
            "slug": slug, "name": hub["name"], "url": f"/regions/{slug}",
            "countries": len({r["country"] for r in rows}),
            "guides": sum(1 for r in rows if r["indexable"]),
            "buyers": sum(per_country.values()),
            "dataAsOf": at,
        })
    return {"total": len(out), "regions": out}


@router.get("/region/{slug}")
async def region_page(slug: str):
    hub = REGION_HUBS.get(slug)
    if not hub:
        raise HTTPException(status_code=404, detail="Unknown region")
    rows, at = await _region_rows(slug)
    if not rows:
        raise HTTPException(status_code=503, detail="Region data is being built — try again shortly")

    try:
        import content, engines
        corridor_slugs = set(content.CORRIDOR_DB.keys())
        profile_slugs = set(engines.COUNTRY_PROFILES.keys())
    except Exception:
        corridor_slugs, profile_slugs = set(), set()

    by_country = {}
    for r in rows:
        c = by_country.setdefault(r["country"], {"rows": [], "buyers": 0})
        c["rows"].append(r)
        c["buyers"] = max(c["buyers"], r.get("buyers") or 0)

    countries = []
    for cslug, agg in by_country.items():
        meta = COUNTRIES.get(cslug) or {}
        best = max(agg["rows"], key=lambda r: (r["indexable"], r.get("countryImportsUSD") or 0,
                                               r["dataScore"]))
        duties = [r["dutyRate"] for r in agg["rows"] if r.get("dutyRate") is not None]
        countries.append({
            "slug": cslug, "name": meta.get("name", cslug.replace("-", " ").title()),
            "code": meta.get("code", ""),
            "guides": [{"url": r["url"], "product": PRODUCTS[r["product"]]["name"],
                        "dutyRate": r["dutyRate"], "importsUSD": r.get("countryImportsUSD"),
                        "rank": r.get("countryRank")}
                       for r in sorted(agg["rows"], key=lambda r: -(r.get("countryImportsUSD") or 0))
                       if r["indexable"]][:4],
            "indexableGuides": sum(1 for r in agg["rows"] if r["indexable"]),
            "topImportsUSD": best.get("countryImportsUSD"),
            "topProduct": PRODUCTS[best["product"]]["name"],
            "dutyRange": ({"min": min(duties), "max": max(duties)} if duties else None),
            "buyers": agg["buyers"],
            "buyerCoverage": bool(agg["buyers"] > 0),
            "profileUrl": f"/countries/{cslug}" if cslug in profile_slugs else None,
            "corridorUrl": (f"/corridors/india-to-{cslug}"
                            if f"india-to-{cslug}" in corridor_slugs else None),
            "dutyToolUrl": f"/tools/duty-calculator?from={INDIA}&to={meta.get('code', '')}",
            "landedCostUrl": f"/tools/landed-cost-calculator?from={INDIA}&to={meta.get('code', '')}",
            "buyersUrl": f"/buyers?country={meta.get('name', '')}",
        })
    countries.sort(key=lambda c: (-(c["indexableGuides"]), -(c["topImportsUSD"] or 0)))

    products = {}
    for r in rows:
        p = products.setdefault(r["product"], {"slug": r["product"],
                                               "name": PRODUCTS[r["product"]]["name"],
                                               "sector": PRODUCTS[r["product"]]["sector"],
                                               "importsUSD": 0, "guides": 0, "markets": []})
        p["importsUSD"] += r.get("countryImportsUSD") or 0
        if r["indexable"]:
            p["guides"] += 1
            p["markets"].append({"url": r["url"], "country": (COUNTRIES.get(r["country"]) or {})
                                 .get("name", r["country"]),
                                 "importsUSD": r.get("countryImportsUSD")})
    product_list = sorted(products.values(), key=lambda p: -p["importsUSD"])
    for p in product_list:
        p["markets"] = sorted(p["markets"], key=lambda m: -(m["importsUSD"] or 0))[:5]

    indexable_guides = sum(1 for r in rows if r["indexable"])
    total_imports = sum(r.get("countryImportsUSD") or 0 for r in rows)
    buyer_total = sum(c["buyers"] for c in countries)
    indexable = bool(indexable_guides >= REGION_INDEX_MIN_GUIDES and total_imports > 0)

    return {
        "slug": slug, "name": hub["name"], "url": f"/regions/{slug}",
        "intro": hub["intro"], "facts": hub["facts"],
        "stats": {"countries": len(countries), "guides": indexable_guides,
                  "importsUSD": total_imports, "buyerRecords": buyer_total,
                  "buyerCoveredCountries": sum(1 for c in countries if c["buyerCoverage"])},
        "countries": countries, "products": product_list,
        "indexable": indexable,
        "indexNote": (None if indexable else
                      "This hub is not submitted for indexing yet — it needs at least "
                      f"{REGION_INDEX_MIN_GUIDES} product-market guides backed by real tariff and demand data."),
        "sources": [
            {"name": "World Bank WITS / UNCTAD TRAINS", "field": "import duty", "asOf": at[:10]},
            {"name": "OEC World (CEPII BACI / UN Comtrade)", "field": "import demand", "asOf": at[:10]},
            {"name": "Vametra Verified Buyer Intelligence (VBIE)", "field": "buyers", "asOf": at[:10]},
        ],
        "disclaimer": ("Tariff and demand figures carry the reporting year of their source and can lag "
                       "the current year. Verified buyer coverage differs by country and is stated per "
                       "country below — where it reads 'coverage expanding' we hold no screened records "
                       "for that market yet. Confirm duty and compliance in the destination's own tariff "
                       "schedule before contracting."),
        "dataAsOf": at,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


# ---------------------------------------------------------------- link graph (Part 5)
# seo_pages product slugs -> existing marketing product page slugs (content.py PRODUCTS_DB)
MARKETING_PRODUCT_SLUG = {
    "basmati-rice": "basmati-rice", "agarbatti": "agarbatti", "indian-spices": "spices",
    "cotton-textiles": "textiles", "pharmaceuticals": "pharmaceuticals",
}


async def _approved_rows():
    """Every gate-approved (indexable) product x country row, from the warmed matrix cache."""
    cached = await db.seo_matrix_cache.find_one({"_id": "matrix:all:all"})
    if not cached:
        built = await matrix(limit=1000)
        return ([r for r in built["rows"] if r["indexable"]],
                built.get("cachedAt") or datetime.now(timezone.utc).isoformat())
    return [r for r in cached["rows"] if r.get("indexable")], cached["at"]


def _corridor_slug(country_slug: str):
    try:
        import content
        s = f"india-to-{country_slug}"
        return f"/corridors/{s}" if s in content.CORRIDOR_DB else None
    except Exception:
        return None


async def _related_links(product: str, country: str):
    """Sibling links so no guide is a dead end: same product elsewhere, same market other products."""
    rows, _at = await _approved_rows()
    p, c = PRODUCTS[product], COUNTRIES[country]
    same_product = [{"url": r["url"], "country": (COUNTRIES.get(r["country"]) or {}).get("name", r["country"]),
                     "countrySlug": r["country"], "dutyRate": r["dutyRate"],
                     "importsUSD": r.get("countryImportsUSD"), "region": r.get("region")}
                    for r in rows if r["product"] == product and r["country"] != country]
    same_country = [{"url": r["url"], "product": PRODUCTS[r["product"]]["name"],
                     "productSlug": r["product"], "sector": PRODUCTS[r["product"]]["sector"],
                     "dutyRate": r["dutyRate"], "importsUSD": r.get("countryImportsUSD")}
                    for r in rows if r["country"] == country and r["product"] != product]
    same_product.sort(key=lambda r: -(r["importsUSD"] or 0))
    same_country.sort(key=lambda r: -(r["importsUSD"] or 0))
    region = next((k for k, v in REGIONS.items() if c["code"] in v["codes"]), None)
    return {
        "productHub": f"/export/{product}", "productName": p["name"],
        "guidesIndex": "/export",
        "regionHub": (f"/regions/{region}" if region in REGION_HUBS else None),
        "regionName": (REGION_HUBS[region]["name"] if region in REGION_HUBS else None),
        "marketingProduct": (f"/products/{MARKETING_PRODUCT_SLUG[product]}"
                             if product in MARKETING_PRODUCT_SLUG else None),
        "corridor": _corridor_slug(country),
        "countryProfile": (f"/countries/{country}" if country in _profile_slugs() else None),
        "sameProductMarkets": same_product[:8],
        "sameCountryProducts": same_country[:8],
    }


def _profile_slugs():
    try:
        import engines
        return set(engines.COUNTRY_PROFILES.keys())
    except Exception:
        return set()


@router.get("/guides")
async def guides_index():
    """Every published export guide, grouped by product and by region — the publish batch + hub index."""
    rows, at = await _approved_rows()
    by_product, by_region = {}, {}
    for r in rows:
        p = PRODUCTS[r["product"]]
        cname = (COUNTRIES.get(r["country"]) or {}).get("name", r["country"])
        entry = {"url": r["url"], "country": cname, "countrySlug": r["country"],
                 "dutyRate": r["dutyRate"], "importsUSD": r.get("countryImportsUSD"),
                 "region": r.get("region")}
        bp = by_product.setdefault(r["product"], {"slug": r["product"], "name": p["name"],
                                                  "sector": p["sector"], "hub": f"/export/{r['product']}",
                                                  "primaryHs": p["primaryHs"], "markets": []})
        bp["markets"].append(entry)
        br = by_region.setdefault(r.get("region") or "other",
                                  {"slug": r.get("region"), "guides": 0, "countries": set()})
        br["guides"] += 1
        br["countries"].add(cname)
    for bp in by_product.values():
        bp["markets"].sort(key=lambda m: -(m["importsUSD"] or 0))
        bp["marketCount"] = len(bp["markets"])
        bp["demandUSD"] = sum(m["importsUSD"] or 0 for m in bp["markets"])
    products = sorted(by_product.values(), key=lambda p: -p["demandUSD"])
    regions = [{"slug": k, "name": (REGION_HUBS.get(k) or {}).get("name", k.title()),
                "url": (f"/regions/{k}" if k in REGION_HUBS else None),
                "guides": v["guides"], "countries": len(v["countries"])}
               for k, v in sorted(by_region.items(), key=lambda kv: -kv[1]["guides"])]
    return {"total": len(rows), "url": "/export", "products": products, "regions": regions,
            "dataAsOf": at}


@router.get("/product-hub/{product}")
async def product_hub(product: str):
    """One product, every gate-approved market — the parent page for its guides."""
    p = PRODUCTS.get(product)
    if not p:
        raise HTTPException(status_code=404, detail="Unknown product")
    rows, at = await _approved_rows()
    mine = [r for r in rows if r["product"] == product]
    if not mine:
        raise HTTPException(status_code=404, detail="No published markets for this product yet")

    markets = []
    for r in sorted(mine, key=lambda r: -(r.get("countryImportsUSD") or 0)):
        c = COUNTRIES.get(r["country"]) or {}
        markets.append({"url": r["url"], "country": c.get("name", r["country"]),
                        "countrySlug": r["country"], "code": c.get("code"),
                        "region": r.get("region"),
                        "regionHub": (f"/regions/{r.get('region')}"
                                      if r.get("region") in REGION_HUBS else None),
                        "dutyRate": r["dutyRate"], "importsUSD": r.get("countryImportsUSD"),
                        "rank": r.get("countryRank"), "buyers": r.get("buyers") or 0,
                        "dutyToolUrl": f"/tools/duty-calculator?hs={p['primaryHs']}&from={INDIA}&to={c.get('code','')}",
                        "landedCostUrl": f"/tools/landed-cost-calculator?hs={p['primaryHs']}&from={INDIA}&to={c.get('code','')}",
                        "buyersUrl": f"/buyers?hs={p['primaryHs']}&country={c.get('name','')}",
                        "corridor": _corridor_slug(r["country"])})
    duties = [m["dutyRate"] for m in markets if m["dutyRate"] is not None]
    return {
        "slug": product, "name": p["name"], "sector": p["sector"],
        "hsCodes": p["hs"], "primaryHs": p["primaryHs"], "aka": p.get("aka", []),
        "url": f"/export/{product}",
        "stats": {"markets": len(markets),
                  "demandUSD": sum(m["importsUSD"] or 0 for m in markets),
                  "dutyMin": (min(duties) if duties else None),
                  "dutyMax": (max(duties) if duties else None),
                  "buyerRecords": sum(m["buyers"] for m in markets),
                  "zeroDutyMarkets": sum(1 for d in duties if d == 0)},
        "markets": markets,
        "regions": [{"slug": k, "name": v["name"], "url": f"/regions/{k}",
                     "markets": sum(1 for m in markets if m["region"] == k)}
                    for k, v in REGION_HUBS.items()
                    if any(m["region"] == k for m in markets)],
        "relatedProducts": [{"slug": s, "name": PRODUCTS[s]["name"], "url": f"/export/{s}",
                             "sector": PRODUCTS[s]["sector"]}
                            for s in PRODUCTS if s != product][:7],
        "tools": {"hsnFinder": f"/tools/hsn-finder?q={p['primaryHs']}&from={INDIA}",
                  "dutyCalculator": f"/tools/duty-calculator?hs={p['primaryHs']}&from={INDIA}",
                  "landedCost": f"/tools/landed-cost-calculator?hs={p['primaryHs']}&from={INDIA}",
                  "productResearch": f"/tools/product-research?hs={p['primaryHs']}",
                  "buyers": f"/buyers?hs={p['primaryHs']}",
                  "brain": f"/brain?q=Which market should I export {p['name']} to first and why%3F"},
        "marketingProduct": (f"/products/{MARKETING_PRODUCT_SLUG[product]}"
                             if product in MARKETING_PRODUCT_SLUG else None),
        "guidesIndex": "/export",
        "sources": [{"name": "World Bank WITS / UNCTAD TRAINS", "field": "duty", "asOf": at[:10]},
                    {"name": "OEC World (CEPII BACI / UN Comtrade)", "field": "demand", "asOf": at[:10]}],
        "disclaimer": ("Duty and demand figures carry the reporting year of their source and can lag the "
                       "current year. Only markets with real tariff and demand data are published here."),
        "dataAsOf": at,
    }


@router.get("/guides-by-country/{country}")
async def guides_by_country(country: str):
    """Published guides for one market — used by country profiles and corridor pages."""
    c = COUNTRIES.get(country)
    rows, at = await _approved_rows()
    mine = [r for r in rows if r["country"] == country]
    return {"country": (c or {}).get("name", country), "countrySlug": country,
            "total": len(mine), "dataAsOf": at,
            "regionHub": next((f"/regions/{k}" for k, v in REGIONS.items()
                               if c and c["code"] in v["codes"] and k in REGION_HUBS), None),
            "guides": [{"url": r["url"], "product": PRODUCTS[r["product"]]["name"],
                        "productSlug": r["product"], "productHub": f"/export/{r['product']}",
                        "sector": PRODUCTS[r["product"]]["sector"], "dutyRate": r["dutyRate"],
                        "importsUSD": r.get("countryImportsUSD")}
                       for r in sorted(mine, key=lambda r: -(r.get("countryImportsUSD") or 0))]}
