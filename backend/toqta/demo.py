"""Демо-клиенты, демо-получатели и сценарии. Все люди и счета вымышленные."""

from __future__ import annotations

import numpy as np

DEMO_CLIENTS = {
    "demo_aigerim": {
        "account_id": "D_AIGERIM",
        "name": "Айгерим Н.",
        "age": 34,
        "median_amount": 30_000,
        "balance": 2_150_000,
        "hour_start": 8,
        "hour_end": 23,
        "known": ["D_MOM", "D_DAUREN"],
        "note": "Менеджер, активно пользуется мобильным банком",
    },
    "demo_bolat": {
        "account_id": "D_BOLAT",
        "name": "Болат Т.",
        "age": 66,
        "median_amount": 45_000,
        "balance": 3_400_000,
        "hour_start": 7,
        "hour_end": 21,
        "known": ["D_ZHANNA", "D_DAUREN"],
        "note": "Пенсионер, переводит в основном дочери",
    },
}

DEMO_RECIPIENTS = {
    "D_MOM": {"name": "Сауле К.", "hint": "мама, в контактах"},
    "D_DAUREN": {"name": "Даурен М.", "hint": "друг, в контактах"},
    "D_ZHANNA": {"name": "Жанна Т.", "hint": "дочь, в контактах"},
    "D_ASEL": {"name": "Асель Ж.", "hint": "объявление об аренде квартиры"},
    "D_SANZHAR": {"name": "Санжар К.", "hint": "«сын» пишет с нового номера"},
    "D_NURLAN": {"name": "Нурлан Е.", "hint": "реквизиты продиктовали по телефону"},
    "D_RINAT": {"name": "Ринат Б.", "hint": "неизвестный получатель"},
    "D_TIMUR": {"name": "Тимур А.", "hint": "продавец телефона с сайта объявлений"},
}

CALM = {
    "call_active": False,
    "call_unknown_number": False,
    "call_duration_min": 0,
    "session_started_during_call": False,
    "remote_access_app": False,
    "new_device": False,
    "credentials_changed_24h": False,
    "paste_recipient": False,
    "confirm_hesitation_sec": 4,
    "session_duration_sec": 70,
    "name_mismatch": False,
}

SCENARIOS = [
    {
        "id": "mom",
        "title": "Перевод маме",
        "story": "Айгерим, как обычно, отправляет маме 40 000 ₸ днём из своего телефона.",
        "expected": "allow",
        "client_id": "demo_aigerim",
        "recipient_id": "D_MOM",
        "amount": 40_000,
        "hour": 13,
        "context": {**CALM},
    },
    {
        "id": "rent",
        "title": "Предоплата за аренду",
        "story": "Айгерим нашла квартиру в объявлении. «Хозяйка» просит 250 000 ₸ предоплаты до просмотра и присылает номер карты.",
        "expected": "warn",
        "client_id": "demo_aigerim",
        "recipient_id": "D_ASEL",
        "amount": 250_000,
        "hour": 19,
        "context": {**CALM, "paste_recipient": True, "confirm_hesitation_sec": 12, "session_duration_sec": 200},
    },
    {
        "id": "relative",
        "title": "«Сын» с нового номера",
        "story": "В 22:00 Болату пишет «сын» с незнакомого номера: телефон разбился, срочно нужны 150 000 ₸, перевести можно на карту друга. Имя владельца карты не совпадает с именем сына.",
        "expected": "hold",
        "client_id": "demo_bolat",
        "recipient_id": "D_SANZHAR",
        "amount": 150_000,
        "hour": 22,
        "context": {**CALM, "paste_recipient": True, "name_mismatch": True, "confirm_hesitation_sec": 4, "session_duration_sec": 40},
    },
    {
        "id": "safe_account",
        "title": "Звонок «службы безопасности»",
        "story": "Болату 24 минуты звонят «из банка», говорят, что на него оформляют кредит, и просят срочно перевести 3 100 000 ₸ на «безопасный счёт». По их просьбе он установил приложение удалённого доступа.",
        "expected": "block",
        "client_id": "demo_bolat",
        "recipient_id": "D_NURLAN",
        "amount": 3_100_000,
        "hour": 11,
        "context": {
            **CALM,
            "call_active": True,
            "call_unknown_number": True,
            "call_duration_min": 24,
            "session_started_during_call": True,
            "remote_access_app": True,
            "paste_recipient": True,
            "confirm_hesitation_sec": 41,
            "session_duration_sec": 380,
        },
    },
    {
        "id": "takeover",
        "title": "Ночной вход с нового телефона",
        "story": "В 03:12 в аккаунт Айгерим входят с нового устройства сразу после смены пароля и за 35 секунд переводят почти весь баланс.",
        "expected": "block",
        "client_id": "demo_aigerim",
        "recipient_id": "D_RINAT",
        "amount": 1_950_000,
        "hour": 3,
        "context": {
            **CALM,
            "new_device": True,
            "credentials_changed_24h": True,
            "paste_recipient": True,
            "confirm_hesitation_sec": 2,
            "session_duration_sec": 35,
        },
    },
    {
        "id": "network",
        "title": "Сетевой эффект",
        "story": "Айгерим покупает подержанный телефон за 60 000 ₸ у продавца с сайта объявлений. По переводам счёт продавца почти чистый, но в него заходили с того же телефона, что и в счёт из сценария «Звонок службы безопасности». Запустите сценарий до и после того, как аналитик подтвердит там мошенничество: до подтверждения перевод проходит, после останавливается.",
        "expected": "allow",
        "expected_after_confirmation": "block",
        "client_id": "demo_aigerim",
        "recipient_id": "D_TIMUR",
        "amount": 60_000,
        "hour": 16,
        "context": {**CALM, "paste_recipient": True, "confirm_hesitation_sec": 6, "session_duration_sec": 95},
    },
]


def add_demo_entities(world, rng: np.random.Generator) -> None:
    """Добавляет демо-счета в мир с детерминированными связями."""
    from .synth import Account, ClientProfile, _add_edge

    g = world.graph
    acc = world.accounts

    def put(aid: str, kind: str, age: int, **kw) -> None:
        acc[aid] = Account(id=aid, kind=kind, age_days=age, **kw)
        g.add_node(aid)

    personal = world.by_kind("personal")
    pick = lambda k: [str(x) for x in rng.choice(personal, size=k, replace=False)]  # noqa: E731

    put("D_AIGERIM", "personal", 2400, in_external=450_000, balance=2_150_000, name="Айгерим Н.")
    put("D_BOLAT", "personal", 5200, in_external=210_000, balance=3_400_000, name="Болат Т.")
    put("D_MOM", "personal", 3650, in_external=160_000, balance=600_000, name="Сауле К.")
    put("D_DAUREN", "personal", 2100, in_external=380_000, balance=900_000, name="Даурен М.")
    put("D_ZHANNA", "personal", 2900, in_external=420_000, balance=1_200_000, name="Жанна Т.")
    _add_edge(g, "D_AIGERIM", "D_MOM", 80_000)
    _add_edge(g, "D_AIGERIM", "D_DAUREN", 25_000)
    _add_edge(g, "D_BOLAT", "D_ZHANNA", 60_000)
    _add_edge(g, "D_BOLAT", "D_DAUREN", 15_000)
    for v in pick(2):
        _add_edge(g, v, "D_MOM", 30_000)
        _add_edge(g, "D_MOM", v, 20_000)
    for v in pick(3):
        _add_edge(g, v, "D_ZHANNA", 40_000)
        _add_edge(g, "D_ZHANNA", v, 35_000)

    # «Хозяйка квартиры»: молодой счёт, несколько отправителей, часть денег уходит дальше.
    put("D_ASEL", "student", 41, in_external=25_000, balance=30_000, name="Асель Ж.")
    asel_in = 0.0
    for v in pick(9):
        amt = float(rng.uniform(40_000, 90_000))
        _add_edge(g, v, "D_ASEL", amt)
        asel_in += amt
    for v in pick(2):
        _add_edge(g, "D_ASEL", v, (asel_in + 55_000) * 0.55 / 2)

    # «Сын» с нового номера: счёт студента, на который просят перевести «срочно».
    put("D_SANZHAR", "student", 70, in_external=40_000, balance=20_000, name="Санжар К.")
    s_in = 0.0
    for v in pick(3):
        amt = float(rng.uniform(20_000, 60_000))
        _add_edge(g, v, "D_SANZHAR", amt)
        s_in += amt
    _add_edge(g, "D_SANZHAR", pick(1)[0], s_in * 0.35)

    # Свежее кольцо дропов D: пока без подтверждённых случаев.
    put("D_CASH1", "mule2", 9, ring=-1)
    put("D_CASH2", "mule2", 14, ring=-1)
    put("D_NURLAN", "mule1", 6, ring=-1, name="Нурлан Е.")
    put("D_TIMUR", "mule_fresh", 40, ring=-1, name="Тимур А.")
    nurlan_in = 0.0
    for v in pick(23):
        amt = float(rng.uniform(150_000, 600_000))
        _add_edge(g, v, "D_NURLAN", amt)
        nurlan_in += amt
    _add_edge(g, "D_NURLAN", "D_CASH1", nurlan_in * 0.6)
    _add_edge(g, "D_NURLAN", "D_CASH2", nurlan_in * 0.34)
    # Тимур: свежий счёт, по переводам почти чистый, но заходил с того же телефона, что и Нурлан.
    for v in pick(2):
        _add_edge(g, v, "D_TIMUR", float(rng.uniform(40_000, 90_000)))
    world.devices.add_edge("D_TIMUR", "D_NURLAN")
    for i in range(3):
        mid = f"D_M{i + 1}"
        put(mid, "mule1", int(rng.integers(3, 40)), ring=-1)
        m_in = 0.0
        for v in pick(int(rng.integers(5, 15))):
            amt = float(rng.uniform(100_000, 400_000))
            _add_edge(g, v, mid, amt)
            m_in += amt
        _add_edge(g, mid, "D_CASH1" if i % 2 == 0 else "D_CASH2", m_in * 0.9)
    for cid in ("D_CASH1", "D_CASH2"):
        inflow = sum(d["amount"] for _, _, d in g.in_edges(cid, data=True))
        acc[cid].out_cash = inflow * 0.95

    # Ринат: дроп, примкнувший к уже известному кольцу с подтверждёнными случаями.
    put("D_RINAT", "mule1", 12, name="Ринат Б.")
    rinat_in = 0.0
    for v in pick(14):
        amt = float(rng.uniform(120_000, 500_000))
        _add_edge(g, v, "D_RINAT", amt)
        rinat_in += amt
    known_ring_cash = None
    for a in acc.values():
        if a.kind == "mule2" and a.ring is not None and a.ring >= 0:
            feeders = [u for u, _ in g.in_edges(a.id)]
            if sum(1 for f in feeders if f in world.confirmed) >= 2:
                known_ring_cash = a.id
                break
    if known_ring_cash is None:
        known_ring_cash = next(a.id for a in acc.values() if a.kind == "mule2" and a.ring is not None and a.ring >= 0)
    _add_edge(g, "D_RINAT", known_ring_cash, rinat_in * 0.92)

    for cid, spec in DEMO_CLIENTS.items():
        world.clients[cid] = ClientProfile(
            id=cid,
            account_id=spec["account_id"],
            median_amount=spec["median_amount"],
            balance=spec["balance"],
            hour_start=spec["hour_start"],
            hour_end=spec["hour_end"],
            known=set(spec["known"]),
            base_new_recipients_7d=0,
            name=spec["name"],
            age=spec["age"],
            note=spec["note"],
        )
