"""Прогон демо-сценариев: python scripts/check_scenarios.py (из папки backend)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from toqta.demo import SCENARIOS  # noqa: E402
from toqta.service import ToqtaService  # noqa: E402


def run(s: ToqtaService, sc: dict) -> dict:
    d = s.assess({**sc, "scenario_id": sc["id"]})
    contrib = ", ".join(f"{c['group']}:{c['value']:+.2f}" for c in d["contributions"])
    print(
        f"{sc['id']:>12}: ожидалось {sc['expected']:>5} | риск {d['risk']:.3f} -> {d['level']:>5}"
        f" | схема {d['typology']['key']} ({d['typology']['share']:.2f}) | {contrib} | {d['latency_ms']} мс"
    )
    return d


def main() -> None:
    s = ToqtaService.load()
    print("Получатели:")
    for r in s.meta()["recipients"]:
        print(f"  {r['id']:>9} {r['name']:<10} возраст {r['age_days']:>5} д, отправителей {r['unique_senders_7d']:>3}, транзит {r['passthrough']:.2f}, сеть {r['network_risk']:.2f}")
    ds = {sc["id"]: run(s, sc) for sc in SCENARIOS}
    res = s.feedback(ds["safe_account"]["id"], "fraud")
    print(res["effect"]["text"])
    for a in res["effect"]["top_affected"][:5]:
        print(f"    {a['label']}: {a['before']:.2f} -> {a['after']:.2f}")
    print("После подтверждения мошенничества:")
    run(s, SCENARIOS[-1])


if __name__ == "__main__":
    main()
