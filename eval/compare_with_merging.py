"""Does the adaptive investigation add value beyond merging repeated whole-record reads? A cost-matched comparison.

For each case: the adaptive run (from its receipt) against merging the first k recorded whole-record reads of
Experiment E (eval/data/exp-e) whose cumulative cost is closest to the adaptive run's cost. Both are scored against
the isolated answer key. Merging counts every reported item whose quote exists; the adaptive run counts only items
whose evidence was judged to support the claim.

  uv run python eval/compare_with_merging.py nightshift <events.jsonl>
  uv run python eval/compare_with_merging.py ipps <events.jsonl> [orig|ren]
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, "harness", "holdout"))
import h_bench  # noqa: E402
from eval.score_investigation import load, score_ipps, score_nightshift, summary  # noqa: E402
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.verify.quotes import QuoteVerifier  # noqa: E402
from surety.domain.models import Location, Quote  # noqa: E402

DATA = os.path.join(HERE, "data", "exp-e")


def nightshift_reads():
    reads = []
    files = [os.path.join(DATA, "nightshift", "A-nightshift-01.md")] + sorted(glob.glob(os.path.join(DATA, "nightshift", "A-ours-*.md")),
                                                                              key=lambda p: int(p.rsplit("-", 1)[1].split(".")[0]))
    run_dir = os.path.join(os.path.dirname(HERE), "corpora", "nightshift-eu")
    key_dir = os.path.join(HERE, "keys", "nightshift-eu")
    os.makedirs(run_dir, exist_ok=True)
    if not os.path.exists(os.path.join(run_dir, "placement.json")):
        os.symlink(os.path.join(key_dir, "placement.json"), os.path.join(run_dir, "placement.json"))
    for f in files:
        data = h_bench.extract_json(open(f).read()) or {}
        s = h_bench.score_findings(run_dir, [x for x in data.get("contradictions") or [] if isinstance(x, dict)])
        log = f.replace(".md", ".log.json")
        cost = json.load(open(log))["cost_usd"] if os.path.exists(log) else 0.0  # Nightshift's own read: costed by normalise()
        reads.append({"found": set(s["found_ids"]), "reported": s["reported"], "other": s["other_reports"], "cost": cost})
    os.remove(os.path.join(run_dir, "placement.json"))
    return normalise(reads)


def normalise(reads):
    """Cost every read as if all ran in one cache context: the first cold, later ones at the measured cached cost."""
    cold = max(r["cost"] for r in reads)
    cached = sorted(r["cost"] for r in reads if r["cost"] < cold / 2) or [cold]
    median = cached[len(cached) // 2]
    for i, r in enumerate(reads):
        r["cost"] = cold if i == 0 else (r["cost"] if r["cost"] < cold / 2 else median)
    return reads


def ipps_reads(variant):
    key = json.load(open(os.path.join(HERE, "keys", "ipps-fy2027", "key.json")))
    truth = {p for g in key["groups"] for p in g["pages"]} | {50393}
    corpus = Corpus.load(os.path.join(os.path.dirname(HERE), "corpora", "ipps-fy2027", "record"))
    rule = next(d for d in corpus.documents if "rule" in d.path)
    first_line = {}
    for n in range(1, len(rule.lines) + 1):
        first_line.setdefault(rule.page_at(n), n)
    verifier = QuoteVerifier(corpus, slack=150)
    reads = []
    for f in sorted(glob.glob(os.path.join(DATA, f"ipps-{variant}", "subq-savant-1.4-full-*.json")), key=lambda p: int(p.rsplit("-", 1)[1].split(".")[0])):
        if f.endswith(".log.json"):
            continue
        run = json.load(open(f))
        if "error" in run:
            continue
        pages = set()
        for x in run.get("affected") or []:
            page = (x.get("location") or {}).get("page")
            ok = any(isinstance(e.get("page"), int) and e["page"] in first_line and
                     verifier.check(Quote(location=Location(doc=rule.path, line_start=first_line[e["page"]], line_end=first_line[e["page"]] + 100),
                                          text=e.get("quote", ""))).status.value != "missing" for e in x.get("evidence") or [])
            if isinstance(page, int) and ok:
                pages.add(page)
        cost = json.load(open(f.replace(".json", ".log.json"))).get("cost_usd_list") or 0.0
        reads.append({"found": pages & truth, "reported": len(pages), "other": len(pages - truth), "other_set": pages - truth, "cost": cost})
    return normalise(reads)


def naive_rule_over_orderings(reads, total):
    """Every ordering of the recorded reads: where does "stop when a read adds nothing new" stop, and how complete is it then?"""
    from itertools import permutations
    stops, premature, recall_sum, cost_sum, never = 0, 0, 0.0, 0.0, 0
    cold = reads[0]["cost"]
    cached = sorted(r["cost"] for r in reads[1:])[len(reads[1:]) // 2] if len(reads) > 1 else cold
    for order in permutations(range(len(reads))):
        union, stopped = set(), False
        for k, i in enumerate(order, 1):
            new = reads[i]["found"] - union
            union |= reads[i]["found"]
            if k >= 2 and not new:
                stops += 1
                premature += len(union) < total
                recall_sum += len(union) / total
                cost_sum += cold + (k - 1) * cached
                stopped = True
                break
        never += not stopped
    n = stops or 1
    return {"orderings": stops + never, "stopped": stops, "stopped_while_items_missing": premature,
            "share_premature": round(premature / max(1, stops + never), 3), "mean_recall_at_stop": round(recall_sum / n, 3),
            "mean_cost_at_stop_usd": round(cost_sum / n, 4), "never_stopped": never}


def merged_at(reads, budget):
    """Merging the first k reads, for the k whose cost is closest to the budget. Merging has no support filter, so every
    reported item whose quote exists counts, including wrong ones (exact sets where the scorer keeps them)."""
    best, spent, union, wrong, wrong_reports = None, 0.0, set(), set(), 0
    for k, r in enumerate(reads, 1):
        prev = set(union)
        spent += r["cost"]
        union |= r["found"]
        wrong |= r.get("other_set", set())
        wrong_reports += r["other"]
        naive_stop = k >= 2 and not (r["found"] - prev)
        row = {"reads": k, "cost_usd": round(spent, 4), "true_found": len(union), "naive_rule_would_stop": naive_stop,
               "wrong_items_counted": len(wrong) if "other_set" in r else None, "wrong_reports_total": wrong_reports}
        if best is None or abs(spent - budget) <= abs(best["cost_usd"] - budget):
            best = row
    return best


if __name__ == "__main__":
    kind, events_path = sys.argv[1], sys.argv[2]
    events = load(events_path)
    s = summary(events)
    if kind == "nightshift":
        truth = score_nightshift(events, os.path.join(HERE, "keys", "nightshift-eu", "placement.json"))
        reads = nightshift_reads()
        adaptive = {"true_found": truth["found"], "of": 30, "wrong_items_counted": len(truth["supported_not_planted"])}
    else:
        variant = sys.argv[3] if len(sys.argv) > 3 else "orig"
        truth = score_ipps(events, os.path.join(HERE, "keys", "ipps-fy2027", "key.json"))
        reads = ipps_reads(variant)
        adaptive = {"true_found": truth["true_pages_found"], "of": 33, "wrong_items_counted": len(truth["supported_pages_not_in_notice"])}
    merged = merged_at(reads, s["cost_usd"])
    print(json.dumps({"adaptive": {**s, **adaptive}, "merging_at_matched_cost": merged,
                      "naive_merge_rule_over_all_orderings": naive_rule_over_orderings(reads, adaptive["of"]),
                      "merging_all_recorded_reads": merged_at(reads, 1e9), "truth_detail": truth}, indent=1, default=list))
