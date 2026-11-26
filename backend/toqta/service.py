"""Состояние демо-стенда: модель, синтетический мир, журнал решений, обратная связь."""

from __future__ import annotations

import json
import pickle
import threading
import time
from datetime import datetime

import numpy as np
from threadpoolctl import threadpool_limits

from . import config
from .demo import DEMO_CLIENTS, DEMO_RECIPIENTS, SCENARIOS
from .explain import describe_signals, group_shapley
from .features import CLASS_LABELS, CLASS_SHORT, CLASSES, FEATURE_KEYS, FEATURES, GROUP_LABELS, GROUPS, baseline_vector, to_row
from .graph import ego_network, mask_account, recompute_network
from .policy import LEVEL_LABELS, analyst_note, apply_answers, guardrails, intervention, level_for, raise_to
from .synth import recipient_features


class NotFound(Exception):
    pass


class ToqtaService:
    def __init__(self, model, world_bytes: bytes, metrics: dict):
        self.model = model
        self.metrics = metrics
        self._world_bytes = world_bytes
        self._lock = threading.Lock()
        self.reset()

    @classmethod
    def load(cls) -> "ToqtaService":
        d = config.ARTIFACTS_DIR
        if not (d / "model.pkl").exists() or not (d / "world.pkl").exists() or not (d / "metrics.json").exists():
            from .train import train_all

            train_all(verbose=True)
        with open(d / "model.pkl", "rb") as fh:
            model = pickle.load(fh)
        world_bytes = (d / "world.pkl").read_bytes()
        metrics = json.loads((d / "metrics.json").read_text(encoding="utf-8"))
        return cls(model, world_bytes, metrics)

    # ------------------------------------------------------------------ state

    def reset(self) -> None:
        with getattr(self, "_lock", threading.Lock()):
            self.world = pickle.loads(self._world_bytes)
            self.journal: list[dict] = []
            self.trusted: dict[str, set[str]] = {}
            self.counter = 0

    # ------------------------------------------------------------------- meta

    def client_card(self, client_id: str) -> dict:
        if client_id not in DEMO_CLIENTS:
            raise NotFound(f"Клиент {client_id} не найден")
        c = self.world.clients[client_id]
        return {
            "id": c.id,
            "name": c.name,
            "age": c.age,
            "note": c.note,
            "balance": c.balance,
            "median_amount": c.median_amount,
            "hours": [c.hour_start, c.hour_end],
            "known": sorted(c.known | self.trusted.get(client_id, set())),
        }

    def recipient_card(self, account_id: str) -> dict:
        if account_id not in self.world.accounts:
            raise NotFound(f"Счёт {account_id} не найден")
        acc = self.world.accounts[account_id]
        st = self.world.stats[account_id]
        meta = DEMO_RECIPIENTS.get(account_id, {})
        return {
            "id": account_id,
            "name": acc.name or mask_account(account_id),
            "masked": mask_account(account_id),
            "hint": meta.get("hint"),
            "age_days": acc.age_days,
            "unique_senders_7d": st["unique_senders_7d"],
            "passthrough": round(st["passthrough"], 3),
            "network_risk": round(self.world.network_risk.get(account_id, 0.0), 3),
            "confirmed": account_id in self.world.confirmed,
        }

    def meta(self) -> dict:
        return {
            "clients": [self.client_card(cid) for cid in DEMO_CLIENTS],
            "recipients": [self.recipient_card(rid) for rid in DEMO_RECIPIENTS],
            "scenarios": SCENARIOS,
            "thresholds": config.THRESHOLDS,
            "levels": LEVEL_LABELS,
            "groups": [{"key": g, "label": GROUP_LABELS[g]} for g in GROUPS],
            "classes": [{"key": c, "label": CLASS_LABELS[c], "short": CLASS_SHORT[c]} for c in CLASSES],
            "features": [{"key": f.key, "label": f.label, "group": f.group} for f in FEATURES],
            "cooling_off_min": config.COOLING_OFF_MIN,
        }

    # ----------------------------------------------------------------- assess

    def _features(self, req: dict) -> tuple[dict, dict]:
        client = self.world.clients[req["client_id"]]
        rid = req["recipient_id"]
        ctx = req["context"]
        known = client.known | self.trusted.get(client.id, set())
        recipient_new = int(rid not in known)
        hour = int(req["hour"])
        f = {
            "call_active": int(ctx["call_active"]),
            "call_unknown_number": int(ctx["call_active"] and ctx["call_unknown_number"]),
            "call_duration_min": float(ctx["call_duration_min"]) if ctx["call_active"] else 0.0,
            "session_started_during_call": int(ctx["call_active"] and ctx["session_started_during_call"]),
            "remote_access_app": int(ctx["remote_access_app"]),
            "new_device": int(ctx["new_device"]),
            "credentials_changed_24h": int(ctx["credentials_changed_24h"]),
            "paste_recipient": int(ctx["paste_recipient"]),
            "confirm_hesitation_sec": float(ctx["confirm_hesitation_sec"]),
            "session_duration_sec": float(ctx["session_duration_sec"]),
            "hour_unusual": int(hour < client.hour_start or hour > client.hour_end),
            "recipient_new": recipient_new,
            "name_mismatch": int(ctx["name_mismatch"]),
            **recipient_features(self.world, rid),
            "amount_to_median": float(req["amount"] / client.median_amount),
            "amount_to_balance": float(min(1.0, req["amount"] / client.balance)),
            "new_recipients_7d": float(client.base_new_recipients_7d + recipient_new),
        }
        base = baseline_vector({"amount_to_balance": float(client.median_amount / client.balance)})
        return f, base

    def assess(self, req: dict, log: bool = True) -> dict:
        """Оценка перевода. log=False: контрфактическая проверка «что, если», без записи в журнал."""
        if req["client_id"] not in DEMO_CLIENTS:
            raise NotFound(f"Клиент {req['client_id']} не найден")
        if req["recipient_id"] not in self.world.accounts:
            raise NotFound(f"Получатель {req['recipient_id']} не найден")
        t0 = time.perf_counter()
        with self._lock:
            f, base = self._features(req)
            x = np.array(to_row(f))
            # Для пачек из десятков строк OpenMP-потоки бустинга только мешают: один поток быстрее.
            with threadpool_limits(limits=1):
                shap = group_shapley(self.model, x, np.array(to_row(base)))
            proba = shap["proba"]
            risk = float(1.0 - proba[0])
            fraud_idx = int(np.argmax(proba[1:])) + 1
            typology = CLASSES[fraud_idx]
            model_level = level_for(risk)
            rules = guardrails(f, req["recipient_id"] in self.world.confirmed)
            level = model_level
            for r in rules:
                level = raise_to(level, r["min_level"])
            fraud_mass = float(proba[1:].sum())
            if log:
                self.counter += 1
            decision = {
                "id": f"D{self.counter:04d}" if log else "WHATIF",
                "created_at": datetime.now().isoformat(timespec="seconds"),
                "scenario_id": req.get("scenario_id"),
                "client": self.client_card(req["client_id"]),
                "recipient": self.recipient_card(req["recipient_id"]),
                "amount": float(req["amount"]),
                "hour": int(req["hour"]),
                "risk": risk,
                "base_risk": shap["base_risk"],
                "model_level": model_level,
                "level": level,
                "level_label": LEVEL_LABELS[level],
                "typology": {
                    "key": typology,
                    "label": CLASS_LABELS[typology],
                    "short": CLASS_SHORT[typology],
                    "share": float(proba[fraud_idx] / fraud_mass) if fraud_mass > 0 else 0.0,
                },
                "class_probs": [{"key": c, "label": CLASS_SHORT[c], "p": float(p)} for c, p in zip(CLASSES, proba)],
                "contributions": [
                    {"group": g, "label": GROUP_LABELS[g], "value": shap["contributions"][g]} for g in GROUPS
                ],
                "signals": describe_signals(f, base),
                "guardrails": rules,
                "intervention": intervention(level, typology),
                "analyst_note": analyst_note(typology) if level != "allow" else None,
                "features": {k: f[k] for k in FEATURE_KEYS},
                "answers": None,
                "escalated_by": [],
                "feedback": None,
            }
            decision["latency_ms"] = round((time.perf_counter() - t0) * 1000, 1)
            if log:
                self.journal.append(decision)
            return decision

    def _get(self, decision_id: str) -> dict:
        for d in self.journal:
            if d["id"] == decision_id:
                return d
        raise NotFound(f"Решение {decision_id} не найдено")

    def answer(self, decision_id: str, answers: dict[str, str]) -> dict:
        with self._lock:
            d = self._get(decision_id)
            if d["level"] != "hold":
                raise ValueError("Вопросы задаются только на ступени «Пауза»")
            new_level, triggered = apply_answers(d["level"], d["typology"]["key"], answers)
            d["answers"] = answers
            d["escalated_by"] = triggered
            if new_level != d["level"]:
                d["level"] = new_level
                d["level_label"] = LEVEL_LABELS[new_level]
                d["intervention"] = intervention(new_level, d["typology"]["key"])
            return d

    def feedback(self, decision_id: str, label: str) -> dict:
        with self._lock:
            d = self._get(decision_id)
            rid = d["recipient"]["id"]
            effect: dict = {"label": label}
            if label == "fraud":
                before = dict(self.world.network_risk)
                self.world.confirmed.add(rid)
                recompute_network(self.world)
                changed = []
                for node, r in self.world.network_risk.items():
                    delta = r - before.get(node, 0.0)
                    if node != rid and delta >= 0.05:
                        acc = self.world.accounts[node]
                        changed.append({"id": node, "label": acc.name or mask_account(node), "before": before.get(node, 0.0), "after": r})
                changed.sort(key=lambda c: -(c["after"] - c["before"]))
                effect["affected_accounts"] = len(changed)
                effect["top_affected"] = changed[:8]
                effect["text"] = f"Счёт получателя помечен. Сетевой риск пересчитан: выросла оценка у {len(changed)} связанных счетов."
            elif label == "legit":
                self.trusted.setdefault(d["client"]["id"], set()).add(rid)
                effect["text"] = "Ложное срабатывание. Получатель добавлен в доверенные для клиента, метка сохранена в журнале решений. В MVP модель на метках автоматически не переобучается."
            else:
                raise ValueError("label должен быть fraud или legit")
            d["feedback"] = effect
            d["recipient"] = self.recipient_card(rid)
            return {"decision": d, "effect": effect}

    def graph(self, account_id: str) -> dict:
        if account_id not in self.world.accounts:
            raise NotFound(f"Счёт {account_id} не найден")
        with self._lock:
            return ego_network(self.world, account_id)
