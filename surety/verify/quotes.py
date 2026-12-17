"""Does a quoted passage exist where it is cited? Deterministic; says nothing about whether it supports a claim."""
from __future__ import annotations

import re

from ..corpus.corpus import Corpus
from ..domain.models import Location, Quote, QuoteCheck, QuoteStatus

_MARKS = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "„": '"', "–": "-",
                        "—": "-", " ": " ", "−": "-"})
_PREFIX = re.compile(r"(?m)^\s*\d+\|\s?")
_ELLIPSIS = re.compile(r"\s*(?:\.\.\.|…|\[\.\.\.\])\s*")
MIN_QUOTE_CHARS = 12


def normalize(text: str) -> str:
    text = _PREFIX.sub("", text).replace("``", '"').replace("''", '"').translate(_MARKS)
    return re.sub(r"\s+", " ", text).strip().strip("\"'`").lower()


def _contains(haystack: str, quote: str) -> bool:
    pieces = [p for p in _ELLIPSIS.split(quote) if p]
    pos = 0
    for p in pieces:
        pos = haystack.find(p, pos)
        if pos < 0:
            return False
        pos += len(p)
    return bool(pieces)


class QuoteVerifier:
    def __init__(self, corpus: Corpus, slack: int = 3):
        self.corpus = corpus
        self.slack = slack
        self._norm_cache: dict[str, list[str]] = {}

    def _norm_lines(self, path: str) -> list[str]:
        if path not in self._norm_cache:
            self._norm_cache[path] = [normalize(line) for line in self.corpus.by_path[path].lines]
        return self._norm_cache[path]

    def check(self, quote: Quote) -> QuoteCheck:
        cited = quote.location
        doc = self.corpus.doc(cited.doc)
        q = normalize(quote.text)
        if doc is None or len(q) < MIN_QUOTE_CHARS:
            return QuoteCheck(status=QuoteStatus.missing, cited=cited)
        lines = self._norm_lines(doc.path)
        lo = max(0, cited.line_start - 1 - self.slack)
        hi = min(len(lines), cited.line_end + self.slack)
        if lo < hi:
            raw = "\n".join(doc.lines[lo:hi])
            if quote.text.strip() and quote.text.strip() in raw:
                return QuoteCheck(status=QuoteStatus.exact, cited=cited, found=cited)
            if _contains(" ".join(lines[lo:hi]), q):
                return QuoteCheck(status=QuoteStatus.normalized, cited=cited, found=cited)
        found = self._locate(doc.path, lines, q)
        if found:
            return QuoteCheck(status=QuoteStatus.elsewhere, cited=cited, found=found)
        return QuoteCheck(status=QuoteStatus.missing, cited=cited)

    def _locate(self, path: str, lines: list[str], q: str) -> Location | None:
        first = _ELLIPSIS.split(q)[0][:80]
        if not first:
            return None
        for i, line in enumerate(lines):
            if first[:40] in line or (i + 1 < len(lines) and first[:40] in line + " " + lines[i + 1]):
                window = " ".join(lines[i:i + 8])
                if _contains(window, q):
                    doc = self.corpus.by_path[path]
                    return Location(doc=path, line_start=i + 1, line_end=i + 1, page=doc.page_at(i + 1))
        return None
