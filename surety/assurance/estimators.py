"""Population estimators over repeated investigations. Each investigation is a sample: the set of item keys it found.

These estimate how many items the methods used can detect. They are not completeness guarantees: an item that every
method is structurally unable to find is outside every estimate (see ASSUMPTIONS).
"""
from __future__ import annotations

import math
from collections import Counter

from ..domain.models import Estimate

ASSUMPTIONS = (
    "Closed population: the set of true items does not change while the investigation runs.",
    "Items are deduplicated by location; one item split across locations counts more than once.",
    "Only supported items are counted: quotes that exist and that establish the claim. Unsupported or unresolved findings never enter an estimate.",
    "Chao2 is a lower-bound estimator when items differ in how detectable they are; its interval is approximate and too narrow with few samples.",
    "Samples from one method share its blind spots, so no single method can certify; between-method estimates assume the methods detect items independently, and positive dependence still biases them low.",
    "A repeated failure to find something does not establish its absence: an item that every method used cannot see is outside every bound.",
)


def frequencies(samples: list[set]) -> tuple[int, Counter]:
    seen = Counter(x for s in samples for x in s)
    return len(seen), Counter(seen.values())


def chao2(samples: list[set]) -> Estimate:
    """Incidence-based richness (Chao 1987) with a log-normal 95% interval."""
    k = len(samples)
    observed, f = frequencies(samples)
    q1, q2 = f.get(1, 0), f.get(2, 0)
    a = (k - 1) / k if k else 0.0
    if q2 > 0:
        f0 = a * q1 * q1 / (2 * q2)
        r = q1 / q2
        var = q2 * (a / 2 * r ** 2 + a * a * r ** 3 + a * a / 4 * r ** 4)
    else:
        f0 = a * q1 * (q1 - 1) / 2
        var = (a * q1 * (q1 - 1) / 2 + a * a * q1 * (2 * q1 - 1) ** 2 / 4 - a * a * q1 ** 4 / (4 * f0)) if f0 > 0 else 0.0
    if f0 > 0 and var > 0:
        c = math.exp(1.96 * math.sqrt(math.log(1 + var / f0 ** 2)))
        lo, hi = observed + f0 / c, observed + f0 * c
    else:
        lo = hi = observed + f0
    return Estimate(method="chao2", observed=observed, estimate=round(observed + f0, 2), ci95=(round(lo, 2), round(hi, 2)),
                    remaining_upper=round(hi - observed, 2), detail={"samples": k, "q1": q1, "q2": q2})


def jackknife1(samples: list[set]) -> Estimate:
    k = len(samples)
    observed, f = frequencies(samples)
    q1 = f.get(1, 0)
    est = observed + q1 * (k - 1) / k if k else 0.0
    sd = math.sqrt(q1 * (k - 1) / k) * 1.0 if k else 0.0
    return Estimate(method="jackknife1", observed=observed, estimate=round(est, 2),
                    ci95=(round(max(observed, est - 1.96 * sd), 2), round(est + 1.96 * sd, 2)),
                    remaining_upper=round(est + 1.96 * sd - observed, 2), detail={"samples": k, "q1": q1})


def chapman(a: set, b: set, names: tuple[str, str] = ("a", "b")) -> Estimate:
    """Two-method (dual-system) estimate; meaningful only if the methods detect items independently."""
    n1, n2, m = len(a), len(b), len(a & b)
    est = (n1 + 1) * (n2 + 1) / (m + 1) - 1
    var = (n1 + 1) * (n2 + 1) * (n1 - m) * (n2 - m) / ((m + 1) ** 2 * (m + 2))
    union = len(a | b)
    hi = est + 1.96 * math.sqrt(var)
    return Estimate(method=f"chapman:{names[0]}x{names[1]}", observed=union, estimate=round(est, 2),
                    ci95=(round(max(union, est - 1.96 * math.sqrt(var)), 2), round(hi, 2)),
                    remaining_upper=round(max(0.0, hi - union), 2), detail={"n1": n1, "n2": n2, "overlap": m})


def jaccard(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if a | b else 1.0
