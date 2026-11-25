import pytest
from fastapi.testclient import TestClient

from toqta import api
from toqta.api import app
from toqta.demo import SCENARIOS
from toqta.policy import CONTENT


@pytest.fixture()
def client(fresh):
    api.state["svc"] = fresh  # один экземпляр сервиса на все тесты
    with TestClient(app) as c:
        c.post("/api/reset")
        yield c
        c.post("/api/reset")


def _scenario(sid: str) -> dict:
    sc = next(s for s in SCENARIOS if s["id"] == sid)
    return {k: sc[k] for k in ("client_id", "recipient_id", "amount", "hour", "context")} | {"scenario_id": sid}


def test_health_and_meta(client):
    assert client.get("/api/health").json()["status"] == "ok"
    meta = client.get("/api/meta").json()
    assert len(meta["scenarios"]) >= 3
    assert {c["id"] for c in meta["clients"]} == {"demo_aigerim", "demo_bolat"}
    assert len(meta["groups"]) == 6


def test_assess_returns_explained_decision(client):
    r = client.post("/api/assess", json=_scenario("safe_account"))
    assert r.status_code == 200
    d = r.json()
    assert d["level"] == "block"
    assert d["intervention"]["title"]
    assert len(d["contributions"]) == 6
    assert sum(c["value"] for c in d["contributions"]) == pytest.approx(d["risk"] - d["base_risk"], abs=1e-6)
    assert any(s["group"] == "call" for s in d["signals"])


def test_validation_errors(client):
    bad = _scenario("mom") | {"amount": -5}
    assert client.post("/api/assess", json=bad).status_code == 422
    bad = _scenario("mom") | {"hour": 25}
    assert client.post("/api/assess", json=bad).status_code == 422
    unknown = _scenario("mom") | {"client_id": "nobody"}
    assert client.post("/api/assess", json=unknown).status_code == 404
    unknown = _scenario("mom") | {"recipient_id": "nowhere"}
    assert client.post("/api/assess", json=unknown).status_code == 404


def test_hold_answers_escalate(client):
    d = client.post("/api/assess", json=_scenario("relative")).json()
    assert d["level"] == "hold"
    q = CONTENT[d["typology"]["key"]]["questions"]
    calm = {x["id"]: next(o["id"] for o in x["options"] if not o["escalate"]) for x in q}
    same = client.post(f"/api/decisions/{d['id']}/answers", json={"answers": calm}).json()
    assert same["level"] == "hold"


def test_hold_escalating_answer_blocks(client):
    d = client.post("/api/assess", json=_scenario("relative")).json()
    q = CONTENT[d["typology"]["key"]]["questions"][0]
    esc = next(o["id"] for o in q["options"] if o["escalate"])
    after = client.post(f"/api/decisions/{d['id']}/answers", json={"answers": {q["id"]: esc}}).json()
    assert after["level"] == "block"
    assert after["escalated_by"]


def test_escalation_hints_not_sent_to_client(client):
    d = client.post("/api/assess", json=_scenario("relative")).json()
    for q in d["intervention"]["questions"]:
        for o in q["options"]:
            assert "escalate" not in o


def test_answers_rejected_outside_hold(client):
    d = client.post("/api/assess", json=_scenario("mom")).json()
    assert client.post(f"/api/decisions/{d['id']}/answers", json={"answers": {}}).status_code == 400
    assert client.post("/api/decisions/D9999/answers", json={"answers": {}}).status_code == 404


def test_feedback_and_graph(client):
    d = client.post("/api/assess", json=_scenario("safe_account")).json()
    r = client.post(f"/api/decisions/{d['id']}/feedback", json={"label": "fraud"}).json()
    assert r["decision"]["recipient"]["confirmed"] is True
    g = client.get("/api/graph/D_NURLAN").json()
    assert any(n["is_center"] for n in g["nodes"])
    assert any(e["kind"] == "device" for e in g["edges"])
    assert client.get("/api/graph/missing").status_code == 404
    assert client.post(f"/api/decisions/{d['id']}/feedback", json={"label": "maybe"}).status_code == 422


def test_model_metrics_and_journal(client):
    m = client.get("/api/model").json()
    assert 0.5 < m["model"]["roc_auc"] <= 1.0
    assert set(m["thresholds"]) == {"warn", "hold", "block"}
    client.post("/api/assess", json=_scenario("mom"))
    journal = client.get("/api/decisions").json()
    assert len(journal) == 1 and journal[0]["level"] == "allow"


def test_dry_run_is_not_logged(client):
    payload = _scenario("safe_account") | {"recipient_id": "D_SANZHAR"}
    real = client.post("/api/assess", json=payload).json()
    calm = payload | {"dry_run": True, "context": payload["context"] | {"call_active": False, "remote_access_app": False}}
    what_if = client.post("/api/assess", json=calm).json()
    assert what_if["id"] == "WHATIF"
    assert what_if["risk"] < real["risk"]
    assert len(client.get("/api/decisions").json()) == 1
