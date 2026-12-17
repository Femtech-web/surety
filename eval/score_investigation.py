"""Score a finished investigation against an isolated answer key, after the fact. The engine never sees these keys.

  uv run python eval/score_investigation.py nightshift <events.jsonl> eval/keys/nightshift-eu/placement.json
  uv run python eval/score_investigation.py ipps <events.jsonl> eval/keys/ipps-fy2027/key.json
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def load(events_path):
    with open(events_path) as f:
        return [json.loads(line) for line in f if line.strip()]


def supported_findings(events):
    findings, item_of, verdict = {}, {}, {}
    for e in events:
        p = e["payload"]
        if e["type"] == "run_completed":
            for x in p["findings"]:
                findings[x["id"]] = (x, p["run_id"], p["strategy"])
        elif e["type"] == "evidence_checked":
            item_of.update(p["items"])
        elif e["type"] == "support_judged":
            for fid, v in p["verdicts"].items():
                if fid in item_of and item_of[fid] not in verdict:
                    verdict[item_of[fid]] = v["verdict"]
    out = {}
    for fid, (x, run, strat) in findings.items():
        item = item_of.get(fid)
        if item and verdict.get(item) == "supported":
            out.setdefault(item, (x, []))[1].append(run)
    return out, verdict


def matches_half(anchor, half, slack=2):
    return anchor["doc"].split("/")[-1] == half["doc"] and anchor["line_start"] - slack <= half["line"] <= anchor["line_end"] + slack


def score_nightshift(events, key):
    items, verdict = supported_findings(events)
    planted = json.load(open(key))["items"]
    found, wrong = set(), []
    for item, (x, runs) in items.items():
        hit = [pid for pid, h in planted.items() if any(matches_half(a, h["a"]) for a in x["anchors"]) and any(matches_half(a, h["b"]) for a in x["anchors"])]
        found.update(hit)
        if not hit:
            wrong.append({"item": item, "claim": x["claim"][:200], "anchors": [f"{a['doc']}:{a['line_start']}" for a in x["anchors"]]})
    return {"planted": len(planted), "found": len(found), "supported_items": len(items), "supported_not_planted": wrong,
            "missed": sorted(set(planted) - found), "unsupported_items": sum(1 for v in verdict.values() if v == "unsupported"),
            "unresolved_items": sum(1 for v in verdict.values() if v == "uncertain")}


def score_ipps(events, key):
    k = json.load(open(key))
    items, verdict = supported_findings(events)
    pages = {a.get("page") for x, _ in items.values() for a in x["anchors"] if a.get("page")}
    truth = {p for g in k["groups"] for p in g["pages"]} | {50393}
    groups = [g for g in k["groups"] if set(g["pages"]) & pages]
    return {"supported_pages": len(pages), "true_pages_found": len(pages & truth), "of_true_pages": len(truth),
            "groups": f"{len(groups)}/{len(k['groups'])}", "keyword_free": f"{sum(g['keyword_free'] for g in groups)}/{sum(g['keyword_free'] for g in k['groups'])}",
            "supported_pages_not_in_notice": sorted(pages - truth),
            "unsupported_items": sum(1 for v in verdict.values() if v == "unsupported"),
            "unresolved_items": sum(1 for v in verdict.values() if v == "uncertain")}


def summary(events):
    concl = next((e for e in events if e["type"] in ("concluded", "failed", "cancelled")), None)
    cost = sum(e["payload"]["usage"]["cost_usd"] for e in events if e["type"] in ("run_completed", "support_judged"))
    runs = [e["payload"]["strategy"]["family"] + ("/" + e["payload"]["strategy"]["lens"] if e["payload"]["strategy"].get("lens") else "")
            for e in events if e["type"] == "run_completed"]
    rules = [e["payload"]["rule"] for e in events if e["type"] == "decided"]
    return {"outcome": concl["payload"].get("phase") if concl else "in progress", "rules": rules, "runs": runs, "cost_usd": round(cost, 4),
            "seconds": round((concl or events[-1])["t"] - events[0]["t"], 1)}


def score_sample(events, key_path):
    """The demo record: supported conflicts against its key (two genuine, the rest hard negatives)."""
    key = json.load(open(key_path))
    loc = lambda s: (s.split(":")[0], int(s.split(":")[1]))
    near = lambda a, b: a[0] == b[0] and abs(a[1] - b[1]) <= 3
    items, _ = supported_findings(events)
    found, wrong = set(), []
    for item, (x, _runs) in items.items():
        pts = [(a["doc"], a["line_start"]) for a in x["anchors"]]
        hit = next((c["id"] for c in key["contradictions"] if all(any(near(p, loc(c[s])) for p in pts) for s in ("a", "b"))), None)
        if hit:
            found.add(hit)
        else:
            wrong.append(item)
    return {"genuine": len(key["contradictions"]), "found": len(found), "supported_not_genuine": wrong}


if __name__ == "__main__":
    kind, events_path, key = sys.argv[1:4]
    events = load(events_path)
    scorer = {"nightshift": score_nightshift, "ipps": score_ipps, "sample": score_sample}[kind]
    result = {"investigation": summary(events), "truth": scorer(events, key)}
    print(json.dumps(result, indent=1))
