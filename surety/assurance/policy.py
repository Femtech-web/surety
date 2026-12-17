"""The assurance policy: when may an investigation conclude, and what should it do next?

Both functions are pure. Given the same recorded state they return the same decision, so every decision in a receipt
can be recomputed by anyone. Each decision names the rule that produced it.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..domain.models import Action, Assessment, Decision, Estimate, Family, Strategy
from .estimators import chao2, chapman, jaccard

POLICY_VERSION = "2.1"


@dataclass(frozen=True)
class Thresholds:
    tolerance: float = 0.10          # remaining-items bound, as a share of the estimate
    min_families: int = 2            # methods that must independently contribute supported items
    min_validity: float = 0.90       # share of cited quotes that exist in the corpus
    min_support_rate: float = 0.60   # share of evidence-verified findings that are semantically supported
    max_unresolved_share: float = 0.10
    whole_cap: int = 4               # repeated whole-record reads before the family must prove itself
    diminishing: float = 0.10        # a run adding fewer new items than this share of what is known adds little
    rising: float = 0.20             # an estimate growing this much between assessments is not converging
    unstable_jaccard: float = 0.30   # consecutive runs of one family overlapping less than this are sampling, not converging


@dataclass(frozen=True)
class RunStats:
    """What one strategy run contributed, measured on supported items only."""
    strategy: Strategy
    supported: frozenset
    new_supported: int
    quotes_total: int
    quotes_verified: int
    findings_verified: int
    findings_supported: int
    cost_usd: float


@dataclass
class State:
    runs: list[RunStats] = field(default_factory=list)
    assessments: list[Assessment] = field(default_factory=list)
    unresolved: int = 0
    spent_usd: float = 0.0
    budget_usd: float = 1.0
    escalation_available: bool = False


def assess(state: State, th: Thresholds = Thresholds()) -> Assessment:
    samples = [r.supported for r in state.runs]
    union = frozenset().union(*samples) if samples else frozenset()
    families: dict[str, set] = {}
    for r in state.runs:
        families.setdefault(r.strategy.family.value, set()).update(r.supported)
    estimates: list[Estimate] = []
    reasons: list[str] = []
    if len(samples) >= 2:
        estimates.append(chao2(samples))
    live = {f: s for f, s in families.items() if s}
    names = sorted(live)
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            estimates.append(chapman(live[names[i]], live[names[j]], (names[i], names[j])))
    q_tot = sum(r.quotes_total for r in state.runs)
    validity = sum(r.quotes_verified for r in state.runs) / q_tot if q_tot else 0.0
    f_ver = sum(r.findings_verified for r in state.runs)
    support = sum(r.findings_supported for r in state.runs) / f_ver if f_ver else 0.0
    if not union:
        reasons.append("no supported findings yet")
    if len(live) < th.min_families:
        reasons.append(f"{len(live)} method(s) contributed supported findings; {th.min_families} are required so that one method's blind spots cannot pass for completeness")
    if len(samples) < 2:
        reasons.append("at least two investigations are needed before anything can be estimated")
    for e in estimates:
        allowed = max(1.0, th.tolerance * e.estimate)
        if e.remaining_upper > allowed:
            reasons.append(f"{e.method}: up to {e.remaining_upper:.1f} items may remain unfound (allowed {allowed:.1f})")
    if q_tot and validity < th.min_validity:
        reasons.append(f"only {validity:.0%} of cited quotes exist in the corpus (need {th.min_validity:.0%})")
    if f_ver and support < th.min_support_rate:
        reasons.append(f"only {support:.0%} of evidence-verified findings are supported (need {th.min_support_rate:.0%})")
    if union and state.unresolved > max(1, th.max_unresolved_share * len(union)):
        reasons.append(f"{state.unresolved} findings remain unresolved")
    return Assessment(supported_items=len(union), estimates=tuple(estimates), families={f: len(s) for f, s in families.items()},
                      evidence_validity=round(validity, 3), support_rate=round(support, 3), reasons=tuple(reasons), certifiable=not reasons)


def method_key(s: Strategy) -> str:
    """The unit of retirement. Each lens reads differently, so one unproductive lens does not silence the others.
    Certification still groups methods by family: lenses are all whole-record reads and not independent of each other."""
    return s.name if s.family == Family.lens else s.family.value


def method_status(state: State, key: str, th: Thresholds) -> tuple[bool, str]:
    """Is a method still worth running? Returns (retired, why)."""
    runs = [r for r in state.runs if method_key(r.strategy) == key]
    if not runs:
        return False, ""
    family = runs[-1].strategy.family
    known_before = len(frozenset().union(*[r.supported for r in state.runs[:-1]])) if len(state.runs) > 1 else 0
    last = runs[-1]
    if last.findings_verified and last.findings_supported / last.findings_verified < th.min_support_rate:
        return True, f"its findings were mostly unsupported ({last.findings_supported}/{last.findings_verified})"
    if last.quotes_total and last.quotes_verified / last.quotes_total < th.min_validity - 0.15:
        return True, f"its quotes mostly failed verification ({last.quotes_verified}/{last.quotes_total})"
    if family in (Family.whole, Family.window) and len(runs) >= 2:
        j = jaccard(set(runs[-1].supported), set(runs[-2].supported))
        a = state.assessments
        rising = len(a) >= 2 and a[-1].estimates and a[-2].estimates and \
            a[-1].estimates[0].estimate > (1 + th.rising) * a[-2].estimates[0].estimate
        if len(runs) >= 3 and j < th.unstable_jaccard and rising:
            return True, f"repeated runs disagree (overlap {j:.2f}) and the estimate keeps rising: more of the same is sampling, not converging"
    if len(runs) >= 2 and last.new_supported < max(1, th.diminishing * known_before):
        return True, f"diminishing returns: the last run added {last.new_supported} new supported item(s)"
    if family == Family.whole and len(runs) >= th.whole_cap:
        return True, f"reached the cap of {th.whole_cap} repeated whole-record reads"
    if family not in (Family.whole, Family.window) and last.new_supported == 0:
        return True, "it added nothing new"
    return False, ""


PREFERENCES = {
    # Distant evidence: whole-record methods first; windows cannot hold both halves of a far-apart pair.
    "contradictions": [Strategy(family=Family.lens, lens="wide"), Strategy(family=Family.lens, lens="gaps"),
                       Strategy(family=Family.lens, lens="back"), Strategy(family=Family.lens, lens="front"),
                       Strategy(family=Family.expand)],
    # Locally decidable items: a bounded-window sweep is a structurally different method and covers the record evenly.
    "change_impact": [Strategy(family=Family.window), Strategy(family=Family.expand), Strategy(family=Family.lens, lens="gaps"),
                      Strategy(family=Family.lens, lens="wide")],
}


def decide(state: State, task_kind: str, costs: dict[str, float], th: Thresholds = Thresholds()) -> Decision:
    """costs: projected cost of the next run of each strategy name."""
    a = state.assessments[-1] if state.assessments else assess(state, th)
    remaining = state.budget_usd - state.spent_usd
    if a.certifiable:
        return Decision(action=Action.certify, rule="P1-certify", explanation="Every assurance condition holds.")
    whole_runs = sum(1 for r in state.runs if r.strategy.family == Family.whole)
    candidates: list[tuple[Strategy, str]] = []
    if whole_runs < 2:
        candidates.append((Strategy(family=Family.whole), "P2-replicate: an estimate needs at least two independent whole-record investigations"))
    retired = {}
    for key in {method_key(r.strategy) for r in state.runs}:
        r, why = method_status(state, key, th)
        if r:
            retired[key] = why
    tried = {r.strategy.name for r in state.runs}
    for s in PREFERENCES.get(task_kind, []):
        if method_key(s) in retired or (s.family not in (Family.whole, Family.window) and s.name in tried):
            continue
        if s.family == Family.window and any(r.strategy.family == Family.window for r in state.runs):
            continue
        candidates.append((s, f"P3-complement: {s.name} differs from what has been tried"
                              + (f" ({'; '.join(f'{k} retired: {v}' for k, v in sorted(retired.items()))})" if retired else "")))
    if "whole" not in retired and whole_runs >= 2 and whole_runs < th.whole_cap:
        candidates.append((Strategy(family=Family.whole), "P4-resample: whole-record reads are still adding supported items"))
    for s, why in candidates:
        if costs.get(s.name, 0.0) <= remaining:
            rule, _, text = why.partition(": ")
            return Decision(action=Action.run, rule=rule, explanation=text, strategy=s)
    open_reasons = "; ".join(a.reasons) or "no reason recorded"
    if candidates:
        s = min((s for s, _ in candidates), key=lambda s: costs.get(s.name, 0.0))
        blocker = (f"the cheapest next step, {s.name}, is projected at up to ${costs.get(s.name, 0.0):.4f}, "
                   f"more than the ${max(remaining, 0.0):.4f} of budget left")
    else:
        blocker = "every method that could add evidence has been tried or retired" + \
            (f" ({'; '.join(f'{k}: {v}' for k, v in sorted(retired.items()))})" if retired else "")
    if state.escalation_available:
        return Decision(action=Action.escalate, rule="P5-escalate",
                        explanation=f"No affordable method is left that could close the gap ({blocker}). Still unmet: {open_reasons}")
    return Decision(action=Action.refuse, rule="P6-refuse",
                    explanation=f"Coverage cannot be shown with the methods and budget available ({blocker}). Still unmet: {open_reasons}")
