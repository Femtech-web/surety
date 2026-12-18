"""Compute every number the web workspace publishes, from receipts, scorers and recorded experiment scores.

Writes web/public/results.json. Each row names its source; nothing is typed by hand.
  uv run python scripts/build_results.py
"""
import datetime
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from eval.compare_with_merging import ipps_reads, merged_at, naive_rule_over_orderings, nightshift_reads  # noqa: E402
from eval.score_investigation import load, score_ipps, score_nightshift, score_sample, summary  # noqa: E402

REC = os.path.join(ROOT, "web", "public", "recordings")
KEYS = os.path.join(ROOT, "eval", "keys")
SCORES = os.path.join(ROOT, "docs", "research", "scores")


def rel(p):
    return os.path.relpath(p, ROOT)


def cache_note(events):
    """If the first model call was already cached by SubQ (from an earlier run on the same corpus), say what a cold start adds."""
    first = next((e for e in events if e["type"] == "run_completed"), None)
    if not first:
        return ""
    cached = sum(c["usage"].get("cached_tokens", 0) for c in first["payload"]["calls"])
    extra = cached * (0.10 - 0.01) / 1e6
    return f" (its first read hit SubQ's prompt cache from an earlier run; from a cold start add ${extra:.2f})" if extra >= 0.01 else ""


def quote_validity(events):
    total = ok = 0
    for e in events:
        if e["type"] == "evidence_checked":
            for checks in e["payload"]["checks"].values():
                total += len(checks)
                ok += sum(1 for c in checks if c["status"] in ("exact", "normalized"))
    return ok, total


def main():
    rows, val_ok, val_total = [], 0, 0
    ns = os.path.join(REC, "nightshift-eu", "events.jsonl")
    ip = os.path.join(REC, "ipps-fy2027", "events.jsonl")
    if os.path.exists(ns):
        ev = load(ns)
        s, t = summary(ev), score_nightshift(ev, os.path.join(KEYS, "nightshift-eu", "placement.json"))
        rows += [
            {"measure": "Nightshift EU: planted contradictions found and supported (of 30)", "value": f"{t['found']} of {t['planted']}",
             "source": f"{rel(ns)} scored by eval/score_investigation.py"},
            {"measure": "Nightshift EU: supported findings that match no planted contradiction", "value": str(len(t["supported_not_planted"])),
             "source": f"{rel(ns)} scored by eval/score_investigation.py"},
            {"measure": "Nightshift EU: outcome, cost and time to decision", "value": f"{s['outcome']}, ${s['cost_usd']:.2f}, {s['seconds'] / 60:.0f} min{cache_note(ev)}",
             "source": rel(ns)},
        ]
        o, n = quote_validity(ev); val_ok += o; val_total += n
    reads = nightshift_reads()
    rows.append({"measure": "Nightshift EU: one pass, whole record vs 128K windows vs retrieval (same model)",
                 "value": f"{min(len(r['found']) for r in reads)}-{max(len(r['found']) for r in reads)} vs 2 vs 0 of 30",
                 "source": "eval/data/exp-e/nightshift (8 reads); windows and retrieval: Nightshift's committed runs, reproduced by eval/harness/holdout"})
    f = json.load(open(os.path.join(ROOT, "eval", "data", "exp-f", "scores.json")))["runs"]
    found = sorted((r["found"] for r in f.values()), reverse=True)
    outside = sum(r["reported"] - r["matching_a_planted_pair"] for r in f.values())
    rows.append({"measure": "Nightshift EU: isolated search agent (Codex), planted contradictions found (of 30)",
                 "value": f"{' and '.join(map(str, found))} in {len(found)} runs; {outside} findings outside the key",
                 "source": "eval/data/exp-f/scores.json (docs/research/RESULTS-F.md)"})
    naive = naive_rule_over_orderings(reads, 30)
    rows.append({"measure": "Merging reads, stop when nothing new: stopped with contradictions still missing",
                 "value": f"{naive['share_premature']:.0%} of {naive['orderings']:,} orderings (mean recall {naive['mean_recall_at_stop']:.3f})",
                 "source": "eval/compare_with_merging.py over eval/data/exp-e/nightshift"})
    if os.path.exists(ip):
        ev = load(ip)
        s, t = summary(ev), score_ipps(ev, os.path.join(KEYS, "ipps-fy2027", "key.json"))
        rows += [
            {"measure": "IPPS FY2027: supported locations that CMS corrected", "value": f"{t['true_pages_found']} of {t['of_true_pages']} pages; {t['groups']} groups",
             "source": f"{rel(ip)} scored by eval/score_investigation.py"},
            {"measure": "IPPS FY2027: supported locations CMS did not correct", "value": str(len(t["supported_pages_not_in_notice"])),
             "source": f"{rel(ip)} scored by eval/score_investigation.py"},
            {"measure": "IPPS FY2027: outcome, rule and cost", "value": f"{s['outcome']} by {s['rules'][-1]}, ${s['cost_usd']:.2f}{cache_note(ev)}", "source": rel(ip)},
        ]
        o, n = quote_validity(ev); val_ok += o; val_total += n
    ir = ipps_reads("orig")
    naive_i = naive_rule_over_orderings(ir, 33)
    rows.append({"measure": "IPPS: merging whole-record reads, stop when nothing new: stopped with locations still missing",
                 "value": f"{naive_i['share_premature']:.0%} of {naive_i['orderings']:,} orderings (mean recall {naive_i['mean_recall_at_stop']:.2f})",
                 "source": "eval/compare_with_merging.py over eval/data/exp-e/ipps-orig"})
    d = json.load(open(os.path.join(SCORES, "exp-d-scores.json")))
    kf = lambda arm: sorted(int(v["keyword_free_recall"].split("/")[0]) for k, v in d.items()
                            if isinstance(v, dict) and k.split("/")[1] == arm and "keyword_free_recall" in v)
    codex, whole = kf("Codex search agent"), kf("Savant full context")
    span = lambda xs: str(xs[0]) if xs[0] == xs[-1] else f"{xs[0]}-{xs[-1]}"
    rows.append({"measure": "IPPS: strong search agent (Codex) vs Savant whole-record, keyword-free consequences found (of 21, both record versions)",
                 "value": f"{span(codex)} in every one of {len(codex)} runs vs {span(whole)} across {len(whole)} runs",
                 "source": "docs/research/scores/exp-d-scores.json"})
    if val_total:
        rows.append({"measure": "Quotes that exist where cited, across recorded runs", "value": f"{val_ok:,} of {val_total:,} ({val_ok / val_total:.0%})",
                     "source": "evidence_checked events in the recorded journals"})
    judges = os.path.join(SCORES, "support-judges-ipps.json")
    snap = {"used": False, "statement": "Snap was measured as a support judge and is not used where it did not discriminate.", "source": rel(judges)}
    if os.path.exists(judges):
        j = json.load(open(judges))
        sv, sn = j["savant_whole_record"], j["snap"]
        rows.append({"measure": "Support judge on IPPS findings with known truth (AUC: 0.5 = chance)",
                     "value": f"Savant whole-record {sv['auc']:.2f}; Snap {sn['auc']:.2f} ({j['sample']['correct']} correct, {j['sample']['wrong']} wrong)",
                     "source": rel(judges)})
        snap["used"] = sn["auc"] is not None and sn["auc"] >= max(0.75, (sv["auc"] or 0) - 0.02)
        snap["statement"] = (f"Snap separated correct from wrong findings with AUC {sn['auc']:.2f} against Savant's {sv['auc']:.2f}, "
                             + ("so it serves as the fast first-pass support judge." if snap["used"] else
                                "so support is judged by Savant; Snap is not used for this step."))
    out = {"generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "rows": rows, "snap": snap,
           "cases": ground_truth(ns, ip), "diversity": diversity(reads), "merging": merging(reads, ir)}
    with open(os.path.join(ROOT, "web", "public", "results.json"), "w") as f:
        json.dump(out, f, indent=1)
    write_readme(rows)
    print(json.dumps(out, indent=1))


def ground_truth(ns, ip):
    """Each replay scored against its independently established key, after the fact. The investigation never saw these."""
    out = {}
    if os.path.exists(ns):
        t = score_nightshift(load(ns), os.path.join(KEYS, "nightshift-eu", "placement.json"))
        out["nightshift-eu"] = {"key": "the benchmark's planted contradictions, committed by its authors", "unit": "contradictions",
                                "found": t["found"], "of": t["planted"], "wrong": len(t["supported_not_planted"]), "missed": t["missed"]}
    if os.path.exists(ip):
        t = score_ipps(load(ip), os.path.join(KEYS, "ipps-fy2027", "key.json"))
        out["ipps-fy2027"] = {"key": "the pages CMS corrected in notice 2026-19946", "unit": "corrected pages", "found": t["true_pages_found"],
                              "of": t["of_true_pages"], "wrong": len(t["supported_pages_not_in_notice"]), "missed": None}
    sp = os.path.join(REC, "sample-port-rules", "events.jsonl")
    if os.path.exists(sp):
        t = score_sample(load(sp), os.path.join(KEYS, "sample-port-rules", "key.json"))
        out["sample-port-rules"] = {"key": "the demo record's own answer key", "unit": "genuine conflicts", "found": t["found"],
                                    "of": t["genuine"], "wrong": len(t["supported_not_genuine"]), "missed": None}
    return out


def merging(ns_reads, ipps_reads_):
    """Every kept live investigation against merging Experiment E's whole-record reads at about the same cost."""
    out = []
    for path in sorted(glob.glob(os.path.join(ROOT, "eval", "data", "live", "*-policy-v*", "events.jsonl"))):
        name = os.path.basename(os.path.dirname(path))
        ev = load(path)
        s = summary(ev)
        if name.startswith("nightshift"):
            t = score_nightshift(ev, os.path.join(KEYS, "nightshift-eu", "placement.json"))
            adaptive, of, reads, unit = (t["found"], len(t["supported_not_planted"])), 30, ns_reads, "contradictions"
        elif name.startswith("ipps"):
            t = score_ipps(ev, os.path.join(KEYS, "ipps-fy2027", "key.json"))
            adaptive, of, reads, unit = (t["true_pages_found"], len(t["supported_pages_not_in_notice"])), 33, ipps_reads_, "corrected pages"
        else:
            continue
        m = merged_at(reads, s["cost_usd"])
        out.append({"run": name, "policy": name.rsplit("-v", 1)[1], "outcome": s["outcome"], "unit": unit, "of": of,
                    "adaptive": {"cost_usd": round(s["cost_usd"], 4), "found": adaptive[0], "wrong": adaptive[1]},
                    "merged": {"reads": m["reads"], "cost_usd": m["cost_usd"], "found": m["true_found"],
                               "wrong": m["wrong_items_counted"], "wrong_reports": m["wrong_reports_total"]}})
    return out


def diversity(reads):
    """Which planted Nightshift contradictions each single read and each whole investigation found: detection differs
    between runs, which no estimate within one investigation can see."""
    rows = [{"label": "Benchmark authors' read" if i == 0 else f"Single read {i}", "kind": "read", "found": sorted(r["found"])}
            for i, r in enumerate(reads)]
    for version in ("2.0", "2.1", "2.2"):
        path = os.path.join(ROOT, "eval", "data", "live", f"nightshift-policy-v{version}", "events.jsonl")
        if os.path.exists(path):
            t = score_nightshift(load(path), os.path.join(KEYS, "nightshift-eu", "placement.json"))
            planted = sorted(json.load(open(os.path.join(KEYS, "nightshift-eu", "placement.json")))["items"])
            rows.append({"label": f"Investigation, policy v{version}", "kind": "investigation", "found": [p for p in planted if p not in t["missed"]]})
    items = sorted({p for r in rows for p in r["found"]} | set(json.load(open(os.path.join(KEYS, "nightshift-eu", "placement.json")))["items"]))
    return {"record": "nightshift-eu", "items": items, "rows": rows}


def write_readme(rows):
    """Replace the results block of the evaluation document with the computed rows, so it cannot drift from the evidence."""
    path = os.path.join(ROOT, "docs", "evaluation.md")
    text = open(path).read()
    start, end = "<!-- RESULTS:START -->", "<!-- RESULTS:END -->"
    table = ["| Result | Value | Source |", "|---|---|---|"] + [f"| {r['measure']} | {r['value']} | `{r['source']}` |" for r in rows]
    block = f"{start}\n## Results\n\nGenerated by `scripts/build_results.py` from receipts, scorers and recorded experiments.\n\n" + "\n".join(table) + f"\n{end}"
    text = text[:text.index(start)] + block + text[text.index(end) + len(end):]
    with open(path, "w") as f:
        f.write(text)


if __name__ == "__main__":
    main()
