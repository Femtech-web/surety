"""Typed records exchanged between stages. Pure data: no I/O, no model calls."""
from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Frozen(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class Location(Frozen):
    doc: str
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)
    page: int | None = None

    def near(self, other: "Location", tolerance: int) -> bool:
        return self.doc == other.doc and abs(self.line_start - other.line_start) <= tolerance

    def label(self) -> str:
        span = f"{self.line_start}" if self.line_start == self.line_end else f"{self.line_start}-{self.line_end}"
        return f"{self.doc}:{span}" + (f" (p. {self.page})" if self.page else "")


class Quote(Frozen):
    location: Location
    text: str


class QuoteStatus(str, Enum):
    exact = "exact"            # verbatim at the cited lines
    normalized = "normalized"  # verbatim after whitespace and quote-mark normalisation, at the cited lines
    elsewhere = "elsewhere"    # verbatim, but not where cited
    missing = "missing"        # not in the document


class QuoteCheck(Frozen):
    status: QuoteStatus
    cited: Location
    found: Location | None = None

    @property
    def verified(self) -> bool:
        return self.status in (QuoteStatus.exact, QuoteStatus.normalized)


class Support(str, Enum):
    supported = "supported"
    unsupported = "unsupported"
    uncertain = "uncertain"


class SupportCheck(Frozen):
    verdict: Support
    method: str
    reason: str = ""
    score: float | None = None                 # graded support, 0 to 1, when the judge gives one
    checks: dict[str, str] | None = None       # subject, scope, temporal, numbers, qualifications, entailment
    challenge: str | None = None               # the sceptical reading's outcome: stands, falls or unclear


class FindingStatus(str, Enum):
    proposed = "proposed"
    evidence_failed = "evidence_failed"   # a quote does not exist where cited
    evidence_verified = "evidence_verified"
    supported = "supported"               # quotes exist and support the claim
    unsupported = "unsupported"           # quotes exist but do not establish the claim
    unresolved = "unresolved"             # neither established nor refuted


class Finding(Frozen):
    id: str
    task: str
    claim: str
    anchors: tuple[Location, ...]
    evidence: tuple[Quote, ...]
    run_id: str
    detail: dict = Field(default_factory=dict)


class AssessedFinding(Frozen):
    finding: Finding
    item: str                              # deduplicated item this finding belongs to
    quote_checks: tuple[QuoteCheck, ...]
    support: SupportCheck | None = None
    status: FindingStatus


class Family(str, Enum):
    whole = "whole"          # Savant over the entire record
    lens = "lens"            # Savant over the entire record, attention redirected
    expand = "expand"        # Savant over the entire record, from what is already known
    window = "window"        # Savant over consecutive bounded windows
    retrieval = "retrieval"  # Savant over keyword-retrieved excerpts
    agent = "agent"          # an external search agent (escalation)


class Strategy(Frozen):
    family: Family
    lens: str | None = None
    params: dict = Field(default_factory=dict)

    @property
    def name(self) -> str:
        return self.family.value + (f"/{self.lens}" if self.lens else "")


class Usage(Frozen):
    input_tokens: int = 0
    cached_tokens: int = 0
    output_tokens: int = 0
    cost_usd: float = 0.0
    seconds: float = 0.0
    calls: int = 0
    estimated_usd: float = 0.0   # part of cost_usd that is estimated: failed attempts the provider may still have billed

    def __add__(self, other: "Usage") -> "Usage":
        return Usage(**{k: getattr(self, k) + getattr(other, k) for k in Usage.model_fields})


class RunRecord(Frozen):
    id: str
    seq: int
    strategy: Strategy
    usage: Usage
    findings: tuple[str, ...]
    error: str | None = None


class Action(str, Enum):
    run = "run"
    certify = "certify"
    refuse = "refuse"
    escalate = "escalate"


class Decision(Frozen):
    action: Action
    rule: str
    explanation: str
    strategy: Strategy | None = None


class Estimate(Frozen):
    method: str
    observed: int
    estimate: float
    ci95: tuple[float, float]
    remaining_upper: float
    detail: dict = Field(default_factory=dict)


class Assessment(Frozen):
    supported_items: int
    estimates: tuple[Estimate, ...]
    families: dict[str, int]
    evidence_validity: float
    support_rate: float
    reasons: tuple[str, ...]
    certifiable: bool


class Phase(str, Enum):
    created = "created"
    investigating = "investigating"
    certified = "certified"
    refused = "refused"
    escalated = "escalated"
    cancelled = "cancelled"
    failed = "failed"

    @property
    def terminal(self) -> bool:
        return self in (Phase.certified, Phase.refused, Phase.escalated, Phase.cancelled)


TaskKind = Literal["contradictions", "change_impact"]
