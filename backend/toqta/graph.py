"""Признаки получателей по графу переводов и пропагация риска от подтверждённых случаев."""

from __future__ import annotations

import hashlib

import networkx as nx
import numpy as np

# Счёт считается транзитным, если дальше ушло не меньше этой доли входящих средств.
TRANSIT_THRESHOLD = 0.7
# Посредником считаем счёт хотя бы с таким числом разных отправителей.
MIN_SENDERS = 4
# Затухание подозрения на каждом шаге по цепочке транзитных переводов.
DECAY = 0.6
# Дальше двух шагов подозрение не распространяется: шаг 1 это счёт второго слоя,
# шаг 2 это другие дропы того же кольца.
MAX_HOPS = 2
# Через хабы (сотни связей) подозрение не передаётся, иначе оно доходит до всех.
HUB_DEGREE = 40


def compute_stats(world) -> dict[str, dict]:
    g: nx.DiGraph = world.graph
    stats = {}
    for node in g.nodes:
        acc = world.accounts[node]
        in_edges = g.in_edges(node, data=True)
        out_edges = g.out_edges(node, data=True)
        in_transfers = sum(d["amount"] for _, _, d in in_edges)
        in_sum = in_transfers + acc.in_external
        out_sum = sum(d["amount"] for _, _, d in out_edges) + acc.out_cash
        # Транзитность: какая доля поступивших переводов ушла дальше. Расход из собственных
        # накоплений или зарплаты транзитом не считается: жертва, отдавшая сбережения,
        # не посредник. У дропов остатка нет, всё пришедшее сразу уходит.
        available = in_sum + acc.balance
        passed = min(out_sum, in_transfers)
        stats[node] = {
            "unique_senders_7d": g.in_degree(node),
            "unique_receivers_7d": g.out_degree(node),
            "in_sum": in_sum,
            "out_sum": out_sum,
            "passthrough": float(min(1.0, passed / available)) if available > 0 else 0.0,
        }
    return stats


def transit_graph(world) -> nx.Graph:
    """Неориентированный граф только из транзитных потоков.

    Ребро u→v попадает в граф, если отправитель u посредник. Так переводы жертв дропам
    (жертва не транзитна) не связывают жертв между собой, а дропы одного кольца
    связываются через общие счета второго слоя.
    """
    t = nx.Graph()
    for u, v, d in world.graph.edges(data=True):
        if is_intermediary(world, u):
            t.add_edge(u, v, weight=d["amount"])
    # Общее устройство связывает счета напрямую, даже если деньги между ними ещё не ходили.
    t.add_edges_from(world.devices.edges)
    return t


def is_intermediary(world, node: str) -> bool:
    """Посредник: собирает деньги от нескольких отправителей и почти всё отправляет дальше."""
    st = world.stats[node]
    return st["passthrough"] >= TRANSIT_THRESHOLD and st["unique_senders_7d"] >= MIN_SENDERS


def recompute_network(world) -> None:
    """Сетевой риск: noisy-OR по подтверждённым счетам с затуханием по расстоянию.

    Каждый подтверждённый счёт передаёт соседу на расстоянии d «подозрение» DECAY**d.
    Подозрения от разных подтверждённых счетов объединяются как независимые события:
    risk = 1 − Π(1 − DECAY**d). Счёт, связанный с двумя подтверждёнными, рискованнее,
    чем связанный с одним.
    """
    world.stats = compute_stats(world)
    t = transit_graph(world)
    survive: dict[str, float] = {}
    for s in world.confirmed:
        if s not in t:
            continue
        for node, d in _reach(t, s).items():
            survive[node] = survive.get(node, 1.0) * (1.0 - DECAY**d)
    risk = {node: float(1.0 - p) for node, p in survive.items()}
    for s in world.confirmed:
        risk[s] = 1.0
    world.network_risk = risk


def _reach(t: nx.Graph, seed: str) -> dict[str, int]:
    """Расстояния от подтверждённого счёта в пределах MAX_HOPS без прохода через хабы."""
    dist = {seed: 0}
    frontier = [seed]
    for d in range(1, MAX_HOPS + 1):
        nxt = []
        for node in frontier:
            if node != seed and t.degree(node) > HUB_DEGREE:
                continue
            for m in t.neighbors(node):
                if m not in dist:
                    dist[m] = d
                    nxt.append(m)
        frontier = nxt
    del dist[seed]
    return dist


def mask_account(account_id: str) -> str:
    digest = hashlib.sha256(account_id.encode()).hexdigest()
    return f"KZ•• {int(digest[:8], 16) % 10000:04d}"


def ego_network(world, center: str, max_nodes: int = 36) -> dict:
    """Окружение счёта на два шага для визуализации, с детерминированной раскладкой."""
    g: nx.DiGraph = world.graph
    if center not in g:
        raise KeyError(center)
    und = nx.compose(g.to_undirected(), world.devices)
    first = list(und.neighbors(center))
    # Связи по устройству показываем всегда: они объясняют сетевой риск свежих счетов.
    first.sort(
        key=lambda n: (
            not world.devices.has_edge(center, n),
            -(g.get_edge_data(n, center, {}).get("amount", 0) + g.get_edge_data(center, n, {}).get("amount", 0)),
        )
    )
    nodes = [center] + first[: max_nodes // 2]
    for n in list(nodes[1:]):
        if len(nodes) >= max_nodes:
            break
        # Второй шаг раскрываем только для транзитных или подозрительных соседей.
        if world.stats[n]["passthrough"] < TRANSIT_THRESHOLD and n not in world.confirmed and world.network_risk.get(n, 0.0) < 0.3:
            continue
        for m in und.neighbors(n):
            if m not in nodes:
                nodes.append(m)
            if len(nodes) >= max_nodes:
                break
    sub = g.subgraph(nodes)
    layout_graph = nx.compose(sub.to_undirected(), world.devices.subgraph(nodes))
    pos = nx.spring_layout(layout_graph, seed=7, k=0.9 / np.sqrt(max(len(nodes), 1)), iterations=200)
    xs = np.array([p[0] for p in pos.values()])
    ys = np.array([p[1] for p in pos.values()])
    span = max(xs.max() - xs.min(), ys.max() - ys.min(), 1e-6)

    out_nodes = []
    for n in sub.nodes:
        acc = world.accounts[n]
        st = world.stats[n]
        out_nodes.append(
            {
                "id": n,
                "label": acc.name or mask_account(n),
                "masked": mask_account(n),
                "x": float((pos[n][0] - xs.min()) / span),
                "y": float((pos[n][1] - ys.min()) / span),
                "is_center": n == center,
                "confirmed": n in world.confirmed,
                "risk": float(world.network_risk.get(n, 0.0)),
                "age_days": acc.age_days,
                "unique_senders_7d": st["unique_senders_7d"],
                "passthrough": round(st["passthrough"], 2),
                "is_broker": acc.kind in ("broker_legit", "broker_fake"),
            }
        )
    out_edges = [
        {"source": u, "target": v, "kind": "transfer", "amount": round(d["amount"]), "count": d["count"]}
        for u, v, d in sub.edges(data=True)
    ]
    out_edges += [
        {"source": u, "target": v, "kind": "device", "amount": 0, "count": 0} for u, v in world.devices.subgraph(nodes).edges
    ]
    return {"center": center, "nodes": out_nodes, "edges": out_edges}
