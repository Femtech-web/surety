"""Composition root: the only place that chooses concrete models. Everything else receives them."""
from __future__ import annotations

import os

from .corpus.corpus import Corpus
from .engine.investigation import Investigation, Spec
from .models.subq import RateLimiter, Savant
from .verify.support import AdversarialJudge, WholeRecordJudge

_LIMITER = RateLimiter()


def models(api_key: str | None = None) -> tuple[Savant, WholeRecordJudge | AdversarialJudge]:
    """The whole-record judge is the default: the structured adversarial judge measured no better on either task, at
    five to eight times the cost (docs/research/judges.md). SURETY_JUDGE=structured selects it."""
    savant = Savant(_LIMITER, api_key=api_key)
    judge = AdversarialJudge(savant) if os.environ.get("SURETY_JUDGE") == "structured" else WholeRecordJudge(savant)
    return savant, judge


def start(corpus_dir: str, spec: Spec, var: str = "var", api_key: str | None = None, name: str | None = None) -> Investigation:
    corpus = Corpus.load(corpus_dir, name)
    savant, judge = models(api_key)
    return Investigation.create(os.path.join(var, "investigations"), spec, corpus, savant, judge,
                                cache_root=os.path.join(var, "responses"))


def reopen(inv_dir: str, corpus_dir: str, var: str = "var", api_key: str | None = None) -> Investigation:
    savant, judge = models(api_key)
    return Investigation(inv_dir, Corpus.load(corpus_dir), savant, judge, cache_root=os.path.join(var, "responses"))
