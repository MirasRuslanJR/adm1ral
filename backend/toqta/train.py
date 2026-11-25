"""Генерация синтетического мира, обучение модели и сохранение артефактов.

Запуск: python -m toqta.train
"""

from __future__ import annotations

import json
import pickle
import time

from . import config
from .synth import build_world, generate_transactions
from .model import train_and_evaluate


def train_all(verbose: bool = True) -> dict:
    t0 = time.perf_counter()
    world = build_world()
    if verbose:
        print(f"Мир: {len(world.accounts)} счетов, {world.graph.number_of_edges()} связей, {len(world.clients)} клиентов ({time.perf_counter() - t0:.1f} с)")
    X, y, groups = generate_transactions(world)
    if verbose:
        print(f"Датасет: {len(y)} попыток переводов, доля мошенничества {(y != 0).mean():.3f}")
    model, metrics = train_and_evaluate(X, y, groups)
    metrics["train_seconds"] = round(time.perf_counter() - t0, 1)

    config.ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(config.ARTIFACTS_DIR / "model.pkl", "wb") as fh:
        pickle.dump(model, fh)
    with open(config.ARTIFACTS_DIR / "world.pkl", "wb") as fh:
        pickle.dump(world, fh)
    with open(config.ARTIFACTS_DIR / "metrics.json", "w", encoding="utf-8") as fh:
        json.dump(metrics, fh, ensure_ascii=False, indent=2)

    if verbose:
        m = metrics["model"]
        tx = metrics["transaction_only"]
        print(f"ROC-AUC {m['roc_auc']:.3f} (только транзакция: {tx['roc_auc']:.3f})")
        print(f"PR-AUC  {m['pr_auc']:.3f} (только транзакция: {tx['pr_auc']:.3f})")
        print(f"Recall при FPR 1%: {m['recall_at_1pct_fpr']:.3f} (только транзакция: {tx['recall_at_1pct_fpr']:.3f})")
        for name, t in metrics["thresholds"].items():
            print(f"  {name:>5} >={t['threshold']:.2f}: precision {t['precision']:.3f} recall {t['recall']:.3f} FPR {t['fpr']:.4f}")
        r = metrics["rules"]
        print(f"Правила: precision {r['precision']:.3f} recall {r['recall']:.3f} FPR {r['fpr']:.4f}; модель при том же FPR: recall {r['model_recall_at_same_fpr']:.3f}")
        print(f"Тип схемы: accuracy {metrics['typology']['accuracy']:.3f}, macro-F1 {metrics['typology']['macro_f1']:.3f}")
        print(f"Готово за {metrics['train_seconds']} с, артефакты: {config.ARTIFACTS_DIR}")
    return metrics


if __name__ == "__main__":
    train_all()
