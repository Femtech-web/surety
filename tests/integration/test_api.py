import os

import pytest

from surety.api import server


def test_investigation_over_http(client):
    assert client.get("/api/corpora").json()[0]["name"] == "acts"
    r = client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions", "budget_usd": 1.0})
    assert r.status_code == 202
    inv_id = r.json()["id"]
    with client.stream("GET", f"/api/investigations/{inv_id}/events") as s:
        kinds = [line.strip().split(": ", 1)[1] for line in s.iter_lines() if line.startswith("event: ")]
    assert kinds[0] == "created" and kinds[-1] == "end" and "concluded" in kinds
    report = client.get(f"/api/investigations/{inv_id}").json()
    assert report["phase"] == "certified" and report["counts"]["supported"] == 12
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
    assert client.post("/api/investigations", json={"corpus": key, "task": "contradictions"}).status_code == 202
    assert client.post("/api/corpora", json={"name": "x", "files": files}).json()["corpus"] == key
    assert client.post("/api/corpora", json={"name": "bad", "files": [{"path": "../escape.txt", "text": "x"}]}).status_code in (400, 422)
    assert client.post("/api/corpora", json={"name": "bad", "files": [{"path": "a.exe", "text": "x"}]}).status_code == 422


def test_journal_summary_matches_the_fold(client):
    inv_id = client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions", "budget_usd": 1.0}).json()["id"]
    with client.stream("GET", f"/api/investigations/{inv_id}/events") as s:
        for _ in s.iter_lines():
            pass
    report = client.get(f"/api/investigations/{inv_id}").json()
    summary = server.journal_summary(os.path.join(server.VAR, "investigations", inv_id, "events.jsonl"))
    assert summary["phase"] == report["phase"] and summary["corpus"] == "acts"
    assert summary["spent"] == pytest.approx(report["usage"]["cost_usd"], abs=1e-6)


def test_passages_are_served_in_context(client):
    inv_id = client.post("/api/investigations", json={"corpus": "acts", "task": "contradictions"}).json()["id"]
    with client.stream("GET", f"/api/investigations/{inv_id}/events") as s:
        for _ in s.iter_lines():
            pass
    passages = client.get(f"/api/investigations/{inv_id}/excerpts").json()
    assert passages and all(len(p["lines"]) >= 1 and p["token"] >= 0 for p in passages.values())
