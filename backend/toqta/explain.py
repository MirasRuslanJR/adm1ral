"""Точные значения Шепли по группам признаков.

Игра: v(S) = P(мошенничество), если признаки групп из S взяты из операции,
а остальные из «обычной операции клиента». Групп шесть, поэтому все
2^6 = 64 коалиции перебираются полностью, без аппроксимации.
Свойство эффективности: сумма вкладов = v(все группы) − v(пусто).
"""

from __future__ import annotations

from itertools import combinations
from math import factorial

import numpy as np

from .features import FEATURE_INDEX, GROUP_INDICES, GROUPS


def _coalition_matrix(x: np.ndarray, base: np.ndarray) -> tuple[np.ndarray, list[int]]:
    n = len(GROUPS)
    masks = list(range(1 << n))
    m = np.tile(base, (len(masks), 1))
    for row, mask in enumerate(masks):
        for gi, g in enumerate(GROUPS):
            if mask >> gi & 1:
                idx = GROUP_INDICES[g]
                m[row, idx] = x[idx]
    return m, masks


def fraud_probability(model, rows: np.ndarray) -> np.ndarray:
    proba = model.predict_proba(rows)
    return 1.0 - proba[:, 0]


def group_shapley(model, x: np.ndarray, base: np.ndarray) -> dict:
    n = len(GROUPS)
    m, masks = _coalition_matrix(x, base)
    proba = model.predict_proba(m)
    v = 1.0 - proba[:, 0]
    value = {mask: float(v[i]) for i, mask in enumerate(masks)}
    phi = np.zeros(n)
    for i in range(n):
        others = [j for j in range(n) if j != i]
        for size in range(n):
            w = factorial(size) * factorial(n - size - 1) / factorial(n)
            for subset in combinations(others, size):
                s = 0
                for j in subset:
                    s |= 1 << j
                phi[i] += w * (value[s | 1 << i] - value[s])
    full = (1 << n) - 1
    return {
        "base_risk": value[0],
        "risk": value[full],
        "contributions": {g: float(phi[i]) for i, g in enumerate(GROUPS)},
        # Последняя коалиция содержит все группы, то есть саму операцию: отдельный вызов модели не нужен.
        "proba": proba[full],
    }


def batch_group_importance(model, X: np.ndarray, base: np.ndarray) -> dict[str, float]:
    """Средний модуль вклада групп на выборке: глобальная важность для страницы модели."""
    totals = {g: 0.0 for g in GROUPS}
    for x in X:
        res = group_shapley(model, x, base)
        for g, val in res["contributions"].items():
            totals[g] += abs(val)
    return {g: totals[g] / max(len(X), 1) for g in GROUPS}


def describe_signals(f: dict, base: dict) -> list[dict]:
    """Человекочитаемые сигналы, отличающиеся от обычной операции клиента."""
    out: list[dict] = []

    def add(group: str, text: str, strong: bool = False) -> None:
        out.append({"group": group, "text": text, "strong": strong})

    if f["call_active"]:
        who = "с номера не из контактов" if f["call_unknown_number"] else "с номера из контактов"
        add("call", f"Идёт звонок {who}, {f['call_duration_min']:.0f} мин", bool(f["call_unknown_number"]))
        if f["session_started_during_call"]:
            add("call", "Приложение открыто уже во время звонка", True)
    if f["remote_access_app"]:
        add("device", "На телефоне запущено приложение удалённого доступа", True)
    if f["new_device"]:
        add("device", "Вход с устройства, которое раньше не использовалось", True)
    if f["credentials_changed_24h"]:
        add("device", "Пароль или номер телефона менялись за последние 24 часа", True)
    if f["paste_recipient"]:
        add("behavior", "Реквизиты вставлены из буфера обмена, а не выбраны из контактов")
    if f["confirm_hesitation_sec"] >= 20:
        add("behavior", f"Долгая пауза перед подтверждением: {f['confirm_hesitation_sec']:.0f} сек", True)
    elif f["confirm_hesitation_sec"] <= 2.5:
        add("behavior", f"Подтверждение без паузы: {f['confirm_hesitation_sec']:.0f} сек")
    if f["session_duration_sec"] <= 45:
        add("behavior", f"Сессия от входа до перевода: {f['session_duration_sec']:.0f} сек")
    if f["hour_unusual"]:
        add("behavior", "Время операции нетипично для клиента")
    if f["recipient_new"]:
        add("recipient", "Клиент никогда раньше не переводил этому получателю")
    if f["recipient_account_age_days"] < 60:
        add("recipient", f"Счёт получателя открыт {f['recipient_account_age_days']:.0f} дн. назад", f["recipient_account_age_days"] < 21)
    if f["name_mismatch"]:
        add("recipient", "Имя владельца счёта не совпадает с ожидаемым", True)
    if f["recipient_is_broker"]:
        add("recipient", "Получатель: брокер или криптоплатформа")
    if f["recipient_unique_senders_7d"] >= 8:
        add("network", f"Получателю за 7 дней переводили {f['recipient_unique_senders_7d']:.0f} разных людей", f["recipient_unique_senders_7d"] >= 15)
    if f["recipient_passthrough"] >= 0.6:
        add("network", f"{f['recipient_passthrough'] * 100:.0f}% поступлений получатель сразу переводит дальше", f["recipient_passthrough"] >= 0.85)
    if f["recipient_network_risk"] >= 0.3:
        add("network", "Счёт связан с подтверждёнными мошенническими счетами", f["recipient_network_risk"] >= 0.6)
    if f["amount_to_median"] >= 3:
        add("amount", f"Сумма в {f['amount_to_median']:.0f} раз больше обычной для клиента", f["amount_to_median"] >= 20)
    if f["amount_to_balance"] >= 0.5:
        add("amount", f"Перевод забирает {f['amount_to_balance'] * 100:.0f}% баланса", f["amount_to_balance"] >= 0.8)
    if f["new_recipients_7d"] >= 3:
        add("amount", f"Новых получателей за неделю: {f['new_recipients_7d']:.0f}")
    return out


__all__ = ["group_shapley", "batch_group_importance", "describe_signals", "fraud_probability", "FEATURE_INDEX"]
