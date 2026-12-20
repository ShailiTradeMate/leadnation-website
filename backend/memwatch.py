"""Keeps the worker's memory low: fewer malloc arenas, freed memory handed back to the OS, admin read-out."""
import gc
import os
import sys
import ctypes
import asyncio
import logging

from fastapi import APIRouter, Depends

try:
    _libc = ctypes.CDLL("libc.so.6")
except OSError:
    _libc = None


def tune():
    """Call before the heavy imports: threads then share 2 arenas and big blocks go back to the OS when freed."""
    if not _libc:
        return
    try:
        _libc.mallopt(-8, 2)            # M_ARENA_MAX
        _libc.mallopt(-1, 128 * 1024)   # M_TRIM_THRESHOLD
        _libc.mallopt(-3, 128 * 1024)   # M_MMAP_THRESHOLD
    except Exception as exc:
        logging.warning("malloc tuning skipped: %s", exc)


def rss_mb():
    try:
        with open("/proc/self/status") as f:
            return int(f.read().split("VmRSS:")[1].split()[0]) // 1024
    except Exception:
        return None


def trim():
    gc.collect()
    if _libc:
        try:
            _libc.malloc_trim(0)
        except Exception:
            pass


async def _loop():
    while True:
        await asyncio.sleep(300)
        before = rss_mb()
        await asyncio.to_thread(trim)
        logging.info("memwatch: rss %s MB -> %s MB", before, rss_mb())


def start():
    asyncio.create_task(_loop())


def _dir_mb(path):
    total = 0
    for root, _d, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                pass
    return total // (1024 * 1024)


def _limit_mb():
    for p in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            v = open(p).read().strip()
            return None if v == "max" else int(v) // (1024 * 1024)
        except Exception:
            continue
    return None


def _cgroup_mb():
    out = {}
    try:
        for line in open("/sys/fs/cgroup/memory.stat"):
            k, v = line.split()
            if k in ("anon", "file", "shmem", "kernel", "slab"):
                out[k] = int(v) // (1024 * 1024)
    except Exception:
        pass
    return out


def make_router(require_admin):
    router = APIRouter(prefix="/admin/memory", dependencies=[Depends(require_admin)])

    @router.get("")
    async def memory():
        heavy = ["litellm", "openai", "pandas", "numpy", "fitz", "PIL", "docx", "openpyxl", "boto3", "grpc", "firebase_admin", "lxml"]
        return {"rssMb": rss_mb(), "limitMb": _limit_mb(), "cgroupMb": _cgroup_mb(), "modules": len(sys.modules),
                "heavyLoaded": [m for m in heavy if m in sys.modules], "gcObjects": len(gc.get_objects()),
                "tasks": len(asyncio.all_tasks()), "videoCacheMb": _dir_mb("/tmp/academy_video")}

    @router.post("/trim")
    async def trim_now():
        before = rss_mb()
        await asyncio.to_thread(trim)
        return {"beforeMb": before, "afterMb": rss_mb()}

    return router
