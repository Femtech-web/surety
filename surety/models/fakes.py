"""Deterministic stand-ins for models, used by tests and by offline replays. Never used in a live investigation."""
from __future__ import annotations

import json
from typing import Callable

from ..domain.models import Usage
from .ports import Completion, ModelError


class ScriptedModel:
    """Answers each call with `respond(user_prompt, call_index)`; may raise ModelError to simulate failures."""

    name = "scripted"

    def __init__(self, respond: Callable[[str, int], str | Exception], cost_per_call: float = 0.04):
        self.respond, self.cost, self.calls = respond, cost_per_call, 0

    def complete(self, system: str, user: str, *, cache_key: str, effort: str = "high", max_tokens: int = 100_000,
                 on_first_token=None) -> Completion:
        i = self.calls
        self.calls += 1
        out = self.respond(user, i)
        if isinstance(out, Exception):
            raise out
        if on_first_token:
            on_first_token(0.1)
        return Completion(text=out, model=self.name, finish="stop", first_token_seconds=0.1,
                          usage=Usage(input_tokens=len(user) // 4, cached_tokens=len(user) // 4 if i else 0, output_tokens=len(out) // 4,
                                      cost_usd=self.cost, seconds=0.2, calls=1))


def answer(findings: list[dict]) -> str:
    return "```json\n" + json.dumps({"findings": findings}) + "\n```"


def rate_limited(times: int, then: Callable[[str, int], str]) -> Callable[[str, int], str | Exception]:
    def respond(user: str, i: int):
        return ModelError("HTTP 429") if i < times else then(user, i)
    return respond
