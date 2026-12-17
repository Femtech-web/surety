import json

import pytest
from fastapi.testclient import TestClient

from surety import app as composition
from surety.api import server
from surety.corpus.corpus import Corpus
from surety.engine.investigation import Investigation
from surety.models.fakes import ScriptedModel
from surety.verify.support import WholeRecordJudge
from tests.conftest import responder

ALL = ["P1", "P2", "P3", "P4", "P5", "P6"]


@pytest.fixture
def client(tmp_path, corpus_dir, monkeypatch):
    registry = tmp_path / "corpora.json"
    registry.write_text(json.dumps({"acts": {"path": corpus_dir, "description": "synthetic acts", "task": "contradictions"}}))
    monkeypatch.setattr(server, "CORPORA_FILE", str(registry))
    monkeypatch.setattr(server, "VAR", str(tmp_path / "var"))
    model = ScriptedModel(responder({"whole": [ALL, ALL], "lens": [ALL]}))

    def start(corpus_dir_, spec, var, api_key=None, name=None):
        return Investigation.create(f"{var}/investigations", spec, Corpus.load(corpus_dir_, name), model, WholeRecordJudge(model))

    monkeypatch.setattr(composition, "start", start)
    monkeypatch.setattr(composition, "models", lambda api_key=None: (model, WholeRecordJudge(model)))
    return TestClient(server.create_app(server.Manager()))


def test_investigation_over_http(client):
    assert client.get("/api/corpora").json()[0]["name"] == "acts"
    r = client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions", "budget_usd": 1.0})
    assert r.status_code == 202
    inv_id = r.json()["id"]
    with client.stream("GET", f"/api/investigations/{inv_id}/events") as s:
        kinds = [line.strip().split(": ", 1)[1] for line in s.iter_lines() if line.startswith("event: ")]
    assert kinds[0] == "created" and kinds[-1] == "end" and "concluded" in kinds
    report = client.get(f"/api/investigations/{inv_id}").json()
    assert report["phase"] == "certified" and report["counts"]["supported"] == 6
    receipt = client.get(f"/api/investigations/{inv_id}/receipt").content
    verdict = client.post("/api/verify?corpus=acts", content=receipt).json()
    assert verdict["ok"], verdict


def test_events_resume_from_a_cursor(client):
    inv_id = client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions"}).json()["id"]
    with client.stream("GET", f"/api/investigations/{inv_id}/events") as s:
        all_ids = [int(line.strip()[4:]) for line in s.iter_lines() if line.startswith("id: ")]
    with client.stream("GET", f"/api/investigations/{inv_id}/events?after={all_ids[3]}") as s:
        later = [int(line.strip()[4:]) for line in s.iter_lines() if line.startswith("id: ")]
    assert later == all_ids[4:]


def test_guardrails(client):
    assert client.post("/api/investigations", json={"corpus": "nope", "task": "contradictions"}).status_code == 404
    assert client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions", "budget_usd": 99}).status_code == 400
    assert client.post("/api/investigations", json={"corpus": "acts", "task": "poetry"}).status_code == 422
    assert client.post("/api/investigations", json={"corpus": "acts", "task": "change_impact"}).status_code == 400


def test_bring_your_own_record(client):
    files = [{"path": f"memo-{i}.txt", "text": "\n".join(f"line {k} of memo {i}" for k in range(50))} for i in range(3)]
    r = client.post("/api/corpora", json={"name": "my memos", "files": files})
    assert r.status_code == 201, r.text
    key = r.json()["corpus"]
    assert any(c["name"] == key and c["uploaded"] for c in client.get("/api/corpora").json())
    assert client.post("/api/corpora", json={"name": "x", "files": files}).json()["corpus"] == key
    assert client.post("/api/corpora", json={"name": "bad", "files": [{"path": "../escape.txt", "text": "x"}]}).status_code in (400, 422)
    assert client.post("/api/corpora", json={"name": "bad", "files": [{"path": "a.exe", "text": "x"}]}).status_code == 422
