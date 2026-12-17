"""Tampered copies of a signed replay, for the Verify page: each one changes the receipt the way a forger might, and the
manifest records what the real verifier says about it. The web page re-runs the checks live; nothing is precomputed there.

  uv run python scripts/make_challenges.py [slug]
"""
import copy
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.engine.journal import GENESIS, seal  # noqa: E402
from surety.engine.verify import verify_receipt, verify_signature  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLUG = sys.argv[1] if len(sys.argv) > 1 else "sample-port-rules"
REC = os.path.join(ROOT, "web", "public", "recordings", SLUG)
OUT = os.path.join(ROOT, "web", "public", "challenges", SLUG)
CORPORA = json.load(open(os.path.join(ROOT, "corpora.json")))
KEY = json.load(open(os.path.join(ROOT, "docs", "release", "receipt-signing-key.json")))["public_key"]

events = [json.loads(line) for line in open(os.path.join(REC, "events.jsonl")) if line.strip()]
corpus = Corpus.load(os.path.join(ROOT, CORPORA[SLUG]["path"]), SLUG)


def reseal(evs):
    """What a forger with the engine's code does after an edit: recompute every hash, so the chain is intact again."""
    prev = GENESIS
    for e in evs:
        e["prev"] = prev
        e["hash"] = seal(e["seq"], e["type"], e["t"], e["payload"], prev)
        prev = e["hash"]
    return evs


def first(evs, type_):
    return next(e for e in evs if e["type"] == type_)


def edit_quote(evs):
    """Raises the first figure in the first quoted passage by 5, the way a forger might soften a threshold."""
    q = first(evs, "run_completed")["payload"]["findings"][0]["evidence"][0]
    m = re.search(r"\d+", q["text"])
    q["text"] = q["text"][:m.start()] + str(int(m.group()) + 5) + q["text"][m.end():] if m else q["text"] + " (amended)"
    return evs


def edit_described():
    q = first(events, "run_completed")["payload"]["findings"][0]["evidence"][0]["text"]
    m = re.search(r"\d+", q)
    return f"{m.group()} becomes {int(m.group()) + 5}" if m else "a phrase is appended"


def flip_outcome(evs):
    d = [e for e in evs if e["type"] == "decided"][-1]["payload"]
    certified = d["action"] == "certify"
    d.update({"action": "refuse" if certified else "certify", "rule": "P6-refuse" if certified else "P1-certify", "strategy": None})
    c = first(evs, "concluded")["payload"]
    c["phase"] = "refused" if certified else "certified"
    c["decision"].update({"action": d["action"], "rule": d["rule"]})
    return evs


def reword_claim(evs):
    f = first(evs, "run_completed")["payload"]["findings"][0]
    f["claim"] = "The Act and the Regulations agree on this requirement; there is no conflict."
    return evs


CHALLENGES = [
    {"id": "original", "title": "The receipt as signed", "change": "Nothing.",
     "lesson": "Every check passes, and the signature is by the published key.", "make": lambda e: e},
    {"id": "edited-quote", "title": "Edit a quote", "change": f"One quoted passage is altered ({edit_described()}). The hashes are left as they were.",
     "lesson": "The hash chain breaks at the edited event. The signature still matches, because it signs the chain's head, which this edit left alone: it is the chain that binds the head to every event, so both checks are needed.", "make": edit_quote},
    {"id": "edited-quote-resealed", "title": "Edit a quote, then re-seal the chain", "change": "The same edit, with every hash recomputed so the chain is intact again.",
     "lesson": "The chain now passes, but re-checking the quote against the documents fails: the altered passage is not in the record. The signature no longer matches.",
     "make": lambda e: reseal(edit_quote(e))},
    {"id": "flipped-outcome", "title": "Flip the outcome, then re-seal", "change": "The final decision is changed to the opposite outcome, and the chain re-sealed.",
     "lesson": "Re-deriving the decision from the recorded evidence gives the original outcome, so the decision check fails. The signature no longer matches.",
     "make": lambda e: reseal(flip_outcome(e))},
    {"id": "reworded-claim", "title": "Reword what the model claimed, then re-seal", "change": "A finding's claim is rewritten to say the opposite. Its quotes are untouched, and the chain re-sealed.",
     "lesson": "Every integrity check passes: claims are model output, recorded as given, and not re-derivable. Only the signature reveals the forgery. And no check of any kind can tell whether a claim was true when the model wrote it: that is what the judge and your review are for.",
     "make": lambda e: reseal(reword_claim(e))},
]

os.makedirs(OUT, exist_ok=True)
manifest = []
for c in CHALLENGES:
    evs = c["make"](copy.deepcopy(events))
    path = os.path.join(OUT, f"{c['id']}.jsonl")
    with open(path, "w") as fh:
        fh.write("\n".join(json.dumps(e, ensure_ascii=False) for e in evs) + "\n")
    checks = verify_receipt(path, corpus)
    sig = verify_signature(path, os.path.join(REC, "signature.json"), KEY)
    manifest.append({k: c[k] for k in ("id", "title", "change", "lesson")} |
                    {"file": f"/challenges/{SLUG}/{c['id']}.jsonl", "expected": {x.name: x.verdict for x in checks} | {"signature": sig.verdict}})
    print(c["id"].ljust(24), " ".join(f"{x.name}={x.verdict}" for x in checks), f"signature={sig.verdict}")
json.dump({"record": SLUG, "signature": f"/recordings/{SLUG}/signature.json", "challenges": manifest}, open(os.path.join(OUT, "index.json"), "w"), indent=1)
