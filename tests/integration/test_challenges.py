"""The Verify page's tampered receipts must keep producing the verdicts its explanations describe."""
import json
import os

from surety.corpus.corpus import Corpus
from surety.engine.verify import verify_receipt, verify_signature

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
CHALLENGES = os.path.join(ROOT, "web", "public", "challenges", "sample-port-rules")


def test_every_challenge_yields_its_published_verdicts():
    with open(os.path.join(CHALLENGES, "index.json")) as fh:
        manifest = json.load(fh)
    with open(os.path.join(ROOT, "docs", "release", "receipt-signing-key.json")) as fh:
        key = json.load(fh)["public_key"]
    corpus = Corpus.load(os.path.join(ROOT, "corpora", "sample-port-rules"), "sample-port-rules")
    signature = os.path.join(ROOT, "web", "public", manifest["signature"].lstrip("/"))
    for c in manifest["challenges"]:
        path = os.path.join(ROOT, "web", "public", c["file"].lstrip("/"))
        got = {x.name: x.verdict for x in verify_receipt(path, corpus)} | {"signature": verify_signature(path, signature, key).verdict}
        assert got == c["expected"], (c["id"], got)
    by_id = {c["id"]: c["expected"] for c in manifest["challenges"]}
    assert set(by_id["original"].values()) == {"PASS"}
    assert by_id["reworded-claim"]["signature"] == "FAIL" and all(v == "PASS" for k, v in by_id["reworded-claim"].items() if k != "signature")
