import json
import os

from surety.domain.models import Finding, Location, Phase, Quote, Support, Usage
from surety.engine.investigation import Investigation, Spec
from surety.corpus.corpus import Corpus
from surety.engine.recording import corpus_map, export
from surety.engine.verify import verify_receipt
from surety.models.fakes import ScriptedModel
from surety.tasks.tasks import contradictions
from surety.verify.support import SnapJudge, WholeRecordJudge
from tests.conftest import responder

ALL = ["P1", "P2", "P3", "P4", "P5", "P6"]


class FakeSnap:
    name = "fake-snap"

    def __init__(self, probs):
        self.probs = probs

    def decide(self, state, questions):
        return {k: {"type": "noul", "noul": self.probs[k]} for k in questions}, Usage(input_tokens=len(state) // 4, calls=1)


def finding(fid: str) -> Finding:
    loc = Location(doc="a.txt", line_start=1, line_end=1)
    return Finding(id=fid, task="contradictions", claim="c", anchors=(loc, loc), evidence=(Quote(location=loc, text="some quoted text"),), run_id="R01")


def test_snap_judge_maps_probabilities_to_verdicts_with_an_uncertain_band():
    judge = SnapJudge(FakeSnap({"a": 0.92, "b": 0.5, "c": 0.08}))
    verdicts, usage = judge.judge(None, contradictions(), [finding("a"), finding("b"), finding("c")])
    assert [verdicts[k].verdict for k in "abc"] == [Support.supported, Support.uncertain, Support.unsupported]
    assert usage.calls == 1


def test_recording_export_is_self_contained_and_verifiable(var, corpus, tmp_path):
    model = ScriptedModel(responder({"whole": [ALL, ALL], "lens": [ALL]}))
    inv = Investigation.create(var, Spec(kind="contradictions"), corpus, model, WholeRecordJudge(model))
    assert inv.run() == Phase.certified
    out = tmp_path / "rec"
    export(inv, str(out), "t", "s")
    report = json.loads((out / "report.json").read_text())
    excerpts = json.loads((out / "excerpts.json").read_text())
    cmap = json.loads((out / "corpus-map.json").read_text())
    assert report["recorded"] is True and report["phase"] == "certified"
    cited = {f"{q['location']['doc']}:{q['location']['line_start']}" for v in report["findings"]["supported"] for q in v["evidence"]}
    assert cited <= set(excerpts)
    assert len(cmap["documents"]) == len(corpus.documents)
    assert all(c.ok for c in verify_receipt(os.path.join(out, "events.jsonl"), corpus))


def test_corpus_map_page_range_when_the_first_marker_is_not_on_line_one(tmp_path):
    (tmp_path / "rule.txt").write_text("Preamble\n[[Page 101]]\ntext\n[[Page 102]]\nmore\n")
    (tmp_path / "notes.txt").write_text("no page markers\n")
    docs = {d["path"]: d for d in corpus_map(Corpus.load(str(tmp_path), "r"))["documents"]}
    assert docs["rule.txt"]["pages"] == [101, 102] and docs["notes.txt"]["pages"] is None
