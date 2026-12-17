"""Run one investigation strategy against a corpus. Whole-record strategies share one cached prompt prefix."""
from __future__ import annotations

import concurrent.futures as cf
from dataclasses import dataclass

from ..corpus.corpus import Corpus
from ..domain.models import Family, Location, Strategy, Usage
from ..models.ports import Completion, LongContextModel
from ..tasks.tasks import SYSTEM, ParseReport, Task

FIXED_LENSES = {
    "wide": "Be exhaustive rather than selective. Also report findings you consider secondary, indirect or less certain, as long as each is backed by verbatim evidence.",
}
WINDOW_CHARS = 500_000
PRICE_IN, PRICE_CACHED, PRICE_OUT = 0.10e-6, 0.01e-6, 0.50e-6


@dataclass(frozen=True)
class Context:
    known: tuple[str, ...]                  # descriptions of established items
    covered: tuple[Location, ...]           # anchors of established items


def _halves(corpus: Corpus) -> tuple[str, str]:
    total, acc, cut = corpus.chars, 0, None
    for d in corpus.documents:
        for n, line in enumerate(d.lines, 1):
            acc += len(line) + 1
            if cut is None and acc >= total / 2:
                cut = (d.path, n)
    first = [d.path for d in corpus.documents]
    i = first.index(cut[0])
    front = ", ".join(first[:i] + [f"{cut[0]} (lines 1-{cut[1]})"])
    back = ", ".join([f"{cut[0]} (lines {cut[1] + 1}-end)"] + first[i + 1:])
    return front, back


def _gaps(corpus: Corpus, covered: tuple[Location, ...], limit: int = 40) -> str:
    hit = {l.doc for l in covered}
    empty = [d.path for d in corpus.documents if d.path not in hit]
    if len(corpus.documents) == 1 or not empty:
        d = corpus.documents[0] if len(corpus.documents) == 1 else max(corpus.documents, key=lambda x: len(x.lines))
        lines = sorted(l.line_start for l in covered if l.doc == d.path)
        spans, prev = [], 0
        for ln in lines + [len(d.lines) + 1]:
            if ln - prev > max(500, len(d.lines) // 20):
                spans.append(f"{d.path} lines {prev + 1}-{ln - 1}")
            prev = ln
        return "; ".join(spans[:limit]) or "no large uncovered stretch"
    return ", ".join(empty[:limit]) + (f" and {len(empty) - limit} more" if len(empty) > limit else "")


def lens_text(corpus: Corpus, lens: str, ctx: Context) -> str:
    if lens in FIXED_LENSES:
        return FIXED_LENSES[lens]
    if lens in ("front", "back"):
        front, back = _halves(corpus)
        part = front if lens == "front" else back
        return f"Concentrate on this half of the corpus: {part}. Report findings with at least one passage there, including ones connecting to the other half."
    if lens == "gaps":
        return f"Concentrate on parts of the corpus where nothing has been established yet: {_gaps(corpus, ctx.covered)}."
    raise ValueError(f"unknown lens {lens}")


class Executor:
    def __init__(self, corpus: Corpus, task: Task, model: LongContextModel, *, window_chars: int = WINDOW_CHARS, window_workers: int = 3):
        self.corpus, self.task, self.model = corpus, task, model
        self.window_chars, self.window_workers = window_chars, window_workers
        self.cache_key = f"surety-{corpus.sha256[:16]}"
        self._prefix: str | None = None

    @property
    def prefix(self) -> str:
        if self._prefix is None:
            self._prefix = f"<corpus>\n{self.corpus.render()}\n</corpus>\n\n"
        return self._prefix

    def prompts(self, strategy: Strategy, ctx: Context) -> list[str]:
        if strategy.family in (Family.whole, Family.lens, Family.expand):
            lens = lens_text(self.corpus, strategy.lens, ctx) if strategy.family == Family.lens else None
            known = list(ctx.known) if strategy.family == Family.expand else None
            return [self.prefix + self.task.instruction(lens=lens, known=known)]
        if strategy.family == Family.window:
            return [f"<corpus excerpt>\n{w}\n</corpus excerpt>\n\n" + self.task.instruction(scope="this excerpt (one window of a larger corpus)")
                    for w in self.corpus.windows(self.window_chars)]
        raise ValueError(f"{strategy.family} is not executed in-process")

    def projected_cost(self, strategy: Strategy, cache_warm: bool) -> float:
        tokens = self.corpus.chars / 3.8
        if strategy.family == Family.window:
            n = len(self.corpus.windows(self.window_chars))
            return round(tokens * PRICE_IN + n * 15_000 * PRICE_OUT, 4)
        return round(tokens * (PRICE_CACHED if cache_warm else PRICE_IN) + 30_000 * PRICE_OUT, 4)

    def run(self, strategy: Strategy, ctx: Context, run_id: str, complete=None) -> tuple[ParseReport, Usage, list[Completion]]:
        complete = complete or (lambda user, key: self.model.complete(SYSTEM, user, cache_key=key))
        prompts = self.prompts(strategy, ctx)
        if len(prompts) == 1:
            completions = [complete(prompts[0], self.cache_key)]
        else:
            with cf.ThreadPoolExecutor(self.window_workers) as pool:
                completions = list(pool.map(lambda iu: complete(iu[1], f"{self.cache_key}-w{iu[0]}"), enumerate(prompts)))
        findings, rejected = [], []
        for i, c in enumerate(completions):
            rep = self.task.parse(self.corpus, c.text, f"{run_id}.{i}" if len(completions) > 1 else run_id)
            findings += rep.findings
            rejected += rep.rejected
        usage = Usage()
        for c in completions:
            usage = usage + c.usage
        return ParseReport(findings, rejected), usage, completions
