"""Does the evidence establish the claim? A separate question from whether the quotes exist.

The default judge re-reads the whole corpus (a cached prefix) and rules on a list of candidate findings at once. This
is Savant used as an inventory checker, the mode in which it matched frontier search agents in our experiments.
"""
from __future__ import annotations

import json
from typing import Protocol

from pydantic import BaseModel, ValidationError

from ..corpus.corpus import Corpus
from ..domain.models import Finding, Support, SupportCheck, Usage
from ..models.ports import LongContextModel
from ..tasks.tasks import SYSTEM, Task, extract_json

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
