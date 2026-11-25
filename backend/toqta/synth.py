"""Синтетический мир: счета, граф переводов за 7 дней, клиенты и попытки переводов.

Все распределения ниже это экспертные предположения команды о том, как выглядят
легитимные операции и схемы мошенничества. Реальных данных здесь нет.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import networkx as nx
import numpy as np

from . import config
from .features import CLASSES, FEATURE_KEYS, FRAUD_TYPES


@dataclass
class Account:
    id: str
    kind: str  # personal | student | seller | broker_legit | broker_fake | mule1 | mule_fresh | mule2
    age_days: int
    in_external: float = 0.0  # недельный приток извне графа (зарплата и т.п.)
    balance: float = 0.0  # остаток на начало недели: накопления, а не транзит
    out_cash: float = 0.0  # недельный вывод из графа (обналичивание)
    name: str | None = None
    ring: int | None = None


@dataclass
class ClientProfile:
    id: str
    account_id: str
    median_amount: float
    balance: float
    hour_start: int
    hour_end: int
    known: set[str]
    base_new_recipients_7d: int
    name: str | None = None
    age: int | None = None
    note: str | None = None


@dataclass
class World:
    accounts: dict[str, Account]
    graph: nx.DiGraph
    clients: dict[str, ClientProfile]
    confirmed: set[str] = field(default_factory=set)
    stats: dict[str, dict] = field(default_factory=dict)
    network_risk: dict[str, float] = field(default_factory=dict)
    # Связи «вход с одного устройства»: вербовщик часто управляет несколькими счетами с одного телефона.
    devices: nx.Graph = field(default_factory=nx.Graph)

    def by_kind(self, kind: str, include_demo: bool = True) -> list[str]:
        return [a.id for a in self.accounts.values() if a.kind == kind and (include_demo or not a.id.startswith("D_"))]


def _add_edge(g: nx.DiGraph, u: str, v: str, amount: float) -> None:
    if u == v:
        return
    if g.has_edge(u, v):
        g[u][v]["amount"] += amount
        g[u][v]["count"] += 1
    else:
        g.add_edge(u, v, amount=amount, count=1)


def build_world(seed: int = config.SEED, n_personal: int = config.N_PERSONAL, n_clients: int = config.N_CLIENTS) -> World:
    rng = np.random.default_rng(seed)
    accounts: dict[str, Account] = {}
    g = nx.DiGraph()

    def new_account(kind: str, age: int, **kw) -> Account:
        acc = Account(id=f"A{len(accounts):06d}", kind=kind, age_days=int(max(1, age)), **kw)
        accounts[acc.id] = acc
        g.add_node(acc.id)
        return acc

    # Обычные клиенты: зарплатный приток, переводы в своём круге.
    personal = []
    for _ in range(n_personal):
        acc = new_account(
            "personal",
            rng.uniform(120, 4500),
            in_external=float(rng.lognormal(np.log(140_000), 0.5)),
            balance=float(rng.lognormal(np.log(400_000), 1.0)),
        )
        personal.append(acc.id)
    # Молодые честные счета (студенты): трудные отрицательные примеры для детектора дропов.
    students = []
    for _ in range(int(n_personal * 0.06)):
        acc = new_account(
            "student",
            rng.uniform(3, 120),
            in_external=float(rng.lognormal(np.log(30_000), 0.6)),
            balance=float(rng.lognormal(np.log(40_000), 0.8)),
        )
        students.append(acc.id)
    sellers = [new_account("seller", rng.uniform(200, 3500), balance=float(rng.lognormal(np.log(900_000), 0.8))).id for _ in range(800)]
    brokers_legit = [new_account("broker_legit", rng.uniform(1500, 5000), balance=5e7).id for _ in range(6)]
    brokers_fake = [new_account("broker_fake", rng.uniform(8, 150)).id for _ in range(14)]

    # Кольца дропов: первый слой принимает деньги жертв, второй обналичивает.
    mule1, mule2, mule_fresh = [], [], []
    device_pairs: list[tuple[str, str]] = []
    ring_id = 0
    while len(mule1) < 260:
        members = []
        size = int(rng.integers(4, 9))
        cash_accounts = [new_account("mule2", rng.uniform(1, 150), ring=ring_id).id for _ in range(int(rng.integers(1, 3)))]
        mule2.extend(cash_accounts)
        for _ in range(size):
            # Половина дропов: проданные или переданные старые счета реальных людей.
            age = rng.uniform(1, 90) if rng.random() < 0.5 else rng.uniform(200, 3000)
            old = age > 200
            m = new_account(
                "mule1",
                age,
                ring=ring_id,
                in_external=float(rng.lognormal(np.log(60_000), 0.8)) if old else 0.0,
                balance=float(rng.lognormal(np.log(30_000), 1.0)) if old else 0.0,
            )
            mule1.append(m.id)
            members.append(m.id)
            m._cash = cash_accounts  # type: ignore[attr-defined]
        # Свежие счета кольца: деньги ещё не шли, но вход был с телефона вербовщика.
        for _ in range(int(rng.integers(0, 3))):
            fresh = new_account("mule_fresh", rng.uniform(1, 30), ring=ring_id)
            mule_fresh.append(fresh.id)
            device_pairs.append((fresh.id, members[int(rng.integers(0, len(members)))]))
        if rng.random() < 0.6:
            shared = rng.choice(len(members), size=min(len(members), int(rng.integers(2, 5))), replace=False)
            for a, b in zip(shared[:-1], shared[1:]):
                device_pairs.append((members[int(a)], members[int(b)]))
        ring_id += 1

    everyone_personal = personal + students
    personal_arr = np.array(personal)
    everyone_arr = np.array(everyone_personal)
    sellers_arr = np.array(sellers)
    sellers_and_some = np.array(sellers + personal[:2000])
    mule2_arr = np.array(mule2)

    def sample(arr: np.ndarray, k: int) -> np.ndarray:
        return arr[rng.choice(len(arr), size=min(k, len(arr)), replace=False)]

    # Круг общения обычных клиентов.
    for pid in personal:
        k = int(rng.integers(1, 5))
        for v in sample(everyone_arr, k):
            _add_edge(g, pid, str(v), float(rng.lognormal(np.log(18_000), 0.7)))
    for sid in students:
        acc = accounts[sid]
        incoming = float(acc.in_external)
        for v in sample(personal_arr, int(rng.integers(1, 9))):
            amt = float(rng.lognormal(np.log(12_000), 0.8))
            _add_edge(g, str(v), sid, amt)
            incoming += amt
        share = rng.uniform(0.2, 0.85)
        for v in sample(everyone_arr, int(rng.integers(1, 4))):
            _add_edge(g, sid, str(v), incoming * share / 3)

    # Продавцы и арендодатели: много отправителей, но деньги в основном остаются.
    for sid in sellers:
        total = 0.0
        for v in sample(personal_arr, int(rng.integers(5, 60))):
            amt = float(rng.lognormal(np.log(25_000), 0.9))
            _add_edge(g, str(v), sid, amt)
            total += amt
        for v in sample(sellers_and_some, int(rng.integers(1, 3))):
            _add_edge(g, sid, str(v), total * rng.uniform(0.05, 0.45) / 2)

    # Легальные брокеры: огромный поток, умеренная транзитность.
    for bid in brokers_legit:
        total = 0.0
        for v in sample(personal_arr, int(rng.integers(80, 220))):
            amt = float(rng.lognormal(np.log(60_000), 1.0))
            _add_edge(g, str(v), bid, amt)
            total += amt
        accounts[bid].out_cash = total * rng.uniform(0.3, 0.6)

    # Фиктивные брокеры: жертвы инвест-схем, деньги быстро уходят дропам второго слоя.
    for bid in brokers_fake:
        total = 0.0
        for v in sample(personal_arr, int(rng.integers(5, 40))):
            amt = float(rng.lognormal(np.log(150_000), 0.8))
            _add_edge(g, str(v), bid, amt)
            total += amt
        targets = sample(mule2_arr, 2)
        for t in targets:
            _add_edge(g, bid, str(t), total * rng.uniform(0.8, 1.0) / 2)

    # Дропы первого слоя: веер входящих от жертв, почти всё уходит во второй слой.
    for mid in mule1:
        acc = accounts[mid]
        total = 0.0
        for v in sample(personal_arr, int(rng.integers(1, 40))):
            amt = float(rng.lognormal(np.log(220_000), 0.9))
            _add_edge(g, str(v), mid, amt)
            total += amt
        cash = acc._cash  # type: ignore[attr-defined]
        for t in cash:
            _add_edge(g, mid, t, total * rng.uniform(0.5, 1.0) / len(cash))
        del acc._cash  # type: ignore[attr-defined]

    for cid in mule2:
        inflow = sum(d["amount"] for _, _, d in g.in_edges(cid, data=True))
        accounts[cid].out_cash = inflow * rng.uniform(0.85, 1.0)

    # Первые поступления на свежие счета дропов, дальше деньги ещё не ушли.
    for fid in mule_fresh:
        for v in sample(personal_arr, int(rng.integers(0, 3))):
            _add_edge(g, str(v), fid, float(rng.lognormal(np.log(150_000), 0.8)))

    # Честные общие устройства: члены семьи заходят с одного планшета.
    for _ in range(int(len(personal) * 0.03)):
        a, b = sample(personal_arr, 2)
        device_pairs.append((str(a), str(b)))

    # Клиенты, от имени которых делаются переводы.
    clients: dict[str, ClientProfile] = {}
    for i, aid in enumerate(sample(personal_arr, n_clients)):
        aid = str(aid)
        median = float(rng.lognormal(np.log(25_000), 0.7))
        known = {v for v in g.successors(aid)}
        known |= {str(v) for v in sample(sellers_arr, int(rng.integers(0, 3)))}
        clients[f"C{i:05d}"] = ClientProfile(
            id=f"C{i:05d}",
            account_id=aid,
            median_amount=median,
            balance=float(median * rng.lognormal(np.log(18), 0.8)),
            hour_start=int(rng.integers(6, 10)),
            hour_end=int(rng.integers(20, 24)),
            known=known,
            base_new_recipients_7d=int(rng.poisson(0.3)),
        )

    world = World(accounts=accounts, graph=g, clients=clients)
    world.devices.add_edges_from(device_pairs)

    # Подтверждённые ранее случаи (жалобы прошлых периодов): часть дропов и фиктивных брокеров.
    for mid in mule1:
        if rng.random() < 0.35:
            world.confirmed.add(mid)
    for bid in brokers_fake:
        if rng.random() < 0.3:
            world.confirmed.add(bid)
    for cid in mule2:
        if rng.random() < 0.2:
            world.confirmed.add(cid)

    from .demo import add_demo_entities  # локальный импорт: демо-сущности зависят от World

    add_demo_entities(world, rng)

    from .graph import recompute_network

    recompute_network(world)
    return world


# ---------------------------------------------------------------------------
# Датасет попыток переводов
# ---------------------------------------------------------------------------


def _bern(rng: np.random.Generator, p: float) -> int:
    return int(rng.random() < p)


def _call_block(rng, p_call: float, p_unknown: float, dur_median: float, p_during: float) -> dict:
    active = _bern(rng, p_call)
    if not active:
        return {"call_active": 0, "call_unknown_number": 0, "call_duration_min": 0.0, "session_started_during_call": 0}
    return {
        "call_active": 1,
        "call_unknown_number": _bern(rng, p_unknown),
        "call_duration_min": float(np.clip(rng.lognormal(np.log(dur_median), 0.6), 0.5, 120)),
        "session_started_during_call": _bern(rng, p_during),
    }


def recipient_features(world: World, account_id: str) -> dict:
    st = world.stats[account_id]
    acc = world.accounts[account_id]
    return {
        "recipient_account_age_days": float(acc.age_days),
        "recipient_is_broker": int(acc.kind in ("broker_legit", "broker_fake")),
        "recipient_unique_senders_7d": float(st["unique_senders_7d"]),
        "recipient_passthrough": float(st["passthrough"]),
        "recipient_network_risk": float(world.network_risk.get(account_id, 0.0)),
    }


def _pick(rng, pools: list[tuple[list[str], float]]) -> str:
    weights = np.array([w for _, w in pools], dtype=float)
    idx = rng.choice(len(pools), p=weights / weights.sum())
    pool = pools[idx][0]
    return str(pool[int(rng.integers(0, len(pool)))])


def generate_transactions(world: World, n: int = config.N_TRANSACTIONS, fraud_share: float = config.FRAUD_SHARE, seed: int = config.SEED + 1):
    """Возвращает (X, y, client_ids) для обучения. y: индекс класса из CLASSES."""
    rng = np.random.default_rng(seed)
    client_ids = [c for c in world.clients if not c.startswith("demo_")]
    # Демо-счета в обучение не попадают: модель не должна «видеть» их заранее.
    personal_young = world.by_kind("student", include_demo=False)
    personal_old = world.by_kind("personal", include_demo=False)
    sellers = world.by_kind("seller", include_demo=False)
    brokers_legit = world.by_kind("broker_legit", include_demo=False)
    brokers_fake = world.by_kind("broker_fake", include_demo=False)
    mule1 = world.by_kind("mule1", include_demo=False)
    mule_fresh = world.by_kind("mule_fresh", include_demo=False)
    mule2 = world.by_kind("mule2", include_demo=False)

    fraud_mix = {"safe_account": 0.35, "account_takeover": 0.15, "prepayment": 0.25, "investment": 0.12, "relative": 0.13}

    rows, labels, groups = [], [], []
    for _ in range(n):
        cid = client_ids[int(rng.integers(0, len(client_ids)))]
        client = world.clients[cid]
        is_fraud = rng.random() < fraud_share
        label = "legit"
        if is_fraud:
            label = str(rng.choice(list(fraud_mix), p=list(fraud_mix.values())))

        f: dict = {}
        new_recipients = client.base_new_recipients_7d
        name_mismatch_p = 0.01

        if label == "legit":
            kind = rng.choice(
                ["known", "new_personal", "new_seller", "big_purchase", "broker", "private_deal"],
                p=[0.73, 0.11, 0.07, 0.03, 0.02, 0.04],
            )
            known = sorted(client.known)
            if kind == "known" and known:
                rec = known[int(rng.integers(0, len(known)))]
                ratio = rng.lognormal(0, 0.6)
                f["paste_recipient"] = _bern(rng, 0.08)
            elif kind == "new_personal":
                rec = _pick(rng, [(personal_old, 0.75), (personal_young, 0.25)])
                ratio = rng.lognormal(np.log(1.3), 0.7)
                f["paste_recipient"] = _bern(rng, 0.45)
                name_mismatch_p = 0.04
            elif kind == "private_deal":
                # Честная частная сделка: аренда у частника, покупка с рук. Похожа на предоплату мошеннику.
                rec = _pick(rng, [(personal_young, 0.5), (personal_old, 0.5)])
                ratio = rng.lognormal(np.log(6), 0.6)
                f["paste_recipient"] = _bern(rng, 0.7)
                name_mismatch_p = 0.06
            elif kind == "broker":
                rec = _pick(rng, [(brokers_legit, 1.0)])
                ratio = rng.lognormal(np.log(3), 0.8)
                f["paste_recipient"] = _bern(rng, 0.5)
            else:
                rec = _pick(rng, [(sellers, 1.0)])
                ratio = rng.lognormal(np.log(15 if kind == "big_purchase" else 2.5), 0.8)
                f["paste_recipient"] = _bern(rng, 0.6)
            amount = min(client.median_amount * ratio, client.balance * 0.95)
            # Честные клиенты тоже говорят по телефону (курьер, продавец, банк-партнёр),
            # меняют телефоны, иногда пользуются удалённым доступом на работе.
            f.update(_call_block(rng, 0.10, 0.3, 4, 0.5))
            f["remote_access_app"] = _bern(rng, 0.01)
            f["new_device"] = _bern(rng, 0.04)
            f["credentials_changed_24h"] = _bern(rng, 0.3 if f["new_device"] else 0.01)
            hes_med = 12 if kind == "big_purchase" else 8 if kind == "private_deal" else 4
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(hes_med), 0.7))
            f["session_duration_sec"] = float(rng.lognormal(np.log(70), 0.7))
            f["hour_unusual"] = _bern(rng, 0.06)
            if kind == "big_purchase" or (kind != "known" and rng.random() < 0.1):
                # Крупная покупка или срочная помощь знакомому: деньги уходят почти целиком.
                amount = client.balance * rng.uniform(0.4, 0.95)

        elif label == "safe_account":
            rec = _pick(rng, [(mule1, 0.75), (mule_fresh, 0.1), (personal_young, 0.10), (mule2, 0.05)])
            amount = client.balance * rng.beta(5, 2)
            f.update(_call_block(rng, 0.82, 0.88, 22, 0.85))
            f["remote_access_app"] = _bern(rng, 0.3)
            f["new_device"] = _bern(rng, 0.05)
            f["credentials_changed_24h"] = _bern(rng, 0.08)
            f["paste_recipient"] = _bern(rng, 0.65)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(18), 0.6))
            f["session_duration_sec"] = float(rng.lognormal(np.log(260), 0.5))
            f["hour_unusual"] = _bern(rng, 0.15)
            name_mismatch_p = 0.3
            new_recipients += int(rng.poisson(0.8))

        elif label == "account_takeover":
            rec = _pick(rng, [(mule1, 0.7), (mule_fresh, 0.1), (mule2, 0.1), (personal_young, 0.1)])
            amount = client.balance * rng.beta(6, 1.5)
            f.update(_call_block(rng, 0.08, 0.15, 4, 0.5))
            f["remote_access_app"] = _bern(rng, 0.05)
            f["new_device"] = _bern(rng, 0.88)
            f["credentials_changed_24h"] = _bern(rng, 0.65)
            f["paste_recipient"] = _bern(rng, 0.75)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(2), 0.5))
            f["session_duration_sec"] = float(rng.lognormal(np.log(40), 0.5))
            f["hour_unusual"] = _bern(rng, 0.55)
            name_mismatch_p = 0.2
            new_recipients += int(rng.poisson(0.5))

        elif label == "prepayment":
            rec = _pick(rng, [(mule1, 0.45), (mule_fresh, 0.15), (personal_young, 0.30), (sellers, 0.10)])
            amount = min(client.median_amount * rng.lognormal(np.log(5), 0.7), client.balance * 0.6)
            f.update(_call_block(rng, 0.12, 0.9, 3, 0.4))
            f["remote_access_app"] = _bern(rng, 0.01)
            f["new_device"] = _bern(rng, 0.03)
            f["credentials_changed_24h"] = _bern(rng, 0.01)
            f["paste_recipient"] = _bern(rng, 0.7)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(7), 0.6))
            f["session_duration_sec"] = float(rng.lognormal(np.log(120), 0.6))
            f["hour_unusual"] = _bern(rng, 0.08)
            name_mismatch_p = 0.35
            new_recipients += int(rng.poisson(0.6))

        elif label == "investment":
            rec = _pick(rng, [(brokers_fake, 0.8), (mule1, 0.2)])
            amount = min(client.median_amount * rng.lognormal(np.log(6), 0.8), client.balance * 0.9)
            f.update(_call_block(rng, 0.3, 0.8, 12, 0.6))
            f["remote_access_app"] = _bern(rng, 0.2)
            f["new_device"] = _bern(rng, 0.04)
            f["credentials_changed_24h"] = _bern(rng, 0.02)
            f["paste_recipient"] = _bern(rng, 0.5)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(8), 0.6))
            f["session_duration_sec"] = float(rng.lognormal(np.log(150), 0.6))
            f["hour_unusual"] = _bern(rng, 0.12)
            name_mismatch_p = 0.15
            new_recipients += int(rng.poisson(1.2))

        else:  # relative
            rec = _pick(rng, [(mule1, 0.5), (mule_fresh, 0.15), (personal_young, 0.35)])
            amount = min(client.median_amount * rng.lognormal(np.log(4), 0.6), client.balance * 0.7)
            f.update(_call_block(rng, 0.12, 0.6, 3, 0.4))
            f["remote_access_app"] = _bern(rng, 0.01)
            f["new_device"] = _bern(rng, 0.03)
            f["credentials_changed_24h"] = _bern(rng, 0.01)
            f["paste_recipient"] = _bern(rng, 0.8)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(5), 0.6))
            f["session_duration_sec"] = float(rng.lognormal(np.log(60), 0.5))
            f["hour_unusual"] = _bern(rng, 0.3)
            name_mismatch_p = 0.8
            new_recipients += int(rng.poisson(0.4))

        # «Тихие» схемы: мошенник велел положить трубку и общается в мессенджере,
        # деньги идут на свежий счёт без истории. Сигналов заметно меньше.
        if label != "legit" and rng.random() < 0.3:
            f.update(_call_block(rng, 0.1, 0.5, 6, 0.4))
            f["remote_access_app"] = _bern(rng, 0.03)
            f["paste_recipient"] = _bern(rng, 0.5)
            f["confirm_hesitation_sec"] = float(rng.lognormal(np.log(6), 0.7))
            f["session_duration_sec"] = float(rng.lognormal(np.log(90), 0.7))
            if label == "account_takeover":
                f["new_device"] = _bern(rng, 0.5)
                f["credentials_changed_24h"] = _bern(rng, 0.3)
            if rng.random() < 0.6 and label != "investment":
                rec = _pick(rng, [(personal_young, 0.7), (personal_old, 0.3)])
            if label in ("safe_account", "account_takeover"):
                amount = client.balance * rng.beta(2, 4)
            name_mismatch_p = min(name_mismatch_p, 0.2)

        is_new = int(rec not in client.known)
        if label == "investment" and rng.random() < 0.55:
            is_new = 0  # повторные «депозиты» тому же «брокеру»
        f["recipient_new"] = is_new
        f["name_mismatch"] = _bern(rng, name_mismatch_p)
        f.update(recipient_features(world, rec))
        f["amount_to_median"] = float(amount / client.median_amount)
        f["amount_to_balance"] = float(min(1.0, amount / client.balance))
        f["new_recipients_7d"] = float(new_recipients + is_new)

        rows.append([float(f[k]) for k in FEATURE_KEYS])
        labels.append(CLASSES.index(label))
        groups.append(cid)

    return np.array(rows, dtype=float), np.array(labels, dtype=int), np.array(groups)


__all__ = ["Account", "ClientProfile", "World", "build_world", "generate_transactions", "recipient_features", "FRAUD_TYPES"]
