"""Замер задержки и пропускной способности.

python scripts/benchmark.py            # в процессе, без сети
python scripts/benchmark.py --http URL  # через HTTP к запущенному серверу (dry_run, журнал не засоряется)
"""

import argparse
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from toqta.demo import SCENARIOS  # noqa: E402


def report(name: str, lat_ms: list[float], wall: float) -> None:
    lat = sorted(lat_ms)
    p = lambda q: lat[min(len(lat) - 1, int(q * len(lat)))]  # noqa: E731
    print(f"{name}: {len(lat)} решений, p50 {p(0.5):.1f} мс, p95 {p(0.95):.1f} мс, max {lat[-1]:.1f} мс, {len(lat) / wall:.0f} решений/с")


def in_process(n: int) -> None:
    from toqta.service import ToqtaService

    s = ToqtaService.load()
    for sc in SCENARIOS:  # прогрев
        s.assess(sc, log=False)
    lat = []
    t0 = time.perf_counter()
    for i in range(n):
        t = time.perf_counter()
        s.assess(SCENARIOS[i % len(SCENARIOS)], log=False)
        lat.append((time.perf_counter() - t) * 1000)
    report("В процессе, 1 поток", lat, time.perf_counter() - t0)


def http(url: str, n: int, workers: int) -> None:
    import httpx

    payloads = [{k: sc[k] for k in ("client_id", "recipient_id", "amount", "hour", "context")} | {"dry_run": True} for sc in SCENARIOS]
    with httpx.Client(base_url=url, timeout=30) as c:
        for p in payloads:
            c.post("/api/assess", json=p).raise_for_status()

        def one(i: int) -> float:
            t = time.perf_counter()
            c.post("/api/assess", json=payloads[i % len(payloads)]).raise_for_status()
            return (time.perf_counter() - t) * 1000

        t0 = time.perf_counter()
        with ThreadPoolExecutor(workers) as ex:
            lat = list(ex.map(one, range(n)))
        report(f"HTTP, {workers} параллельных клиентов, 1 процесс uvicorn", lat, time.perf_counter() - t0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--http")
    ap.add_argument("-n", type=int, default=600)
    ap.add_argument("--workers", type=int, default=8)
    a = ap.parse_args()
    if a.http:
        http(a.http, a.n, a.workers)
    else:
        in_process(a.n)
