"""Measure the structured adversarial judge against the original whole-record judge, on a development split and an
untouched test split of IPPS findings with known truth.

  dev:  the 43 findings from Experiment E used for the original measurement (same construction and seed).
  test: evidence-verified findings from the two live IPPS investigations (eval/data/live), one per page. None of these
        findings was used while designing the judge, which was run once on them. Results are also reported for the
        stricter subset on pages that do not appear in dev.
Truth: a finding is correct when its location is one of the 33 pages CMS corrected (plus the adjudicated p. 50393).

  uv run python eval/measure_judges_v2.py eval/data/exp-e/ipps-orig corpora/ipps-fy2027/record eval/keys/ipps-fy2027/key.json <out.json> [--dry]
"""
import glob
import json
import os
import random
import sys
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.domain.models import Finding, Location, Quote  # noqa: E402
from surety.models.subq import RateLimiter, Savant  # noqa: E402
from surety.tasks.tasks import change_impact  # noqa: E402
from surety.verify.quotes import QuoteVerifier  # noqa: E402
from surety.verify.support import AdversarialJudge, WholeRecordJudge  # noqa: E402

E, RECORD, KEY, OUT = sys.argv[1:5]
key = json.load(open(KEY))
truth = {p for g in key["groups"] for p in g["pages"]} | {50393}
corpus = Corpus.load(RECORD, "ipps")
rule = next(d for d in corpus.documents if "rule" in d.path)
page_line = {}
for n in range(1, len(rule.lines) + 1):
    page_line.setdefault(rule.page_at(n), n)
verifier = QuoteVerifier(corpus)
task = change_impact(open(os.path.join(os.path.dirname(RECORD), "change.md")).read())


def dev_split() -> list[Finding]:
    """Exactly the sample of eval/measure_support_judges.py."""
    def to_finding(raw, i, run):
        loc = raw.get("location") or {}
        page = loc.get("page")
        if not isinstance(page, int) or page not in page_line:
            return None
        quotes = [Quote(location=Location(doc=rule.path, line_start=page_line[e["page"]], line_end=page_line[e["page"]] + 80, page=e["page"]),
                        text=e["quote"]) for e in raw.get("evidence") or []
                  if isinstance(e.get("page"), int) and e["page"] in page_line and len(str(e.get("quote", ""))) >= 12]
        if not quotes:
            return None
        anchor = Location(doc=rule.path, line_start=page_line[page], line_end=page_line[page], page=page)
        return Finding(id=f"{run}-{i}", task="change_impact", claim=f"{raw.get('artifact', '')}: {raw.get('what_changes', '')}"[:400],
                       anchors=(anchor,), evidence=tuple(quotes), run_id=run)
    pool = []
    # the eight reads of the original measurement; full-1 and full-2 were later reruns it did not use
    for f in [f"{E}/subq-savant-1.4-full-{n}.json" for n in range(3, 9)] + [f"{E}/window-{n}.json" for n in (1, 2)]:
        run = os.path.basename(f).replace(".json", "")
        for i, raw in enumerate(json.load(open(f)).get("affected") or []):
            x = to_finding(raw, i, run)
            if x and any(verifier.check(q).status.value != "missing" for q in x.evidence):
                pool.append(x)
    seen, uniq = set(), []
    for x in pool:
        if x.anchors[0].page not in seen:
            seen.add(x.anchors[0].page)
            uniq.append(x)
    pos = [x for x in uniq if x.anchors[0].page in truth]
    neg = [x for x in uniq if x.anchors[0].page not in truth]
    random.Random(5).shuffle(neg)
    return pos + neg[:max(len(pos), 20)]


def test_split(exclude_pages: set[int]) -> list[Finding]:
    """Evidence-verified findings of the live IPPS receipts, one per page not used in dev."""
    out, seen = [], set(exclude_pages)
    for path in sorted(glob.glob("eval/data/live/ipps-policy-*/events.jsonl")):
        events = [json.loads(line) for line in open(path)]
        verified = {fid for e in events if e["type"] == "evidence_checked" for fid in e["payload"]["items"]}
        for e in events:
            if e["type"] != "run_completed":
                continue
            for raw in e["payload"]["findings"]:
                f = Finding.model_validate(raw)
                page = f.anchors[0].page
                if f.id in verified and page is not None and page not in seen:
                    seen.add(page)
                    out.append(f)
    return out


def metrics(findings, assessed, score_of, supported_if):
    labels = [x.anchors[0].page in truth for x in findings]
    scores = [score_of(assessed[x.id]) for x in findings]
    kept = [supported_if(assessed[x.id]) for x in findings]
    pos = [s for s, l in zip(scores, labels) if l]
    neg = [s for s, l in zip(scores, labels) if not l]
    auc = sum((a > b) + 0.5 * (a == b) for a in pos for b in neg) / (len(pos) * len(neg)) if pos and neg else None
    tp = sum(k and l for k, l in zip(kept, labels))
    fp = sum(k and not l for k, l in zip(kept, labels))
    return {"auc": round(auc, 3) if auc is not None else None, "kept_correct": tp, "kept_wrong": fp,
            "precision": round(tp / (tp + fp), 3) if tp + fp else None, "recall": round(tp / sum(labels), 3) if sum(labels) else None,
            "wrong_rejected": round(1 - fp / (len(labels) - sum(labels)), 3) if len(labels) > sum(labels) else None}


if "--dry" in sys.argv:
    d = dev_split()
    t = test_split(set())
    strict = [x for x in t if x.anchors[0].page not in {y.anchors[0].page for y in d}]
    for name, s in (("dev", d), ("test", t), ("test, pages not in dev", strict)):
        print(name, len(s), "correct", sum(x.anchors[0].page in truth for x in s))
    sys.exit(0)

partial = OUT.replace(".json", ".raw.json")  # the raw judge outputs, kept as evidence
cache = json.load(open(partial)) if os.path.exists(partial) else {}
splits = {"dev": dev_split()}
splits["test"] = test_split(set())
dev_pages = {x.anchors[0].page for x in splits["dev"]}
limiter = RateLimiter()


def run(job):
    split, judge = job
    name = f"{split}/{judge}"
    if name in cache:
        return
    findings = splits[split]
    model = Savant(limiter)
    t0 = time.time()
    if judge == "whole_record":
        verdicts, usage = WholeRecordJudge(model, batch=60).judge(corpus, task, findings)
        assessed = {k: {"verdict": v.verdict.value} for k, v in verdicts.items()}
    else:
        raw, usage = AdversarialJudge(model, batch=60).assess(corpus, task, findings)
        assessed = {k: {**v, "verdict": v["verdict"].value} for k, v in raw.items()}
    cache[name] = {"assessed": assessed, "usage": usage.model_dump(), "wall_seconds": round(time.time() - t0, 1)}
    json.dump(cache, open(partial, "w"))


jobs = [("dev", "adversarial"), ("test", "adversarial"), ("test", "whole_record")]
with ThreadPoolExecutor(2) as pool:
    list(pool.map(run, jobs))

old_dev = json.load(open(os.path.join(os.path.dirname(OUT), "support-judges-ipps.raw.json")))["savant"]["verdicts"] \
    if os.path.exists(os.path.join(os.path.dirname(OUT), "support-judges-ipps.raw.json")) else None
grade = {"supported": 1.0, "uncertain": 0.5, "unsupported": 0.0}
result = {"truth": "page among the 33 CMS corrected (plus p. 50393)", "splits": {}}
splits["test_new_pages"] = [x for x in splits["test"] if x.anchors[0].page not in dev_pages]
for split, findings in splits.items():
    src = "test" if split == "test_new_pages" else split
    labels = [x.anchors[0].page in truth for x in findings]
    r = {"size": {"correct": sum(labels), "wrong": len(labels) - sum(labels)}, "judges": {}}
    new = cache.get(f"{src}/adversarial")
    if new:
        a = new["assessed"]
        r["judges"]["structured_adversarial"] = {
            **metrics(findings, a, lambda x: x["score"], lambda x: x["verdict"] == "supported"),
            "uncertain": sum(x["verdict"] == "uncertain" for x in a.values()), "usage": new["usage"], "wall_seconds": new["wall_seconds"]}
        r["judges"]["structured_checks_only"] = metrics(
            findings, a, lambda x: sum(v == "pass" for v in x["checks"].values()) / 6, lambda x: all(v == "pass" for v in x["checks"].values()))
        r["judges"]["sceptical_reading_only"] = metrics(
            findings, a, lambda x: {"stands": 1.0, "unclear": 0.5, "falls": 0.0}[x["challenge"] if x["challenge"] in ("stands", "falls") else "unclear"],
            lambda x: x["challenge"] == "stands")
    old = cache.get(f"{src}/whole_record")
    old_verdicts = {k: v["verdict"] for k, v in old["assessed"].items()} if old else (old_dev if split == "dev" else None)
    if old_verdicts:
        o = {k: {"verdict": v} for k, v in old_verdicts.items()}
        r["judges"]["whole_record_original"] = {**metrics(findings, o, lambda x: grade[x["verdict"]], lambda x: x["verdict"] == "supported"),
                                                **({"usage": old["usage"], "wall_seconds": old["wall_seconds"]} if old else {"source": "original measurement"})}
    result["splits"][split] = r
json.dump(result, open(OUT, "w"), indent=1)
print(json.dumps({s: {"size": v["size"], **{j: {k: m.get(k) for k in ("auc", "precision", "recall", "wrong_rejected")} for j, m in v["judges"].items()}}
                  for s, v in result["splits"].items()}, indent=1))
