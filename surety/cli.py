"""surety investigate | resume | report | verify | download"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request

from .corpus.corpus import Corpus
from .engine.investigation import Spec


def _print_event(ev) -> None:
    p = ev.payload
    line = {
        "decided": lambda: f"decide   {p['rule']}: {p['explanation'][:150]}",
        "run_started": lambda: f"run      {p['run_id']} (projected ${p['projected_cost_usd']:.3f})",
        "run_completed": lambda: f"result   {p['run_id']}: {len(p['findings'])} findings, {len(p['rejected'])} rejected, "
                                 f"${p['usage']['cost_usd']:.3f}, {p['wall_seconds']:.0f}s",
        "run_failed": lambda: f"failure  {p['run_id']}: {p['error'][:120]}",
        "evidence_checked": lambda: f"evidence {sum(1 for v in p['checks'].values() if v)} findings checked, {len(p['items'])} with evidence that exists",
        "support_judged": lambda: f"support  {sum(1 for v in p['verdicts'].values() if v['verdict'] == 'supported')}/{len(p['verdicts'])} supported",
        "assessed": lambda: f"assess   {p['supported_items']} supported items; " + ("certifiable" if p["certifiable"] else "; ".join(p["reasons"])[:200]),
        "concluded": lambda: f"CONCLUDE {p['phase'].upper()}: {p['decision']['explanation'][:200]}",
    }.get(ev.type)
    if line:
        print(f"[{ev.seq:03d}] {line()}", flush=True)


def _download(api: str, record: str, folder: str) -> int:
    """Fetch a hosted record's documents and check them against the fingerprint the receipts record."""
    try:
        with urllib.request.urlopen(f"{api.rstrip('/')}/api/corpora/{record}/files", timeout=300) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"surety: could not download {record}: HTTP {e.code} {e.reason}")
    root = os.path.abspath(folder)
    for f in data["files"]:
        path = os.path.abspath(os.path.join(root, f["path"]))
        if not path.startswith(root + os.sep):
            raise SystemExit(f"surety: refusing {f['path']!r}, which is outside {folder}")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(f["text"])
    got = Corpus.load(root).sha256
    print(f"{len(data['files'])} documents in {folder}, fingerprint {got[:16]}")
    if got != data["sha256"]:
        print(f"the folder's fingerprint differs from the record's ({data['sha256'][:16]}): it holds other text files", file=sys.stderr)
        return 1
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="surety", description="Whole-record investigation with verified evidence and honest stopping.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("investigate", help="start an investigation of a corpus directory")
    i.add_argument("corpus"); i.add_argument("--task", choices=["contradictions", "change_impact"], required=True)
    i.add_argument("--question"); i.add_argument("--change-file"); i.add_argument("--budget", type=float, default=1.0)
    i.add_argument("--name"); i.add_argument("--var", default="var"); i.add_argument("--escalation", action="store_true")
    r = sub.add_parser("resume", help="resume an interrupted investigation"); r.add_argument("investigation"); r.add_argument("corpus")
    r.add_argument("--var", default="var")
    rp = sub.add_parser("report", help="print an investigation report as JSON"); rp.add_argument("investigation"); rp.add_argument("corpus")
    v = sub.add_parser("verify", help="verify a receipt offline, with no model"); v.add_argument("events"); v.add_argument("corpus")
    v.add_argument("--signature", help="signature.json from the API; checks authenticity as well as integrity")
    v.add_argument("--public-key", help="the key to trust, in base64 or as a file such as docs/release/receipt-signing-key.json; "
                                        "defaults to the hosted deployment's published key")
    d = sub.add_parser("download", help="download a hosted record's documents, to re-check its receipts without the repository")
    d.add_argument("record", help="a record name from GET /api/corpora, such as nightshift-eu"); d.add_argument("folder", nargs="?")
    d.add_argument("--api", default=os.environ.get("SURETY_API", "https://surety-api.fly.dev"))
    a = ap.parse_args(argv)

    if a.cmd == "download":
        if not re.fullmatch(r"[\w.-]+", a.record):
            ap.error(f"not a record name: {a.record}")
        return _download(a.api, a.record, a.folder or a.record)

    from . import app
    from .engine.report import build_report
    if a.cmd == "investigate":
        change = open(a.change_file).read() if a.change_file else None
        inv = app.start(a.corpus, Spec(kind=a.task, question=a.question, change=change, budget_usd=a.budget,
                                       escalation_available=a.escalation), a.var, name=a.name)
        print(f"investigation {inv.id} in {inv.root}", flush=True)
        inv.journal.listeners.append(_print_event)
        phase = inv.run()
        print(json.dumps({k: build_report(inv)[k] for k in ("phase", "counts", "usage", "timing")}, indent=1))
        return 0 if phase.value in ("certified", "refused", "escalated") else 1
    if a.cmd == "resume":
        inv = app.reopen(a.investigation, a.corpus, a.var)
        inv.journal.listeners.append(_print_event)
        print(inv.resume().value)
        return 0
    if a.cmd == "report":
        print(json.dumps(build_report(app.reopen(a.investigation, a.corpus)), indent=1))
        return 0
    from .engine.signing import trusted_key
    from .engine.verify import verify_receipt, verify_signature
    try:
        key = trusted_key(a.public_key)
    except ValueError as e:
        ap.error(f"--public-key: {e}")
    checks = verify_receipt(a.events, Corpus.load(a.corpus))
    if a.signature:
        checks.append(verify_signature(a.events, a.signature, key))
    for c in checks:
        print(f"{c.verdict}  {c.name}: {c.detail}")
    return 0 if all(c.ok for c in checks) else 1


if __name__ == "__main__":
    sys.exit(main())
