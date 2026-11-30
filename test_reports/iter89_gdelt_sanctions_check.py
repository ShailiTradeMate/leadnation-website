# Iteration 89: functional checks for GDELT throttle/cooldown and Mongo-backed sanctions cache (monkeypatched, no live calls)
import asyncio
import sys
import time
from dotenv import load_dotenv

load_dotenv('/app/backend/.env')
sys.path.insert(0, '/app/backend')

import httpx  # noqa: E402
import news_engine as N  # noqa: E402
import vbie_connectors as C  # noqa: E402

results = []


def rec(name, ok, detail=""):
    results.append((name, ok))
    print(f"[{'PASS' if ok else 'FAIL'}] {name} {detail}")


class FakeResp:
    def __init__(self, status, text):
        self.status_code = status
        self.text = text
        self.content = text.encode()

    def json(self):
        import json
        return json.loads(self.text)


async def gdelt_tests():
    calls = []
    mode = {"status": 200}
    orig_get = httpx.AsyncClient.get

    async def fake_get(self, url, *a, **kw):
        calls.append(time.monotonic())
        if mode["status"] == 429:
            return FakeResp(429, "Please limit requests to one every 5 seconds")
        return FakeResp(200, '{"articles":[{"title":"TEST_article %d","url":"https://x/%d","seendate":"20261101T000000Z"}]}' % (len(calls), len(calls)))

    httpx.AsyncClient.get = fake_get
    try:
        N._GDELT_LOCK = None
        N._GDELT_LAST = 0.0
        N._GDELT_COOLDOWN_UNTIL = 0.0
        t0 = time.monotonic()
        out = await asyncio.gather(*[N._fetch_gdelt("trade", "Global", "", 20) for _ in range(3)])
        gaps = [calls[i] - calls[i - 1] for i in range(1, len(calls))]
        rec("gdelt 3 calls issued", len(calls) == 3, f"calls={len(calls)}")
        rec("gdelt spacing >=5s", all(g >= 5.0 for g in gaps), f"gaps={[round(g,2) for g in gaps]}")
        rec("gdelt returns items", all(len(o) == 1 for o in out), f"lens={[len(o) for o in out]} total={round(time.monotonic()-t0,2)}s")

        # 429 -> cooldown
        mode["status"] = 429
        n_before = len(calls)
        r = await N._fetch_gdelt("trade", "Global", "", 20)
        rec("gdelt 429 returns []", r == [])
        rec("gdelt cooldown set ~600s", N._GDELT_COOLDOWN_UNTIL - time.monotonic() > 590,
            f"remaining={round(N._GDELT_COOLDOWN_UNTIL - time.monotonic(),1)}")
        n_after429 = len(calls)
        t1 = time.monotonic()
        r2 = await N._fetch_gdelt("trade", "Global", "", 20)
        dt = time.monotonic() - t1
        rec("gdelt in cooldown returns [] fast without HTTP", r2 == [] and dt < 0.5 and len(calls) == n_after429,
            f"dt={round(dt,3)}s httpcalls_added={len(calls)-n_after429} (429 call added {n_after429-n_before})")

        # Edge: calls already queued on the lock when the 429 lands -> do they still fire HTTP?
        N._GDELT_LOCK = None
        N._GDELT_LAST = 0.0
        N._GDELT_COOLDOWN_UNTIL = 0.0
        mode["status"] = 429

        async def yielding_get(self, url, *a, **kw):  # real HTTP yields to the loop
            calls.append(time.monotonic())
            await asyncio.sleep(0.3)
            return FakeResp(429, "Please limit requests to one every 5 seconds")
        httpx.AsyncClient.get = yielding_get
        start = len(calls)
        t2 = time.monotonic()
        await asyncio.gather(*[N._fetch_gdelt("trade", "Global", "", 20) for _ in range(3)])
        fired = len(calls) - start
        rec("gdelt queued waiters skip HTTP after 429 (edge)", fired == 1,
            f"http_calls_fired={fired} elapsed={round(time.monotonic()-t2,1)}s")
    finally:
        httpx.AsyncClient.get = orig_get
        N._GDELT_COOLDOWN_UNTIL = 0.0


async def sanctions_tests():
    async def boom(self, url, *a, **kw):
        raise RuntimeError(f"HTTP called unexpectedly: {url}")

    orig = httpx.AsyncClient.get
    httpx.AsyncClient.get = boom
    try:
        doc = await C.db.vbie_sanctions_cache.find_one({"_id": "csl"}, {"names": {"$slice": 3}, "at": 1})
        rec("mongo csl doc exists", bool(doc))
        if doc:
            rec("mongo doc fields names(list)/at(ISO)", isinstance(doc.get("names"), list) and isinstance(doc.get("at"), str),
                f"at={doc.get('at')}")
            from datetime import datetime
            datetime.fromisoformat(doc["at"])
        C._CSL_CACHE = None
        C._CSL_AT = None
        t = time.monotonic()
        s = await C.load_sanctions()
        dt = time.monotonic() - t
        rec("load_sanctions from mongo >50k names <5s no HTTP", isinstance(s, set) and len(s) > 50000 and dt < 5,
            f"n={len(s)} dt={round(dt,2)}s")
    finally:
        httpx.AsyncClient.get = orig


async def main():
    await gdelt_tests()
    await sanctions_tests()
    fails = [n for n, ok in results if not ok]
    print(f"\nSUMMARY: {len(results)-len(fails)}/{len(results)} passed; fails={fails}")


asyncio.run(main())
