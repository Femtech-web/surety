import json
import os

import pytest

from surety.corpus.corpus import Corpus
from surety.domain.models import Phase
from surety.engine.investigation import Investigation, Spec
from surety.engine.report import build_report
from surety.engine.verify import verify_receipt
from surety.models.fakes import ScriptedModel
from surety.models.ports import ModelError
from surety.verify.support import WholeRecordJudge
from tests.conftest import CERTIFIES, LENS, WHOLE, responder

ALL = ["P1", "P2", "P3", "P4", "P5", "P6"]


def start(var, corpus, plan, budget=1.0, **spec):
    model = ScriptedModel(responder(plan))
    inv = Investigation.create(var, Spec(kind="contradictions", budget_usd=budget, **spec), corpus, model, WholeRecordJudge(model))
    return inv, model


def test_certifies_when_two_methods_each_contribute_and_receipt_verifies(var, corpus):
    inv, _ = start(var, corpus, CERTIFIES)
    assert inv.run() == Phase.certified
    r = build_report(inv)
    assert r["counts"]["supported"] == 12
    assert [d["rule"] for d in r["decisions"]][-1] == "P1-certify"
    assert "not a guarantee of coverage" in r["decision"]["explanation"]
    assert all(c.ok for c in verify_receipt(os.path.join(inv.root, "events.jsonl"), corpus))


def test_methods_that_only_confirm_each_other_never_certify(var, corpus):
    """Policy v2.2 regression: the live Nightshift run certified when its lens found only items whole reads had found."""
    inv, _ = start(var, corpus, {"whole": [ALL, ALL[:5]], "lens": [ALL[:5]] * 4, "expand": [ALL[:5]]}, budget=0.6)
    assert inv.run() == Phase.refused
    r = build_report(inv)
    assert any("rest on a single run" in reason for reason in r["assessment"]["reasons"])
    chapman = next(e for e in r["assessment"]["estimates"] if e["method"].startswith("chapman"))
    assert chapman["detail"]["dependent"] is True


def test_shared_blind_spot_never_certifies_from_one_method(var, corpus):
    inv, _ = start(var, corpus, {"whole": [ALL[:4]] * 6, "lens": [[]], "expand": [[]]}, budget=0.6)
    assert inv.run() == Phase.refused
    r = build_report(inv)
    assert r["counts"]["supported"] == 4
    assert any("method" in reason for reason in r["assessment"]["reasons"])


def test_complementary_method_closes_a_blind_spot_then_certifies(var, corpus):
    inv, _ = start(var, corpus, {"whole": [WHOLE[:10], WHOLE[:10]], "lens": [LENS, LENS, LENS]})
    assert inv.run() == Phase.certified
    r = build_report(inv)
    assert r["counts"]["supported"] == 12
    assert any(d["rule"].startswith("P3-complement") for d in r["decisions"])


def test_unsupported_and_unverified_findings_never_count(var, corpus):
    inv, _ = start(var, corpus, {"whole": [ALL[:3] + ["DECOY", "P4!"], ALL[:3] + ["DECOY"]], "lens": [ALL[:3]]}, budget=0.3)
    inv.run()
    r = build_report(inv)
    assert r["counts"]["unsupported"] == 1
    assert r["counts"]["evidence_failed"] >= 1
    assert r["assessment"]["supported_items"] == 3


def test_rate_limits_then_recovery(var, corpus):
    plan = {"whole": [ModelError("HTTP 429"), WHOLE, WHOLE], "lens": [LENS, LENS]}
    inv, _ = start(var, corpus, plan)
    assert inv.run() == Phase.certified
    assert len(inv.journal.of("run_failed")) == 1


def test_repeated_failures_stop_then_resume_without_paying_twice(var, corpus):
    plan = {"whole": [WHOLE, ModelError("HTTP 503"), ModelError("HTTP 503"), WHOLE], "lens": [LENS, LENS]}
    inv, model = start(var, corpus, plan)
    assert inv.run() == Phase.failed
    calls_before = model.calls
    again = Investigation(inv.root, corpus, model, WholeRecordJudge(model))
    assert again.resume() == Phase.certified
    assert model.calls > calls_before
    cached = [c for e in again.journal.of("run_completed") for c in e.payload["calls"] if c["from_response_cache"]]
    assert cached == []


def test_interrupted_run_resumes_from_the_response_cache(var, corpus):
    inv, model = start(var, corpus, CERTIFIES)
    inv.run()
    with open(os.path.join(inv.root, "events.jsonl")) as f:
        lines = f.read().splitlines()
    cut = next(i for i, l in enumerate(lines) if json.loads(l)["type"] == "run_completed")
    with open(os.path.join(inv.root, "events.jsonl"), "w") as f:
        f.write("\n".join(lines[:cut]) + "\n")
    calls = model.calls
    again = Investigation(inv.root, corpus, model, WholeRecordJudge(model))
    assert again.run() == Phase.certified
    first = again.journal.of("run_completed")[0].payload["calls"][0]
    assert first["from_response_cache"] is True


def test_budget_exhaustion_refuses_with_reasons(var, corpus):
    inv, _ = start(var, corpus, {"whole": [ALL[:2], ALL[2:4]]}, budget=0.05)
    assert inv.run() == Phase.refused
    decision = build_report(inv)["decision"]
    assert decision["rule"] == "P6-refuse"
    assert "the cheapest next step" in decision["explanation"] and "of budget left" in decision["explanation"]


def test_escalates_instead_of_refusing_when_an_agent_is_available(var, corpus):
    inv, _ = start(var, corpus, {"whole": [ALL[:4]] * 6, "lens": [[]], "expand": [[]]}, budget=0.6, escalation_available=True)
    assert inv.run() == Phase.escalated


def test_cancellation(var, corpus):
    inv, _ = start(var, corpus, {"whole": [ALL, ALL]})
    inv.cancel()
    assert inv.run() == Phase.cancelled


def test_changed_corpus_makes_evidence_stale(var, corpus, corpus_dir):
    inv, model = start(var, corpus, {"whole": [ALL, ALL], "lens": [ALL]})
    inv.run()
    with open(os.path.join(corpus_dir, "act-01.txt"), "a") as f:
        f.write("An amendment added later.\n")
    changed = Corpus.load(corpus_dir, "acts")
    with pytest.raises(ValueError, match="stale"):
        Investigation(inv.root, changed, model, WholeRecordJudge(model))
    assert not next(c for c in verify_receipt(os.path.join(inv.root, "events.jsonl"), changed) if c.name == "corpus fingerprint").ok


def test_tampered_receipt_is_detected(var, corpus):
    inv, _ = start(var, corpus, CERTIFIES)
    inv.run()
    path = os.path.join(inv.root, "events.jsonl")
    with open(path) as f:
        lines = f.read().splitlines()
    ev = json.loads(lines[-1])
    ev["payload"]["phase"] = "refused"
    lines[-1] = json.dumps(ev)
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
    chain = verify_receipt(path, corpus)[0]
    assert not chain.ok and "hash" in chain.detail


def test_malformed_answers_are_rejected_not_counted(var, corpus):
    model = ScriptedModel(lambda user, i: "not json at all" if "CANDIDATES:" not in user else '{"verdicts": []}')
    inv = Investigation.create(var, Spec(kind="contradictions", budget_usd=0.2), corpus, model, WholeRecordJudge(model))
    assert inv.run() == Phase.refused
    assert all(e.payload["rejected"] for e in inv.journal.of("run_completed"))


def test_separate_investigations_never_share_responses(var, corpus):
    model = ScriptedModel(responder({"whole": [ALL, ALL, ALL, ALL], "lens": [ALL, ALL]}))
    shared = os.path.join(var, "responses")
    first = Investigation.create(var, Spec(kind="contradictions"), corpus, model, WholeRecordJudge(model), cache_root=shared)
    first.run()
    calls = model.calls
    second = Investigation.create(var, Spec(kind="contradictions"), corpus, model, WholeRecordJudge(model), cache_root=shared)
    second.run()
    assert model.calls > calls
    assert not any(c["from_response_cache"] for e in second.journal.of("run_completed") for c in e.payload["calls"])
