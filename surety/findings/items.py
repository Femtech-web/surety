"""Deduplication: findings from different runs that point at the same locations are one item. Deterministic."""
from __future__ import annotations

from dataclasses import dataclass, field

from ..domain.models import Finding, Location


def _same(a: Location, b: Location, tolerance: int) -> bool:
    if a.doc != b.doc:
        return False
    if a.page is not None and b.page is not None:
        return a.page == b.page
    return abs(a.line_start - b.line_start) <= tolerance


@dataclass
class ItemRegistry:
    tolerance: int
    items: dict[str, tuple[Location, ...]] = field(default_factory=dict)

    def assign(self, finding: Finding) -> str:
        for key, anchors in self.items.items():
            if len(anchors) == len(finding.anchors) and all(_same(a, b, self.tolerance) for a, b in zip(anchors, finding.anchors)):
                return key
        key = "I" + str(len(self.items) + 1).zfill(3)
        self.items[key] = finding.anchors
        return key

    def label(self, key: str) -> str:
        return " <-> ".join(a.label() for a in self.items[key])
