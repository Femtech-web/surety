"""Measure support judges on real IPPS findings with known truth: can they separate true from verified-but-wrong findings?

Sample: findings from Experiment E's whole-record and window runs on the original IPPS record whose quotes exist.
Truth: a finding is correct when its location is one of the 33 pages CMS corrected (plus the adjudicated p. 50393).
Judges: Snap 1.3 (noul over the claim and its quotes) and Savant whole-record adjudication (the engine default).
Usage: uv run python eval/measure_support_judges.py <exp-e dir> <ipps record> <ipps key.json> <out.json>
"""
import glob
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.domain.models import Finding, Location, Quote  # noqa: E402
from surety.models.subq import RateLimiter, Savant, Snap  # noqa: E402
from surety.tasks.tasks import change_impact  # noqa: E402
from surety.verify.quotes import QuoteVerifier  # noqa: E402
from surety.verify.support import SnapJudge, WholeRecordJudge  # noqa: E402

E, RECORD, KEY, OUT = sys.argv[1:5]
key = json.load(open(KEY))
truth = {p for g in key["groups"] for p in g["pages"]} | {50393}
corpus = Corpus.load(RECORD, "ipps")
rule = next(d for d in corpus.documents if "rule" in d.path)
page_line = {}
for n in range(1, len(rule.lines) + 1):
    page_line.setdefault(rule.page_at(n), n)
verifier = QuoteVerifier(corpus)
change = open(os.path.join(os.path.dirname(RECORD), "change.md")).read()
task = change_impact(change)


def to_finding(raw, i, run):
    loc = raw.get("location") or {}
    page = loc.get("page")
    if not isinstance(page, int) or page not in page_line:
        return None
    quotes = []
    for e in raw.get("evidence") or []:
        p = e.get("page")
        if isinstance(p, int) and p in page_line and len(str(e.get("quote", ""))) >= 12:
            quotes.append(Quote(location=Location(doc=rule.path, line_start=page_line[p], line_end=page_line[p] + 80, page=p), text=e["quote"]))
    if not quotes:
        return None
    anchor = Location(doc=rule.path, line_start=page_line[page], line_end=page_line[page], page=page)
    return Finding(id=f"{run}-{i}", task="change_impact", claim=f"{raw.get('artifact', '')}: {raw.get('what_changes', '')}"[:400],
                   anchors=(anchor,), evidence=tuple(quotes), run_id=run)


pool = []
for f in sorted(glob.glob(f"{E}/orig/runs/subq-savant-1.4-full-*.json") + glob.glob(f"{E}/orig/runs/window-*.json")):
    if f.endswith(".log.json"):
        continue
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
sample = pos + neg[:max(len(pos), 20)]
print(f"sample: {len(pos)} correct, {len(sample) - len(pos)} wrong (unique pages)")

limiter = RateLimiter()
partial = OUT.replace(".json", ".raw.json")  # the raw judge outputs, kept as evidence
cache = json.load(open(partial)) if os.path.exists(partial) else {}
if "snap" not in cache:
    p, u = SnapJudge(Snap(limiter)).scores(task, sample)
    cache["snap"] = {"scores": p, "usage": u.model_dump()}
    json.dump(cache, open(partial, "w"))
if "savant" not in cache:
    verdicts, u = WholeRecordJudge(Savant(limiter)).judge(corpus, task, sample)
    cache["savant"] = {"verdicts": {k: v.verdict.value for k, v in verdicts.items()}, "usage": u.model_dump()}
    json.dump(cache, open(partial, "w"))
snap_usage, savant_usage = cache["snap"]["usage"], cache["savant"]["usage"]


def auc(scores, labels):
    p = [s for s, l in zip(scores, labels) if l]
    n = [s for s, l in zip(scores, labels) if not l]
    return sum((a > b) + 0.5 * (a == b) for a in p for b in n) / (len(p) * len(n)) if p and n else None


labels = [x.anchors[0].page in truth for x in sample]
snap_scores = [cache["snap"]["scores"].get(x.id, 0.5) for x in sample]
sav_scores = [{"supported": 1.0, "uncertain": 0.5, "unsupported": 0.0}[cache["savant"]["verdicts"].get(x.id, "uncertain")] for x in sample]


def confusion(scores, threshold):
    tp = sum(1 for s, l in zip(scores, labels) if s >= threshold and l)
    fp = sum(1 for s, l in zip(scores, labels) if s >= threshold and not l)
    return {"kept_correct": tp, "kept_wrong": fp, "dropped_correct": sum(labels) - tp, "dropped_wrong": len(labels) - sum(labels) - fp}


result = {"sample": {"correct": sum(labels), "wrong": len(labels) - sum(labels)},
          "snap": {"auc": auc(snap_scores, labels), "at_0.7": confusion(snap_scores, 0.7), "at_0.5": confusion(snap_scores, 0.5), "usage": snap_usage},
          "savant_whole_record": {"auc": auc(sav_scores, labels), "supported_only": confusion(sav_scores, 1.0), "usage": savant_usage,
                                  "verdicts": {k: list(cache["savant"]["verdicts"].values()).count(k) for k in ("supported", "unsupported", "uncertain")}}}
json.dump(result, open(OUT, "w"), indent=1)
print(json.dumps(result, indent=1))
