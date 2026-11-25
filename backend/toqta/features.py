"""Описание признаков модели и их группировка для объяснений."""

from __future__ import annotations

from dataclasses import dataclass

CLASSES = ["legit", "safe_account", "account_takeover", "prepayment", "investment", "relative"]
FRAUD_TYPES = CLASSES[1:]

CLASS_LABELS = {
    "legit": "Обычная операция",
    "safe_account": "«Безопасный счёт»: звонок от имени банка или полиции",
    "account_takeover": "Захват аккаунта",
    "prepayment": "Предоплата незнакомцу",
    "investment": "Инвестиционная схема",
    "relative": "«Родственник в беде»",
}

CLASS_SHORT = {
    "legit": "Обычная операция",
    "safe_account": "Безопасный счёт",
    "account_takeover": "Захват аккаунта",
    "prepayment": "Предоплата",
    "investment": "Инвестиции",
    "relative": "Родственник в беде",
}


@dataclass(frozen=True)
class Feature:
    key: str
    group: str
    label: str
    binary: bool = False


FEATURES: list[Feature] = [
    Feature("call_active", "call", "Активный звонок во время перевода", True),
    Feature("call_unknown_number", "call", "Звонок с номера не из контактов", True),
    Feature("call_duration_min", "call", "Длительность звонка, мин"),
    Feature("session_started_during_call", "call", "Приложение открыто во время звонка", True),
    Feature("remote_access_app", "device", "Запущено приложение удалённого доступа", True),
    Feature("new_device", "device", "Вход с нового устройства", True),
    Feature("credentials_changed_24h", "device", "Смена пароля или номера за 24 часа", True),
    Feature("paste_recipient", "behavior", "Реквизиты вставлены из буфера обмена", True),
    Feature("confirm_hesitation_sec", "behavior", "Пауза на экране подтверждения, сек"),
    Feature("session_duration_sec", "behavior", "Длительность сессии, сек"),
    Feature("hour_unusual", "behavior", "Нетипичное для клиента время", True),
    Feature("recipient_new", "recipient", "Первый перевод этому получателю", True),
    Feature("recipient_account_age_days", "recipient", "Возраст счёта получателя, дней"),
    Feature("name_mismatch", "recipient", "Имя владельца счёта не совпадает с ожидаемым", True),
    Feature("recipient_is_broker", "recipient", "Получатель: брокер или криптоплатформа", True),
    Feature("recipient_unique_senders_7d", "network", "Уникальных отправителей у получателя за 7 дней"),
    Feature("recipient_passthrough", "network", "Доля входящих средств, ушедших дальше"),
    Feature("recipient_network_risk", "network", "Сетевой риск получателя"),
    Feature("amount_to_median", "amount", "Сумма относительно обычной для клиента, раз"),
    Feature("amount_to_balance", "amount", "Доля баланса"),
    Feature("new_recipients_7d", "amount", "Новых получателей за 7 дней"),
]

FEATURE_KEYS = [f.key for f in FEATURES]
FEATURE_INDEX = {k: i for i, k in enumerate(FEATURE_KEYS)}

GROUPS = ["call", "device", "behavior", "recipient", "network", "amount"]
GROUP_LABELS = {
    "call": "Звонок",
    "device": "Устройство и доступ",
    "behavior": "Поведение в сессии",
    "recipient": "Получатель",
    "network": "Сеть получателя",
    "amount": "Сумма и личная норма",
}
GROUP_INDICES = {g: [i for i, f in enumerate(FEATURES) if f.group == g] for g in GROUPS}

# Признаки, которые видит «классический» транзакционный антифрод: без контекста звонка и без графа.
TRANSACTION_ONLY = [
    "amount_to_median",
    "amount_to_balance",
    "hour_unusual",
    "recipient_new",
    "new_device",
    "new_recipients_7d",
]


def baseline_vector(client_typical: dict | None = None) -> dict:
    """«Обычная операция клиента»: точка отсчёта для объяснений.

    Знакомый получатель, обычная сумма, без звонка, своё устройство.
    """
    base = {
        "call_active": 0,
        "call_unknown_number": 0,
        "call_duration_min": 0.0,
        "session_started_during_call": 0,
        "remote_access_app": 0,
        "new_device": 0,
        "credentials_changed_24h": 0,
        "paste_recipient": 0,
        "confirm_hesitation_sec": 4.0,
        "session_duration_sec": 70.0,
        "hour_unusual": 0,
        "recipient_new": 0,
        "recipient_account_age_days": 1800.0,
        "name_mismatch": 0,
        "recipient_is_broker": 0,
        "recipient_unique_senders_7d": 2.0,
        "recipient_passthrough": 0.15,
        "recipient_network_risk": 0.0,
        "amount_to_median": 1.0,
        "amount_to_balance": 0.03,
        "new_recipients_7d": 0.0,
    }
    if client_typical:
        base.update(client_typical)
    return base


def to_row(values: dict) -> list[float]:
    return [float(values[k]) for k in FEATURE_KEYS]
