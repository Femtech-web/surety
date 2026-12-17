"""Publish a finished investigation as a replay in web/public/recordings and list it in index.json.

  uv run python scripts/export_recording.py <investigation dir> <corpus dir> <slug> "<title>" "<summary>"
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.engine.investigation import Investigation  # noqa: E402
from surety.engine.recording import export  # noqa: E402

inv_dir, corpus_dir, slug, title, summary = sys.argv[1:6]
corpus = Corpus.load(corpus_dir, os.path.basename(os.path.normpath(corpus_dir)))
inv = Investigation(inv_dir, corpus, model=None, judge=None)
phase = inv.fold().phase.value
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "public", "recordings")
export(inv, os.path.join(root, slug), title, summary)
index_path = os.path.join(root, "index.json")
index = [c for c in json.load(open(index_path)) if c["slug"] not in (slug, "sample")] if os.path.exists(index_path) else []
index.append({"slug": slug, "title": title, "summary": summary, "outcome": phase, "receipt_head": inv.journal.events[-1].hash})
order = {"nightshift-eu": 0, "ipps-fy2027": 1, "sample-port-rules": 2}
index.sort(key=lambda c: order.get(c["slug"], 9))
json.dump(index, open(index_path, "w"), indent=1)
key_file = os.path.join(os.path.dirname(root), "..", "..", ".secrets", "surety-signing.key")
key_b64 = os.environ.get("SURETY_SIGNING_KEY") or (open(key_file).read().strip() if os.path.exists(key_file) else None)
if key_b64:
    from surety.engine import signing  # noqa: E402
    events = inv.journal.events
    sig = signing.sign(signing.load_private(key_b64), inv.id, events[-1].hash, len(events))
    json.dump(sig, open(os.path.join(root, slug, "signature.json"), "w"), indent=1)
    print(f"signed with key {sig['key_id']}")
print(f"published {slug}: {phase}")
