"""Regression: policy v2.0 retired every lens once the "wide" lens added nothing.

Recorded on the Nightshift holdout (live run 20261217-093719-39215a): after whole, whole, lens/wide (nothing new),
expand (nothing new), whole (nothing new), v2.0 refused with $0.99 of budget left and the "gaps", "back" and "front"
lenses untried. It had found 29 of 30 planted contradictions; the missing one sits in the far-distance bucket, which
is what the positional and gap lenses target. v2.1 retires lenses one by one.
"""
from surety.assurance.policy import RunStats, State, assess, decide
from surety.domain.models import Action, Family, Strategy

KNOWN = frozenset(range(29))


def run(strategy: Strategy, found: frozenset, new: int) -> RunStats:
    return RunStats(strategy=strategy, supported=found, new_supported=new, quotes_total=56, quotes_verified=52,
                    findings_verified=26, findings_supported=26, cost_usd=0.04)


def test_an_unproductive_lens_does_not_retire_the_other_lenses():
    st = State(budget_usd=1.5, spent_usd=0.51)
    st.runs = [run(Strategy(family=Family.whole), frozenset(range(26)), 26),
               run(Strategy(family=Family.whole), KNOWN, 3),
               run(Strategy(family=Family.lens, lens="wide"), frozenset(range(24)), 0),
               run(Strategy(family=Family.expand), frozenset(), 0),
               run(Strategy(family=Family.whole), frozenset(range(23)), 0)]
    st.assessments.append(assess(st))
    d = decide(st, "contradictions", {"lens/gaps": 0.06, "lens/back": 0.06, "lens/front": 0.06, "whole": 0.06, "expand": 0.06})
    assert d.action == Action.run
    assert d.strategy == Strategy(family=Family.lens, lens="gaps")
    assert "lens/wide retired" in d.explanation
