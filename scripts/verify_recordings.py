"""Re-derive every published recording and every kept live receipt (eval/data) from its receipt, with no model."""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.engine.verify import verify_receipt, verify_signature  # noqa: E402

registry = json.load(open("corpora.json"))
corpora = {}
for name, path in [(n, e["path"]) for n, e in registry.items()] + [("injection-probe", "eval/data/injection-probe/record"), ("sample-record-v1", "eval/data/sample-record-v1/record")]:
    if os.path.isdir(path):
        c = Corpus.load(path, name)
        corpora[c.sha256] = c
heads = {c["slug"]: c.get("receipt_head") for c in json.load(open("web/public/recordings/index.json"))}
public_key = json.load(open("docs/release/receipt-signing-key.json"))["public_key"]
failed = 0
receipts = sorted(glob.glob("web/public/recordings/*/events.jsonl")) + sorted(glob.glob("eval/data/live/*/events.jsonl")) + \
    ["eval/data/injection-probe/events.jsonl"]
for events in receipts:
    with open(events) as f:
        sha = json.loads(f.readline())["payload"]["manifest"]["sha256"]
    published = events.startswith("web/")
    case = os.path.basename(os.path.dirname(events)) if published else os.path.dirname(events)
    if sha not in corpora:
        print(f"SKIP  {case}: its corpus ({sha[:16]}) is not registered here (synthetic or not prepared; run `make corpora`)")
        continue
    checks = verify_receipt(events, corpora[sha])
    with open(events) as f:
        head = json.loads(f.read().splitlines()[-1])["hash"]
    head_ok = heads.get(case) == head if published else True
    ok = all(c.ok for c in checks) and head_ok and not (published and any(c.skipped for c in checks))
    failed += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {case}")
    for c in checks:
        print(f"        {c.verdict.lower() if c.ok else 'FAIL'} {c.name}: {c.detail}")
    if published:
        print(f"        {'ok  ' if head_ok else 'FAIL'} published head: {head[:16]} {'matches' if head_ok else 'does not match'} index.json")
        sig_path = os.path.join(os.path.dirname(events), "signature.json")
        sig = verify_signature(events, sig_path, public_key) if os.path.exists(sig_path) else None
        print(f"        {'ok  ' if sig and sig.ok else 'FAIL'} signature: {sig.detail if sig else 'missing'}")
        if not (sig and sig.ok):
            failed += 1
sys.exit(1 if failed else 0)
