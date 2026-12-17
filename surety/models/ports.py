"""What the engine needs from models. The engine depends on these protocols, never on HTTP clients."""
from __future__ import annotations

from typing import Protocol

from pydantic import BaseModel

from ..domain.models import Usage


class Completion(BaseModel):
    text: str
    usage: Usage
    model: str
    finish: str | None = None
    first_token_seconds: float | None = None


class ModelError(RuntimeError):
    """A model call failed after bounded retries. `retryable` says whether a later attempt may succeed."""

    def __init__(self, message: str, retryable: bool = True, sent: bool = False):
        super().__init__(message)
        self.retryable = retryable
        self.sent = sent                  # the request reached the model, so its input may have been billed
        self.estimated_cost_usd = 0.0     # what the failed attempts may have cost, charged against the budget


class LongContextModel(Protocol):
    name: str

    def complete(self, system: str, user: str, *, cache_key: str, effort: str = "high", max_tokens: int = 100_000,
                 on_first_token=None) -> Completion: ...


class DecisionModel(Protocol):
    name: str

    def decide(self, state: str, questions: dict) -> tuple[dict, Usage]: ...
