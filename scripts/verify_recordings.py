"""Re-derive every published recording from its receipt, against the registered corpora, with no model."""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.engine.verify import verify_receipt  # noqa: E402

registry = json.load(open("corpora.json"))
corpora = {}
for name, entry in registry.items():
    if os.path.isdir(entry["path"]):
        c = Corpus.load(entry["path"], name)
        corpora[c.sha256] = c
failed = 0
for events in sorted(glob.glob("web/public/recordings/*/events.jsonl")):
    with open(events) as f:
        sha = json.loads(f.readline())["payload"]["manifest"]["sha256"]
    case = os.path.basename(os.path.dirname(events))
    if sha not in corpora:
        print(f"SKIP  {case}: its corpus ({sha[:16]}) is not registered here (synthetic or not prepared; run `make corpora`)")
        continue
    checks = verify_receipt(events, corpora[sha])
    ok = all(c.ok for c in checks)
    failed += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {case}")
    for c in checks:
        print(f"        {'ok  ' if c.ok else 'FAIL'} {c.name}: {c.detail}")
sys.exit(1 if failed else 0)
