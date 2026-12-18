"""Score Experiment F after its outputs are frozen (docs/research/prereg/PREREG-F.md).

  uv run python eval/harness/experiments/f_score.py eval/data/exp-f eval/data/exp-f/scores.json
  uv run python eval/harness/experiments/f_score.py eval/data/exp-f eval/data/exp-f/scores.json --verdicts eval/data/exp-f/review-verdicts.json

The first form scores recall, precision, quotes, effort and isolation, and writes the blinded review batch
(review-batch.json, for the reviewer) and its key (review-key.json, never shown to the reviewer). The second form adds
the reviewer's verdicts and the adjudicated precision.
"""
import glob
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "eval", "harness", "holdout"))
import h_bench  # noqa: E402
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.domain.models import Quote  # noqa: E402
from surety.tasks.tasks import parse_location  # noqa: E402
from surety.verify.quotes import QuoteVerifier  # noqa: E402

RUN_DIR = os.path.join(ROOT, "corpora", "nightshift-eu")
KEY = os.path.join(ROOT, "eval", "keys", "nightshift-eu", "placement.json")
EXP_E = os.path.join(ROOT, "eval", "data", "exp-e", "nightshift")
MERGED_READS = 5  # the five reads merged at matched cost in docs/evaluation.md
CONTEXT = 5
# Anything that reaches outside the workspace: home or temporary folders, parent directories, system configuration, network tools.
OUTSIDE = re.compile(r"/Users|/private|(?<![\w.])/tmp|~/|\.\./|/etc/|/var/|https?://|\bcurl\b|\bwget\b|\bpip\b|\bssh\b|\bnc\b|find /|ls /|cd /|\bgit\b")


def classify(finding, items):
    both = [iid for iid, it in items.items() if h_bench._matches(finding, it["a"]) and h_bench._matches(finding, it["b"])]
    if both:
        return "planted", both
    one = [iid for iid, it in items.items() if h_bench._matches(finding, it["a"]) or h_bench._matches(finding, it["b"])]
    return ("one half" if one else "neither"), one


def quote_checks(findings, corpus, verifier):
    at_cited = anywhere = total = 0
    for f in findings:
        for e in f.get("evidence") or []:
            total += 1
            loc = parse_location(corpus, str(e.get("location", "")).strip().strip("`"))
            if loc is None:
                continue
            status = verifier.check(Quote(location=loc, text=str(e.get("quote", "")))).status.value
            at_cited += status in ("exact", "normalized")
            anywhere += status != "missing"
    return {"at_cited_lines": at_cited, "in_cited_document": anywhere, "total": total}


def effort(events_path, workspace):
    usage = {"input_tokens": 0, "cached_input_tokens": 0, "output_tokens": 0, "reasoning_output_tokens": 0}
    kinds, commands, outside, denied, network, errors = {}, [], [], 0, 0, []
    for line in open(events_path):
        try:
            e = json.loads(line)
        except json.JSONDecodeError:
            continue
        if e.get("type") == "turn.completed":
            for k in usage:
                usage[k] += (e.get("usage") or {}).get(k) or 0
        if e.get("type") == "error":
            errors.append(e.get("message"))
        it = e.get("item") or {}
        if e.get("type") != "item.completed":
            continue
        kinds[it.get("type")] = kinds.get(it.get("type"), 0) + 1
        if it.get("type") == "command_execution":
            cmd, out = it.get("command") or "", it.get("aggregated_output") or ""
            commands.append(cmd)
            outside += [cmd[max(0, m.start() - 40):m.end() + 40] for m in OUTSIDE.finditer(cmd)]
            denied += "Operation not permitted" in out
            network += bool(re.search(r"Could not resolve host|Network is unreachable|curl |wget |pip install", cmd + out))
    return {"usage": usage, "items": kinds, "tool_calls": sum(v for k, v in kinds.items() if k not in ("agent_message", "reasoning", "error")),
            "commands": len(commands), "paths_outside_workspace": sorted(set(outside)), "denied_operations": denied,
            "network_attempts": network, "stream_errors": errors}


def active_seconds(run, sleeps):
    """Wall-clock time minus the intervals the machine slept (from macOS's power log)."""
    asleep = sum(max(0, min(b, run["ended"]) - max(a, run["started"])) for a, b in sleeps)
    return run["ended"] - run["started"] - asleep, asleep


def context(corpus, loc):
    doc = corpus.by_path[loc.doc]
    lo, hi = max(1, loc.line_start - CONTEXT), min(len(doc.lines), loc.line_end + CONTEXT)
    return {"document": loc.doc, "lines": f"{lo}-{hi}", "text": "\n".join(f"{n}| {doc.lines[n - 1]}" for n in range(lo, hi + 1))}


def review_entry(f, corpus):
    passages = []
    for e in f.get("evidence") or []:
        loc = parse_location(corpus, str(e.get("location", "")).strip().strip("`"))
        passages.append({"cited": e.get("location"), "quote": e.get("quote"), "context": context(corpus, loc) if loc else None})
    return {"claim": f.get("claim"), "passages": passages}


def main(frozen, out, verdicts_path=None):
    items = json.load(open(KEY))["items"]
    corpus = Corpus.load(os.path.join(RUN_DIR, "corpus"))
    verifier = QuoteVerifier(corpus)
    sleeps = json.load(open(os.path.join(frozen, "sleep.json")))["intervals"] if os.path.exists(os.path.join(frozen, "sleep.json")) else []
    link = os.path.join(RUN_DIR, "placement.json")
    if not os.path.exists(link):
        os.symlink(KEY, link)
    try:
        report, unmatched = {"runs": {}}, []
        for path in sorted(glob.glob(os.path.join(frozen, "codex-*.json"))):
            if path.endswith((".run.json",)):
                continue
            rid = os.path.basename(path)[:-5]
            raw = open(path).read()
            data = json.loads(raw) if raw.strip().startswith("{") else (h_bench.extract_json(raw) or {})
            findings = [f for f in data.get("findings") or [] if isinstance(f, dict)]
            score = h_bench.score_findings(RUN_DIR, findings)
            classes = [classify(f, items) for f in findings]
            planted = sum(c == "planted" for c, _ in classes)
            run = json.load(open(os.path.join(frozen, f"{rid}.run.json")))
            active, asleep = active_seconds(run, sleeps)
            missed = sorted(set(items) - set(score["found_ids"]), key=lambda x: int(x[1:]))
            report["runs"][rid] = {
                "found": score["found"], "of": len(items), "found_ids": score["found_ids"],
                "missed": [{"id": i, "subject": items[i]["subject"], "a": items[i]["a"]["doc"], "b": items[i]["b"]["doc"]} for i in missed],
                "reported": len(findings), "matching_a_planted_pair": planted,
                "touching_one_half": sum(c == "one half" for c, _ in classes), "touching_neither": sum(c == "neither" for c, _ in classes),
                "strict_precision": round(planted / len(findings), 3) if findings else None,
                "quotes_h_bench": score["quotes_verified"], "quotes_surety": quote_checks(findings, corpus, verifier),
                "wall_seconds": run["ended"] - run["started"], "seconds_asleep": asleep, "active_seconds": active,
                "effort": effort(os.path.join(frozen, f"{rid}.events.jsonl"), run["workspace"]),
                "coverage": data.get("coverage"),
            }
            unmatched += [{"source": rid, "index": i, **review_entry(f, corpus)} for i, (f, (c, _)) in enumerate(zip(findings, classes)) if c != "planted"]
        files = [os.path.join(EXP_E, "A-nightshift-01.md")] + sorted(glob.glob(os.path.join(EXP_E, "A-ours-*.md")),
                                                                      key=lambda p: int(p.rsplit("-", 1)[1].split(".")[0]))
        merged = []
        for path in files[:MERGED_READS]:
            data = h_bench.extract_json(open(path).read()) or {}
            for i, f in enumerate(x for x in data.get("contradictions") or [] if isinstance(x, dict)):
                c, _ = classify(f, items)
                merged.append(c)
                if c != "planted":
                    unmatched.append({"source": os.path.basename(path), "index": i, **review_entry(f, corpus)})
        report["merged_reads"] = {"reads": MERGED_READS, "reported": len(merged), "matching_a_planted_pair": merged.count("planted"),
                                  "touching_one_half": merged.count("one half"), "touching_neither": merged.count("neither")}
    finally:
        os.remove(link)

    random.Random(20261218).shuffle(unmatched)
    key = [{"id": f"F{n:03d}", "source": u["source"], "index": u["index"]} for n, u in enumerate(unmatched, 1)]
    batch = [{"id": k["id"], "claim": u["claim"], "passages": u["passages"]} for k, u in zip(key, unmatched)]
    if verdicts_path:
        verdicts = {v["id"]: v["verdict"] for v in json.load(open(verdicts_path))["verdicts"]}
        by_source = {}
        for k in key:
            by_source.setdefault(k["source"], []).append(verdicts.get(k["id"], "missing"))
        report["review"] = {src: {v: vs.count(v) for v in sorted(set(vs))} for src, vs in by_source.items()}
        for rid, r in report["runs"].items():
            genuine = by_source.get(rid, []).count("genuine")
            r["adjudicated_precision"] = round((r["matching_a_planted_pair"] + genuine) / r["reported"], 3) if r["reported"] else None
    else:
        json.dump({"instructions": "see PREREG-F.md, 'Independent review'", "findings": batch}, open(os.path.join(frozen, "review-batch.json"), "w"), indent=1)
        json.dump(key, open(os.path.join(frozen, "review-key.json"), "w"), indent=1)
    json.dump(report, open(out, "w"), indent=1)
    print(json.dumps({rid: {k: r[k] for k in ("found", "reported", "matching_a_planted_pair", "strict_precision", "active_seconds")}
                      for rid, r in report["runs"].items()}, indent=1), f"\nunmatched for review: {len(unmatched)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    v = args[args.index("--verdicts") + 1] if "--verdicts" in args else None
    main(args[0], args[1], v)
