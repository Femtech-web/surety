"""Does the evidence establish the claim? A separate question from whether the quotes exist.

The default judge re-reads the whole corpus (a cached prefix) and rules on a list of candidate findings at once. This
is Savant used as an inventory checker, the mode in which it matched frontier search agents in our experiments.
"""
from __future__ import annotations

import json
from typing import Protocol

from pydantic import BaseModel, ValidationError

from ..corpus.corpus import Corpus
from ..domain.models import Finding, Location, Quote, Support, SupportCheck, Usage
from ..models.ports import LongContextModel
from ..tasks.tasks import SYSTEM, Task, extract_json, parse_location
from .quotes import QuoteVerifier

ADJUDICATE = """You are checking candidate findings from an investigation of the corpus above. For each candidate, decide
whether its quoted passages, read in context, establish the claim.

QUESTION THAT WAS INVESTIGATED:
{question}

WHAT "SUPPORTED" MEANS: {rule}

- "supported": the passages establish the claim.
- "unsupported": the passages exist but do not establish it (different subject, explained difference, no real dependency, wrong reading).
- "uncertain": the corpus does not settle it either way.

CANDIDATES:
{candidates}

Answer with one ```json block: {{"verdicts": [{{"id": "...", "verdict": "supported|unsupported|uncertain", "reason": "one sentence"}}]}},
one verdict per candidate id."""


class Verdict(BaseModel):
    id: str
    verdict: Support
    reason: str = ""


class Verdicts(BaseModel):
    verdicts: list[Verdict]


class SupportJudge(Protocol):
    name: str

    def judge(self, corpus: Corpus, task: Task, findings: list[Finding]) -> tuple[dict[str, SupportCheck], Usage]: ...


class WholeRecordJudge:
    name = "savant-whole-record-adjudication"
    calls_per_batch = 1

    def __init__(self, model: LongContextModel, batch: int = 40):
        self.model, self.batch = model, batch

    def judge(self, corpus: Corpus, task: Task, findings: list[Finding]) -> tuple[dict[str, SupportCheck], Usage]:
        out: dict[str, SupportCheck] = {}
        usage = Usage()
        prefix = corpus.render()
        for i in range(0, len(findings), self.batch):
            batch = findings[i:i + self.batch]
            listing = json.dumps([{"id": f.id, "claim": f.claim, "anchors": [a.label() for a in f.anchors],
                                   "evidence": [{"location": q.location.label(), "quote": q.text} for q in f.evidence]} for f in batch], indent=1)
            prompt = ADJUDICATE.format(question=task.question, rule=task.support_rule, candidates=listing)
            c = self.model.complete(SYSTEM, f"<corpus>\n{prefix}\n</corpus>\n\n{prompt}", cache_key=f"surety-{corpus.sha256[:16]}",
                                    effort="high", max_tokens=60_000)
            usage = usage + c.usage
            try:
                parsed = Verdicts.model_validate(extract_json(c.text) or {})
            except ValidationError:
                parsed = Verdicts(verdicts=[])
            got = {v.id: v for v in parsed.verdicts}
            for f in batch:
                v = got.get(f.id)
                out[f.id] = SupportCheck(verdict=v.verdict if v else Support.uncertain, method=self.name,
                                         reason=v.reason if v else "the judge returned no verdict for this finding")
        return out, usage


CHECKS = ("subject", "scope", "temporal", "numbers", "qualifications", "entailment")

AUDIT = """You are auditing candidate findings that another analyst drew from the corpus above. Findings like these are often
wrong in one specific way, so check each one on separate questions, using the whole corpus, before forming any view.

QUESTION THAT WAS INVESTIGATED:
{question}

WHAT A CORRECT FINDING MUST SHOW: {rule}

For each candidate, answer every check with "pass", "fail" or "unclear":
- subject: the passages and the claim concern the same specific entity, quantity or provision, not a similar one.
- scope: the claim applies to what the passages actually cover (the same programme, year, population, table or regime).
- temporal: the passages and the claim refer to the same period or version, and nothing in the corpus supersedes them.
- numbers: every figure in the claim matches the passages ("pass" when the claim states no figure).
- qualifications: no exception, condition, footnote or explanation elsewhere in the corpus removes the finding.
- entailment: read together, the passages establish the claim, not merely its topic.
`at_location` shows the text published at each location the finding names.

Then give the strongest counter-evidence: the one passage in the corpus that most undermines the finding, quoted verbatim
with its location, or null.

CANDIDATES:
{candidates}

Answer with one ```json block: {{"audits": [{{"id": "...", "subject": "pass|fail|unclear", "scope": "...", "temporal": "...",
"numbers": "...", "qualifications": "...", "entailment": "...", "counter": {{"location": "path:line", "quote": "..."}} or null,
"reason": "one sentence"}}]}}, one entry per candidate id."""

CHALLENGE = """You are a sceptical reviewer. Another analyst drew the candidate findings below from the corpus above, and your
job is to refute them. For each candidate, look for the strongest reason it is wrong: a different subject, a different
scope or period, a figure that does not match, an exception or explanation elsewhere in the corpus, or passages that only
share a topic with the claim. A finding "stands" only if your best attempt to refute it fails.

QUESTION THAT WAS INVESTIGATED:
{question}

WHAT A CORRECT FINDING MUST SHOW: {rule}

CANDIDATES:
{candidates}

Answer with one ```json block: {{"challenges": [{{"id": "...", "outcome": "stands|falls|unclear", "refutation": "one sentence",
"evidence": {{"location": "path:line", "quote": "..."}} or null}}]}}, one entry per candidate id."""


class Cited(BaseModel):
    location: str = ""
    quote: str = ""


class Audit(BaseModel):
    id: str
    subject: str = "unclear"
    scope: str = "unclear"
    temporal: str = "unclear"
    numbers: str = "unclear"
    qualifications: str = "unclear"
    entailment: str = "unclear"
    counter: Cited | None = None
    reason: str = ""


class Audits(BaseModel):
    audits: list[Audit]


class Challenge(BaseModel):
    id: str
    outcome: str = "unclear"
    refutation: str = ""
    evidence: Cited | None = None


class Challenges(BaseModel):
    challenges: list[Challenge]


def combine(audit: Audit | None, challenge: Challenge | None, counter_exists: bool) -> tuple[Support, float, dict]:
    """Deterministic rule over the separate checks. A refutation counts only when its passage exists in the corpus."""
    checks = {k: (getattr(audit, k) if audit else "unclear") for k in CHECKS}
    outcome = challenge.outcome if challenge else "unclear"
    refuted = outcome == "falls" and counter_exists
    passed = sum(v == "pass" for v in checks.values())
    score = (passed + (1.0 if outcome == "stands" else 0.5 if outcome == "unclear" else 0.0)) / (len(CHECKS) + 1)
    if passed == len(CHECKS) and outcome == "stands":
        verdict = Support.supported
    elif checks["entailment"] == "fail" or checks["subject"] == "fail" or refuted or list(checks.values()).count("fail") >= 2:
        verdict = Support.unsupported
    else:
        verdict = Support.uncertain
    return verdict, round(score, 4), {"checks": checks, "challenge": outcome, "refutation_verified": refuted}


class AdversarialJudge:
    """Separates the questions a single "does this support it?" conflates, and asks a second, sceptical reading to refute
    each finding. Deterministic code verifies every passage either reading cites and combines the answers."""

    name = "savant-structured-adversarial"
    calls_per_batch = 2

    def __init__(self, model: LongContextModel, batch: int = 50, context_lines: int = 3):
        self.model, self.batch, self.context = model, batch, context_lines

    def _listing(self, corpus: Corpus, batch: list[Finding]) -> str:
        def at(loc: Location) -> str:
            doc = corpus.doc(loc.doc)
            a, b = max(1, loc.line_start - self.context), min(len(doc.lines), loc.line_end + self.context)
            return "\n".join(doc.lines[a - 1:b])[:1500]
        return json.dumps([{"id": f.id, "claim": f.claim, "at_location": {a.label(): at(a) for a in f.anchors},
                            "evidence": [{"location": q.location.label(), "quote": q.text} for q in f.evidence]} for f in batch], indent=1)

    def assess(self, corpus: Corpus, task: Task, findings: list[Finding]) -> tuple[dict[str, dict], Usage]:
        """Every finding's verdict, score and per-check detail, with the usage of both readings."""
        usage, out = Usage(), {}
        verifier = QuoteVerifier(corpus)
        prefix = corpus.render()
        for i in range(0, len(findings), self.batch):
            batch = findings[i:i + self.batch]
            listing = self._listing(corpus, batch)
            replies = []
            for template, schema, key in ((AUDIT, Audits, "audits"), (CHALLENGE, Challenges, "challenges")):
                prompt = template.format(question=task.question, rule=task.support_rule, candidates=listing)
                c = self.model.complete(SYSTEM, f"<corpus>\n{prefix}\n</corpus>\n\n{prompt}", cache_key=f"surety-{corpus.sha256[:16]}",
                                        effort="high", max_tokens=60_000)
                usage = usage + c.usage
                try:
                    parsed = schema.model_validate(extract_json(c.text) or {})
                except ValidationError:
                    parsed = schema.model_validate({key: []})
                replies.append({x.id: x for x in getattr(parsed, key)})
            audits, challenges = replies
            for f in batch:
                ch = challenges.get(f.id)
                cited = (ch.evidence if ch else None) or (audits[f.id].counter if f.id in audits else None)
                loc = parse_location(corpus, cited.location) if cited and cited.quote else None
                exists = bool(loc) and verifier.check(Quote(location=loc, text=cited.quote)).status.value != "missing"
                verdict, score, detail = combine(audits.get(f.id), ch, exists)
                reason = (ch.refutation if ch and ch.outcome == "falls" else audits[f.id].reason if f.id in audits else "") or \
                    "the judge returned no assessment for this finding"
                out[f.id] = {"verdict": verdict, "score": score, "reason": reason, **detail}
        return out, usage

    def judge(self, corpus: Corpus, task: Task, findings: list[Finding]) -> tuple[dict[str, SupportCheck], Usage]:
        assessed, usage = self.assess(corpus, task, findings)
        return {fid: SupportCheck(verdict=a["verdict"], method=self.name, reason=a["reason"], score=a["score"],
                                  checks=a["checks"], challenge=a["challenge"]) for fid, a in assessed.items()}, usage


class SnapJudge:
    """Snap rules on each finding from its claim and quotes alone (no corpus), as a bounded yes/no decision.

    Probabilities between the thresholds are `uncertain`: Snap is never asked to decide what it cannot see.
    """

    name = "snap-bounded-support"

    def __init__(self, model, supported_at: float = 0.7, unsupported_at: float = 0.3, batch: int = 200):
        self.model, self.hi, self.lo, self.batch = model, supported_at, unsupported_at, batch

    def scores(self, task: Task, findings: list[Finding]) -> tuple[dict[str, float], Usage]:
        out: dict[str, float] = {}
        usage = Usage()
        for i in range(0, len(findings), self.batch):
            batch = findings[i:i + self.batch]
            state = f"QUESTION THAT WAS INVESTIGATED:\n{task.question}\n\nWHAT SUPPORTED MEANS: {task.support_rule}\n\nCANDIDATES:\n" + "\n".join(
                f"[{f.id}] {f.claim}\n" + "\n".join(f"   {q.location.label()}: {q.text[:500]}" for q in f.evidence) for f in batch)
            questions = {f.id: {"type": "noul", "instructions": f"Do the quoted passages of [{f.id}] establish its claim?",
                                "criteria": {"true": "The passages establish the claim", "false": "They do not establish it"}} for f in batch}
            answers, u = self.model.decide(state, questions)
            usage = usage + u
            out.update({f.id: (answers.get(f.id) or {}).get("noul", 0.5) for f in batch})
        return out, usage

    def judge(self, corpus: Corpus, task: Task, findings: list[Finding]) -> tuple[dict[str, SupportCheck], Usage]:
        p, usage = self.scores(task, findings)
        verdict = lambda x: Support.supported if x >= self.hi else Support.unsupported if x <= self.lo else Support.uncertain
        return {f.id: SupportCheck(verdict=verdict(p[f.id]), method=self.name, reason=f"Snap probability {p[f.id]:.2f}") for f in findings}, usage
