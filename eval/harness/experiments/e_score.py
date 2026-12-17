"""Score Experiment E after unsealing. Usage: python3 -I e_score.py <exp-e dir> <exp-d dir> <holdout run dir> <ipps key.json> <out.json>"""
import glob, json, os, sys
# Historical experiment code, kept as run. It imports the earlier prototype (CASCADE_DIR) and a tools folder (HOLDOUT_TOOLS).
sys.path.insert(0, os.environ.get("CASCADE_DIR", "../cascade"))
sys.path.insert(0, os.environ.get("HOLDOUT_TOOLS", "eval/harness/holdout"))
from cascade.assure import certify, chao2, naive_stable  # noqa: E402
from cascade.corpus import Corpus  # noqa: E402
from cascade.evidence import QuoteIndex  # noqa: E402

E, D, H, KEYP, OUT = sys.argv[1:6]
key = json.load(open(KEYP))
adj_path = f"{D}/adjudication-results.json"
adj = json.load(open(adj_path))["verdicts"] if os.path.exists(adj_path) else {}
truth_pages = {p for g in key["groups"] for p in g["pages"]} | {int(p) for p, v in adj.items() if v["verdict"] == "valid-unlisted"}


def cost_of(path):
    lg = path.replace(".json", ".log.json")
    if not os.path.exists(lg): return 0.0, 0.0
    d = json.load(open(lg))
    return d.get("cost_usd_list") or 0.0, d.get("wall_secs") or 0.0


def ipps_items(run, corpus, index):
    pages, ok, total = set(), 0, 0
    for f in run.get("affected") or []:
        if not isinstance(f, dict): continue
        try: page = int((f.get("location") or {}).get("page"))
        except (TypeError, ValueError): page = None
        good = False
        for e in f.get("evidence") or []:
            if isinstance(e, dict) and len(str(e.get("quote", ""))) >= 12:
                total += 1
                try: ep = int(e.get("page")) if e.get("page") else None
                except (TypeError, ValueError): ep = None
                if index.check(e["quote"], ep).ok(): ok += 1; good = True
        if page and good: pages.add(page)
    return pages, ok, total


def groups_hit(pages):
    hit = {g["id"] for g in key["groups"] if set(g["pages"]) & pages}
    kf = {g["id"] for g in key["groups"] if g.get("keyword_free") and set(g["pages"]) & pages}
    return len(hit), len(kf)


def curve(samples, costs, secs, truth, tp_only=False):
    rows = []
    for k in range(1, len(samples) + 1):
        ss = samples[:k]
        if tp_only: ss = [s & truth for s in ss]
        union = set().union(*ss)
        c = chao2(ss) if k >= 2 else None
        recall = len(union & truth) / len(truth)
        single = certify({"one": ss}, 1.0, min_families=1) if k >= 2 else None
        rows.append({"k": k, "union": len(union), "true_found": len(union & truth), "recall": round(recall, 3),
                     "chao2": c, "covers_truth": (c["ci95"][0] <= len(truth) <= c["ci95"][1]) if c else None,
                     "naive_certifies": naive_stable(ss), "naive_false_cert": naive_stable(ss) and recall < 0.75,
                     "chao_certifies": bool(single and single.certified), "chao_false_cert": bool(single and single.certified and recall < 0.75),
                     "cost_usd": round(sum(costs[:k]), 4), "secs": round(sum(secs[:k]), 1)})
    return rows


report = {}
for v in ("orig", "ren"):
    corpus = Corpus.load(f"{E}/{v}/record"); index = QuoteIndex(corpus)
    arms = {
        "W whole-context": sorted(glob.glob(f"{D}/{v}/runs/subq-savant-1.4-full-[12].json")) + sorted(glob.glob(f"{E}/{v}/runs/subq-savant-1.4-full-[3-8].json")),
        "R retrieval": sorted(glob.glob(f"{E}/{v}/runs/subq-savant-1.4-rag-[1-8].json")),
        "S window sweeps": sorted(glob.glob(f"{E}/{v}/runs/window-[0-9].json")),
        "A Codex agent": sorted(glob.glob(f"{D}/{v}/runs/codex-[12].json")),
    }
    rep = {}
    for arm, files in arms.items():
        samples, costs, secs, ev_ok, ev_tot = [], [], [], 0, 0
        failed = [os.path.basename(f) for f in files if "error" in json.load(open(f))]
        files = [f for f in files if os.path.basename(f) not in failed]
        for f in files:
            pages, ok, tot = ipps_items(json.load(open(f)), corpus, index)
            samples.append(pages); ev_ok += ok; ev_tot += tot
            c, s = cost_of(f); costs.append(c); secs.append(s)
        if not samples: continue
        union = set().union(*samples)
        rep[arm] = {"runs": len(files), "failed_runs_excluded": failed, "groups_union": groups_hit(union), "per_run_groups": [groups_hit(s) for s in samples],
                    "precision_strict_union": round(len(union & truth_pages) / len(union), 3) if union else None,
                    "evidence_validity": round(ev_ok / ev_tot, 3) if ev_tot else None,
                    "curve_all_items": curve(samples, costs, secs, truth_pages), "curve_true_items": curve(samples, costs, secs, truth_pages, tp_only=True)}
    report[f"ipps-{v}"] = rep

import h_bench as hb  # noqa: E402
meta = json.load(open(f"{H}/placement.json")); truth_h = set(meta["items"])
answers = [f"{H}/committed/A-01.md"] if os.path.exists(f"{H}/committed/A-01.md") else []
answers += sorted(glob.glob(f"{H}/answers/A-ours-*.md"))
samples, costs, secs, other = [], [], [], []
for a in answers:
    data = hb.extract_json(open(a).read()) or {}
    s = hb.score_findings(H, [x for x in data.get("contradictions") or [] if isinstance(x, dict)])
    samples.append(set(s["found_ids"])); other.append(s["other_reports"])
    lg = a.replace(".md", ".log.json")
    c = json.load(open(lg)) if os.path.exists(lg) else {}
    costs.append(c.get("cost_usd", 0.0)); secs.append(c.get("secs", 0.0))
report["holdout-nightshift"] = {"W whole-context": {"runs": len(answers), "per_run_found": [len(s) for s in samples], "other_reports": other,
                                                    "union_found": len(set().union(*samples)) if samples else 0,
                                                    "never_found": sorted(truth_h - set().union(*samples)) if samples else [],
                                                    "curve_true_items": curve(samples, costs, secs, truth_h, tp_only=True)},
                                "B windows (committed)": {"found": 2, "structural_cap": "2 of 30 pairs share a window"},
                                "C retrieval (committed)": {"found": 0, "structural_cap": "0 of 30 pairs share a context"}}
json.dump(report, open(OUT, "w"), indent=1, default=str)
print(json.dumps({c: {a: {k: r[k] for k in r if k in ("runs", "groups_union", "per_run_groups", "precision_strict_union", "evidence_validity", "per_run_found", "union_found", "never_found", "found")}
                      for a, r in arms_.items()} for c, arms_ in report.items()}, indent=1))
