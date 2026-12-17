"""SubQ clients: Savant (long-context completions) and Snap (typed decisions), with shared rate limiting.

SubQ limits an account to about 5M input tokens per minute and 10 requests in flight; a 2.9M-token request alone uses
most of a minute's budget. The limiter reserves estimated input tokens before sending, so parallel strategies queue
instead of burning retries on HTTP 429.
"""
from __future__ import annotations

import json
import os
import socket
import ssl
import threading
import time
import urllib.error
import urllib.request
from collections import deque

from ..domain.models import Usage
from .ports import Completion, ModelError

BASE_URL = os.environ.get("SUBQ_BASE_URL", "https://api.subq.ai/v1")
PRICES = {"subq-savant-1.4": (0.10e-6, 0.01e-6, 0.50e-6), "subq-snap-1.3": (0.04e-6, 0.04e-6, 0.0)}
_SSL = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)
RETRYABLE_HTTP = {408, 409, 425, 429, 500, 502, 503, 504, 529}


def cost(model: str, input_tokens: int, cached: int, output: int) -> float:
    p_in, p_cached, p_out = PRICES.get(model, PRICES["subq-savant-1.4"])
    return round((input_tokens - cached) * p_in + cached * p_cached + output * p_out, 6)


class RateLimiter:
    """Sliding-window token budget plus a concurrency cap, shared by every client in the process."""

    def __init__(self, tokens_per_minute: int = 4_500_000, max_concurrent: int = 8, clock=time.monotonic, sleep=time.sleep):
        self.tpm, self.clock, self.sleep = tokens_per_minute, clock, sleep
        self.sem = threading.BoundedSemaphore(max_concurrent)
        self.lock = threading.Lock()
        self.window: deque[tuple[float, int]] = deque()

    def acquire(self, tokens: int, timeout: float = 900) -> None:
        tokens = min(tokens, self.tpm)
        deadline = self.clock() + timeout
        if not self.sem.acquire(timeout=timeout):
            raise ModelError("timed out waiting for a request slot")
        while True:
            with self.lock:
                now = self.clock()
                while self.window and now - self.window[0][0] >= 60:
                    self.window.popleft()
                used = sum(t for _, t in self.window)
                if used + tokens <= self.tpm:
                    self.window.append((now, tokens))
                    return
                wait = 60 - (now - self.window[0][0]) + 0.5
            if self.clock() + wait > deadline:
                self.sem.release()
                raise ModelError("timed out waiting for token budget")
            self.sleep(min(wait, 15))

    def release(self) -> None:
        self.sem.release()


def _key() -> str:
    key = os.environ.get("SUBQ_API_KEY", "")
    if not key:
        raise ModelError("SUBQ_API_KEY is not set", retryable=False)
    return key


def _post(path: str, body: dict, timeout: float, api_key: str | None):
    req = urllib.request.Request(BASE_URL + path, data=json.dumps(body).encode(),
                                 headers={"Authorization": f"Bearer {api_key or _key()}", "Content-Type": "application/json"})
    return urllib.request.urlopen(req, timeout=timeout, context=_SSL)


class Savant:
    name = "subq-savant-1.4"

    def __init__(self, limiter: RateLimiter, *, attempts: int = 4, read_timeout: float = 420, api_key: str | None = None,
                 bytes_per_token: float = 3.8, sleep=time.sleep, first_token_deadline: float = 900, total_deadline: float = 2400):
        """read_timeout bounds silence; the deadlines bound a stream kept alive by keep-alive bytes but never answering."""
        self.limiter, self.attempts, self.read_timeout = limiter, attempts, read_timeout
        self.first_token_deadline, self.total_deadline = first_token_deadline, total_deadline
        self.api_key, self.bpt, self.sleep = api_key, bytes_per_token, sleep
        self._aborted = threading.Event()
        self._open: set = set()
        self._lock = threading.Lock()

    def abort(self) -> None:
        """Stop every call of this client now, including one waiting minutes for its first token."""
        self._aborted.set()
        with self._lock:
            responses = list(self._open)
        for r in responses:
            try:
                r.fp.raw._sock.shutdown(socket.SHUT_RDWR)
            except (AttributeError, OSError):
                pass
            try:
                r.close()
            except OSError:
                pass

    def complete(self, system: str, user: str, *, cache_key: str, effort: str = "high", max_tokens: int = 100_000,
                 on_first_token=None) -> Completion:
        """on_first_token(seconds) fires once the model has processed the whole input and starts streaming."""
        body = {"model": self.name, "max_tokens": max_tokens, "reasoning_effort": effort, "stream": True,
                "stream_options": {"include_usage": True}, "prompt_cache_key": cache_key,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        estimate = int((len(system) + len(user)) / self.bpt)
        errors: list[str] = []
        lost = 0.0   # attempts that reached the model and then failed are charged at the cached input rate, an estimate
        for attempt in range(1, self.attempts + 1):
            if self._aborted.is_set():
                raise ModelError("cancelled", retryable=False)
            self.limiter.acquire(estimate)
            try:
                c = self._stream(body, on_first_token)
                if lost:
                    u = c.usage
                    c = c.model_copy(update={"usage": u.model_copy(update={"cost_usd": round(u.cost_usd + lost, 6),
                                                                           "estimated_usd": round(lost, 6), "calls": u.calls + attempt - 1})})
                return c
            except ModelError as e:
                errors.append(str(e))
                lost += cost(self.name, estimate, estimate, 0) if e.sent else 0.0
                if self._aborted.is_set():
                    e = ModelError("cancelled while the model was reading", retryable=False, sent=e.sent)
                if not e.retryable:
                    e.estimated_cost_usd = round(lost, 6)
                    raise e from None
            finally:
                self.limiter.release()
            self.sleep(min(30 * attempt, 120))
        err = ModelError(f"Savant failed after {self.attempts} attempts: {errors[-3:]}")
        err.estimated_cost_usd = round(lost, 6)
        raise err

    def _stream(self, body: dict, on_first_token=None) -> Completion:
        t0, first, parts, usage, finish = time.monotonic(), None, [], {}, None
        try:
            with _post("/chat/completions", body, self.read_timeout, self.api_key) as r:
                with self._lock:
                    self._open.add(r)
                if self._aborted.is_set():
                    raise ModelError("cancelled", retryable=False, sent=True)
                for raw in r:
                    waited = time.monotonic() - t0
                    if first is None and waited > self.first_token_deadline:
                        raise ModelError(f"no first token after {int(waited)} s", sent=True)
                    if waited > self.total_deadline:
                        raise ModelError(f"no complete answer after {int(waited)} s", sent=True)
                    line = raw.decode("utf-8", "replace").strip()
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    ev = json.loads(data)
                    usage = ev.get("usage") or usage
                    for ch in ev.get("choices", []):
                        d = ch.get("delta", {})
                        if first is None and (d.get("content") or d.get("reasoning")):
                            first = time.monotonic() - t0
                            if on_first_token:
                                on_first_token(round(first, 1))
                        if d.get("content"):
                            parts.append(d["content"])
                        finish = ch.get("finish_reason") or finish
        except urllib.error.HTTPError as e:
            raise ModelError(f"HTTP {e.code}", retryable=e.code in RETRYABLE_HTTP) from None
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError, ValueError, OSError, AttributeError) as e:
            raise ModelError(f"{type(e).__name__}: {e}"[:200], sent=not isinstance(e, urllib.error.URLError) or first is not None) from None
        finally:
            with self._lock:
                self._open = {x for x in self._open if not getattr(x, "closed", False)}
        text = "".join(parts)
        if not text or not usage:
            raise ModelError("stream ended without an answer", sent=True)
        inp, out = usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)
        cached = (usage.get("prompt_tokens_details") or {}).get("cached_tokens", 0)
        return Completion(text=text, model=self.name, finish=finish, first_token_seconds=round(first, 2) if first else None,
                          usage=Usage(input_tokens=inp, cached_tokens=cached, output_tokens=out, cost_usd=cost(self.name, inp, cached, out),
                                      seconds=round(time.monotonic() - t0, 2), calls=1))


class Snap:
    name = "subq-snap-1.3"

    def __init__(self, limiter: RateLimiter, *, attempts: int = 4, api_key: str | None = None, sleep=time.sleep):
        self.limiter, self.attempts, self.api_key, self.sleep = limiter, attempts, api_key, sleep

    def decide(self, state: str, questions: dict) -> tuple[dict, Usage]:
        body = {"model": self.name, "state": state, "questions": questions}
        errors: list[str] = []
        for attempt in range(1, self.attempts + 1):
            self.limiter.acquire(len(state) // 4)
            t0 = time.monotonic()
            try:
                with _post("/systemone", body, 120, self.api_key) as r:
                    d = json.load(r)
                inp = (d.get("usage") or {}).get("input_tokens", 0)
                return d.get("answers") or {}, Usage(input_tokens=inp, cost_usd=cost(self.name, inp, 0, 0),
                                                     seconds=round(time.monotonic() - t0, 2), calls=1)
            except urllib.error.HTTPError as e:
                if e.code not in RETRYABLE_HTTP:
                    raise ModelError(f"Snap HTTP {e.code}: {e.read().decode()[:200]}", retryable=False) from None
                errors.append(f"HTTP {e.code}")
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError, ValueError, OSError, AttributeError) as e:
                errors.append(f"{type(e).__name__}")
            finally:
                self.limiter.release()
            self.sleep(min(5 * attempt, 30))
        raise ModelError(f"Snap failed after {self.attempts} attempts: {errors[-3:]}")
