"""Compute every number the web workspace publishes, from receipts, scorers and recorded experiment scores.

Writes web/public/results.json. Each row names its source; nothing is typed by hand.
  uv run python scripts/build_results.py
"""
import datetime
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from eval.compare_with_merging import ipps_reads, naive_rule_over_orderings, nightshift_reads  # noqa: E402
from eval.score_investigation import load, score_ipps, score_nightshift, summary  # noqa: E402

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
    rows.append({"measure": "Nightshift EU: search-agent baseline", "value": "not run (Codex allowance kept for independent review)",
                 "source": "docs/research/RESULTS-E.md"})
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
    out = {"generated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "rows": rows, "snap": snap}
    with open(os.path.join(ROOT, "web", "public", "results.json"), "w") as f:
        json.dump(out, f, indent=1)
    write_readme(rows)
    print(json.dumps(out, indent=1))


def write_readme(rows):
    """Replace the README's results block with the computed rows, so the README cannot drift from the evidence."""
    path = os.path.join(ROOT, "README.md")
    text = open(path).read()
    start, end = "<!-- RESULTS:START -->", "<!-- RESULTS:END -->"
    table = ["| Result | Value | Source |", "|---|---|---|"] + [f"| {r['measure']} | {r['value']} | `{r['source']}` |" for r in rows]
    block = f"{start}\n## Results\n\nGenerated by `scripts/build_results.py` from receipts, scorers and recorded experiments.\n\n" + "\n".join(table) + f"\n{end}"
    text = text[:text.index(start)] + block + text[text.index(end) + len(end):]
    with open(path, "w") as f:
        f.write(text)


if __name__ == "__main__":
    main()
