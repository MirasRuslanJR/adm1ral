"""Обучение и оценка модели. Все метрики считаются на отложенной выборке клиентов."""

from __future__ import annotations

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import GroupShuffleSplit

from . import config
from .explain import batch_group_importance, fraud_probability
from .features import CLASSES, FEATURE_INDEX, FRAUD_TYPES, GROUP_INDICES, GROUP_LABELS, TRANSACTION_ONLY, baseline_vector, to_row

# Линзы для абляционного анализа: какие группы признаков убираются из модели.
LENSES = {
    "context": ["call", "device", "behavior"],
    "recipient_network": ["recipient", "network"],
}


def make_model(seed: int = config.SEED) -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(
        max_iter=250,
        learning_rate=0.06,
        max_leaf_nodes=24,
        min_samples_leaf=40,
        l2_regularization=2.0,
        random_state=seed,
    )


def split(X, y, groups, seed: int = config.SEED):
    gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed)
    train_idx, test_idx = next(gss.split(X, y, groups))
    return train_idx, test_idx


def rules_baseline(X: np.ndarray) -> np.ndarray:
    """Типичный набор статических правил транзакционного антифрода."""
    c = FEATURE_INDEX
    big_new = (X[:, c["recipient_new"]] == 1) & (X[:, c["amount_to_median"]] > 5)
    device_drain = (X[:, c["new_device"]] == 1) & (X[:, c["amount_to_balance"]] > 0.5)
    drain_new = (X[:, c["recipient_new"]] == 1) & (X[:, c["amount_to_balance"]] > 0.8)
    return (big_new | device_drain | drain_new).astype(int)


def _threshold_metrics(y_true: np.ndarray, flagged: np.ndarray) -> dict:
    tp = int(((flagged == 1) & (y_true == 1)).sum())
    fp = int(((flagged == 1) & (y_true == 0)).sum())
    fn = int(((flagged == 0) & (y_true == 1)).sum())
    tn = int(((flagged == 0) & (y_true == 0)).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return {
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "fpr": fp / (fp + tn) if fp + tn else 0.0,
        "fnr": fn / (fn + tp) if fn + tp else 0.0,
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
    }


def _curve_points(x: np.ndarray, y: np.ndarray, n: int = 80) -> list[list[float]]:
    idx = np.unique(np.linspace(0, len(x) - 1, n).astype(int))
    return [[round(float(x[i]), 4), round(float(y[i]), 4)] for i in idx]


def recall_at_fpr(y_true: np.ndarray, score: np.ndarray, target_fpr: float) -> float:
    fpr, tpr, _ = roc_curve(y_true, score)
    ok = fpr <= target_fpr
    return float(tpr[ok].max()) if ok.any() else 0.0


def train_and_evaluate(X: np.ndarray, y: np.ndarray, groups: np.ndarray, seed: int = config.SEED):
    train_idx, test_idx = split(X, y, groups, seed)
    Xtr, ytr, Xte, yte = X[train_idx], y[train_idx], X[test_idx], y[test_idx]

    model = make_model(seed).fit(Xtr, ytr)
    score = fraud_probability(model, Xte)
    yb = (yte != 0).astype(int)

    # Базовая линия 1: та же модель, но только на транзакционных признаках.
    cols = [FEATURE_INDEX[k] for k in TRANSACTION_ONLY]
    tx_model = make_model(seed).fit(Xtr[:, cols], (ytr != 0).astype(int))
    tx_score = tx_model.predict_proba(Xte[:, cols])[:, 1]
    # Базовая линия 2: статические правила.
    rules_flag = rules_baseline(Xte)

    thresholds = {}
    for name, t in config.THRESHOLDS.items():
        m = _threshold_metrics(yb, (score >= t).astype(int))
        # В синтетике мошенничества ~4%, в реальном потоке намного меньше. Пересчитываем
        # точность по формуле Байеса для предполагаемых долей (это допущение, а не измерение).
        m["precision_at_prevalence"] = {
            str(pi): (m["recall"] * pi) / (m["recall"] * pi + m["fpr"] * (1 - pi)) if m["recall"] * pi + m["fpr"] * (1 - pi) > 0 else 0.0
            for pi in (0.01, 0.001)
        }
        thresholds[name] = {"threshold": t, **m}

    fpr, tpr, _ = roc_curve(yb, score)
    tx_fpr, tx_tpr, _ = roc_curve(yb, tx_score)
    prec, rec, _ = precision_recall_curve(yb, score)
    tx_prec, tx_rec, _ = precision_recall_curve(yb, tx_score)

    # Тип схемы: среди настоящих случаев мошенничества, argmax по мошенническим классам.
    fraud_mask = yte != 0
    proba_te = model.predict_proba(Xte[fraud_mask])
    pred_type = proba_te[:, 1:].argmax(axis=1) + 1
    cm = confusion_matrix(yte[fraud_mask], pred_type, labels=list(range(1, len(CLASSES))))

    # Абляционный анализ: та же модель без одной из линз. Показывает, за что отвечает каждая линза.
    def lens_row(key: str, label: str, m, cols: list[int]) -> dict:
        s_ = 1.0 - m.predict_proba(Xte[:, cols])[:, 0]
        pred = m.predict_proba(Xte[fraud_mask][:, cols])[:, 1:].argmax(axis=1) + 1
        yt = yte[fraud_mask]
        ato = CLASSES.index("account_takeover")
        return {
            "key": key,
            "label": label,
            "roc_auc": float(roc_auc_score(yb, s_)),
            "pr_auc": float(average_precision_score(yb, s_)),
            "recall_at_1pct_fpr": recall_at_fpr(yb, s_, 0.01),
            "typology_accuracy": float((pred == yt).mean()),
            "typology_macro_f1": float(f1_score(yt, pred, average="macro")),
            "takeover_recognized": float((pred[yt == ato] == ato).mean()),
        }

    all_cols = list(range(X.shape[1]))
    ablation = [lens_row("all", "Все три линзы", model, all_cols)]
    for key, label in (("context", "Без контекста сессии"), ("recipient_network", "Без получателя и сети")):
        drop = {i for g in LENSES[key] for i in GROUP_INDICES[g]}
        cols = [c for c in all_cols if c not in drop]
        ablation.append(lens_row(key, label, make_model(seed).fit(Xtr[:, cols], ytr), cols))

    rules_metrics = _threshold_metrics(yb, rules_flag)
    rules_fpr = rules_metrics["fpr"]

    base = np.array(to_row(baseline_vector()))
    rng = np.random.default_rng(seed)
    fraud_rows = Xte[fraud_mask]
    sample = fraud_rows[rng.choice(len(fraud_rows), size=min(300, len(fraud_rows)), replace=False)]
    importance = batch_group_importance(model, sample, base)

    metrics = {
        "dataset": {
            "rows": int(len(y)),
            "train_rows": int(len(train_idx)),
            "test_rows": int(len(test_idx)),
            "fraud_share": float((y != 0).mean()),
            "class_counts": {CLASSES[i]: int((y == i).sum()) for i in range(len(CLASSES))},
            "test_clients": int(len(np.unique(groups[test_idx]))),
            "seed": seed,
            "split": "GroupShuffleSplit по клиентам, 75% / 25%",
        },
        "model": {
            "roc_auc": float(roc_auc_score(yb, score)),
            "pr_auc": float(average_precision_score(yb, score)),
            "recall_at_1pct_fpr": recall_at_fpr(yb, score, 0.01),
        },
        "transaction_only": {
            "features": TRANSACTION_ONLY,
            "roc_auc": float(roc_auc_score(yb, tx_score)),
            "pr_auc": float(average_precision_score(yb, tx_score)),
            "recall_at_1pct_fpr": recall_at_fpr(yb, tx_score, 0.01),
        },
        "rules": {
            "description": "новый получатель и сумма > 5 медиан; новое устройство и > 50% баланса; новый получатель и > 80% баланса",
            **rules_metrics,
            "model_recall_at_same_fpr": recall_at_fpr(yb, score, rules_fpr),
        },
        "thresholds": thresholds,
        "typology": {
            "labels": FRAUD_TYPES,
            "accuracy": float((pred_type == yte[fraud_mask]).mean()),
            "macro_f1": float(f1_score(yte[fraud_mask], pred_type, average="macro")),
            "confusion": cm.tolist(),
        },
        "curves": {
            "roc_model": _curve_points(fpr, tpr),
            "roc_transaction_only": _curve_points(tx_fpr, tx_tpr),
            "pr_model": _curve_points(rec[::-1], prec[::-1]),
            "pr_transaction_only": _curve_points(tx_rec[::-1], tx_prec[::-1]),
        },
        "ablation": ablation,
        "group_importance": [
            {"group": g, "label": GROUP_LABELS[g], "value": v} for g, v in sorted(importance.items(), key=lambda kv: -kv[1])
        ],
        "params": {k: v for k, v in model.get_params().items() if k in ("max_iter", "learning_rate", "max_leaf_nodes", "min_samples_leaf", "l2_regularization")},
        "n_iter": int(model.n_iter_),
    }
    return model, metrics
