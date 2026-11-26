import numpy as np
import pytest

from toqta import config
from toqta.demo import SCENARIOS
from toqta.explain import group_shapley
from toqta.features import FEATURE_KEYS, GROUP_INDICES, GROUPS, baseline_vector, to_row
from toqta.graph import recompute_network
from toqta.policy import CONTENT, LEVELS, apply_answers, guardrails, level_for
from toqta.synth import build_world, generate_transactions


def test_world_is_reproducible():
    a = build_world(seed=11, n_personal=1500, n_clients=300)
    b = build_world(seed=11, n_personal=1500, n_clients=300)
    assert a.graph.number_of_edges() == b.graph.number_of_edges()
    assert sorted(a.confirmed) == sorted(b.confirmed)
    assert a.network_risk == b.network_risk


def test_transactions_shape_and_share():
    w = build_world(seed=5, n_personal=1500, n_clients=300)
    X, y, groups = generate_transactions(w, n=4000, fraud_share=0.05, seed=3)
    assert X.shape == (4000, len(FEATURE_KEYS))
    assert 0.03 < (y != 0).mean() < 0.07
    assert not any(str(g).startswith("demo_") for g in groups)
    assert np.isfinite(X).all()


def test_network_risk_is_zero_for_honest_accounts_and_one_for_confirmed(svc):
    # Полноразмерный мир: в уменьшенном плотность связей искажена.
    w = svc.world
    for s in w.confirmed:
        assert w.network_risk[s] == 1.0
    honest = [a.id for a in w.accounts.values() if a.kind in ("personal", "seller", "broker_legit")]
    flagged = sum(1 for h in honest if w.network_risk.get(h, 0.0) > 0.3)
    assert flagged / len(honest) < 0.02


def test_confirming_fraud_raises_linked_risk():
    w = build_world(seed=7, n_personal=2000, n_clients=300)
    w.confirmed.discard("D_NURLAN")
    recompute_network(w)
    before = w.network_risk.get("D_TIMUR", 0.0)
    w.confirmed.add("D_NURLAN")
    recompute_network(w)
    assert w.network_risk["D_TIMUR"] > before + 0.5


def test_shapley_efficiency_and_null_player(svc):
    sc = next(s for s in SCENARIOS if s["id"] == "safe_account")
    f, base = svc._features(sc)
    x, b = np.array(to_row(f)), np.array(to_row(base))
    res = group_shapley(svc.model, x, b)
    total = sum(res["contributions"].values())
    assert total == pytest.approx(res["risk"] - res["base_risk"], abs=1e-9)
    # Группа, совпадающая с точкой отсчёта, не может получить вклад.
    x2 = x.copy()
    x2[GROUP_INDICES["device"]] = b[GROUP_INDICES["device"]]
    res2 = group_shapley(svc.model, x2, b)
    assert res2["contributions"]["device"] == pytest.approx(0.0, abs=1e-12)


def test_level_thresholds():
    t = config.THRESHOLDS
    assert level_for(0.0) == "allow"
    assert level_for(t["warn"]) == "warn"
    assert level_for(t["hold"]) == "hold"
    assert level_for(t["block"]) == "block"
    assert level_for(1.0) == "block"


@pytest.mark.parametrize("typology", list(CONTENT))
def test_answers_never_lower_level(typology):
    questions = CONTENT[typology]["questions"]
    for level in ("hold", "block"):
        for q in questions:
            for opt in q["options"]:
                new, _ = apply_answers(level, typology, {q["id"]: opt["id"]})
                assert LEVELS.index(new) >= LEVELS.index(level)
                if opt["escalate"]:
                    assert new == "block"


def test_guardrails_only_raise():
    f = baseline_vector()
    assert guardrails(f, recipient_confirmed=False) == []
    f.update(call_active=1, remote_access_app=1, recipient_new=1)
    rules = guardrails(f, recipient_confirmed=True)
    assert {r["min_level"] for r in rules} == {"hold", "block"}


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[s["id"] for s in SCENARIOS])
def test_demo_scenarios_reach_expected_level(fresh, scenario):
    d = fresh.assess(scenario)
    assert d["level"] == scenario["expected"], (scenario["id"], d["risk"])
    assert d["latency_ms"] < 1000


def test_typology_matches_story(fresh):
    expected = {"rent": "prepayment", "relative": "relative", "safe_account": "safe_account", "takeover": "account_takeover"}
    for sc in SCENARIOS:
        if sc["id"] in expected:
            assert fresh.assess(sc)["typology"]["key"] == expected[sc["id"]]


def test_network_effect_end_to_end(fresh):
    net = next(s for s in SCENARIOS if s["id"] == "network")
    safe = next(s for s in SCENARIOS if s["id"] == "safe_account")
    assert fresh.assess(net)["level"] == net["expected"]
    blocked = fresh.assess(safe)
    effect = fresh.feedback(blocked["id"], "fraud")["effect"]
    assert effect["affected_accounts"] >= 1
    assert fresh.assess(net)["level"] == net["expected_after_confirmation"]


def test_false_positive_feedback_makes_recipient_known(fresh):
    rent = next(s for s in SCENARIOS if s["id"] == "rent")
    d1 = fresh.assess(rent)
    fresh.feedback(d1["id"], "legit")
    d2 = fresh.assess(rent)
    assert d2["features"]["recipient_new"] == 0
    assert d2["risk"] <= d1["risk"]


def test_groups_cover_all_features():
    covered = sorted(i for g in GROUPS for i in GROUP_INDICES[g])
    assert covered == list(range(len(FEATURE_KEYS)))


def test_ablation_shows_role_of_each_lens(svc):
    rows = {r["key"]: r for r in svc.metrics["ablation"]}
    assert set(rows) == {"all", "context", "recipient_network"}
    # Без получателя и сети модель ловит заметно меньше.
    assert rows["recipient_network"]["recall_at_1pct_fpr"] < rows["all"]["recall_at_1pct_fpr"] - 0.1
    # Без контекста сессии модель хуже различает схемы.
    assert rows["context"]["typology_accuracy"] < rows["all"]["typology_accuracy"] - 0.05
