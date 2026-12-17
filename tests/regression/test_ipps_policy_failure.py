"""Regression: the adaptive policy observed in Experiment E (2026-12-17) never left whole-record reads on IPPS.

Recorded behaviour: on both IPPS records the agent ran 8 whole-record reads, its estimate rose from about 30 to
74-109 supported items against 33 true pages, it never tried a complementary method, and only an operator stopped it.
Cause: v1 chose "repeat whole reads" whenever reads were unstable, and unstable reads stay unstable.
"""
import random

from surety.assurance.estimators import chao2
from surety.assurance.policy import RunStats, State, Thresholds, assess, decide
from surety.domain.models import Action, Family, Strategy

WHOLE = Strategy(family=Family.whole)


def ipps_like_samples(n: int, seed: int = 7) -> list[frozenset]:
    """Each read finds ~12 of a large pool with little overlap, as the IPPS whole-record reads did."""
    rng = random.Random(seed)
    return [frozenset(rng.sample(range(60), 12)) for _ in range(n)]


def v1_next(samples: list[set]) -> str:
    """The original rule (assure_agent v1): if reads are unstable, read the whole record again."""
    c = chao2(samples) if len(samples) >= 2 else None
    unstable = c is not None and c.detail["q1"] > max(2, 0.25 * c.observed)
    return "whole" if unstable else "lens"


def state_from(samples: list[frozenset], budget: float = 5.0) -> State:
    st, seen = State(budget_usd=budget), set()
    for s in samples:
        st.runs.append(RunStats(strategy=WHOLE, supported=s, new_supported=len(s - seen), quotes_total=30, quotes_verified=27,
                                findings_verified=14, findings_supported=12, cost_usd=0.04))
        seen |= s
        st.assessments.append(assess(st))
    st.spent_usd = 0.04 * len(samples)
    return st


def test_v1_policy_loops_on_the_ipps_signature():
    samples = [set(s) for s in ipps_like_samples(8)]
    assert all(v1_next(samples[:k]) == "whole" for k in range(2, 9))


def test_v2_policy_switches_method_instead_of_repeating():
    costs = {"whole": 0.04, "window": 0.30, "expand": 0.05, "lens/gaps": 0.05, "lens/wide": 0.05}
    for k in range(2, 9):
        st = state_from(ipps_like_samples(k))
        d = decide(st, "change_impact", costs)
        assert d.action == Action.run
        assert d.strategy.family != Family.whole, f"after {k} unstable whole reads v2 still chose another whole read"


def test_v2_never_exceeds_the_whole_read_cap_even_when_reads_keep_adding():
    rng = random.Random(1)
    samples = [frozenset(range(i * 10, i * 10 + 10)) | frozenset(rng.sample(range(500), 3)) for i in range(Thresholds().whole_cap)]
    st = state_from(samples)
    d = decide(st, "contradictions", {"whole": 0.04})
    assert not (d.action == Action.run and d.strategy.family == Family.whole)


def test_v2_refuses_rather_than_certifying_on_the_ipps_signature_when_nothing_else_is_affordable():
    st = state_from(ipps_like_samples(4), budget=0.2)
    d = decide(st, "change_impact", {"whole": 0.04, "window": 0.30, "expand": 0.5, "lens/gaps": 0.5, "lens/wide": 0.5})
    assert d.action == Action.refuse
    assert "method" in d.explanation
