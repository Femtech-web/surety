"""Budget enforcement counts what calls may really cost: failed attempts, cold caches and the support judging that follows."""
import pytest

from surety.domain.models import Family, Phase, Strategy, Usage
from surety.engine.investigation import CACHE_TTL_SECONDS, Investigation, Spec
from surety.models.fakes import ScriptedModel
from surety.models.ports import Completion, ModelError
from surety.models.subq import RateLimiter, Savant
from surety.strategy.executors import Executor
from surety.verify.support import AdversarialJudge, WholeRecordJudge
from tests.conftest import CERTIFIES, responder


def savant_with(outcomes):
    s = Savant(RateLimiter(), attempts=3, sleep=lambda _: None)
    seq = iter(outcomes)

    def stream(body, on_first_token=None):
        x = next(seq)
        if isinstance(x, Exception):
            raise x
        return x
    s._stream = stream
    return s


def ok(cost=0.01):
    return Completion(text="{}", model="subq-savant-1.4", usage=Usage(input_tokens=1000, cost_usd=cost, calls=1))


def test_a_failed_attempt_that_reached_the_model_is_charged_as_an_estimate():
    c = savant_with([ModelError("stream ended without an answer", sent=True), ok()]).complete("s", "u" * 38_000, cache_key="k")
    assert c.usage.estimated_usd > 0 and c.usage.cost_usd == pytest.approx(0.01 + c.usage.estimated_usd)
    assert c.usage.calls == 2


def test_a_rejected_request_costs_nothing():
    c = savant_with([ModelError("HTTP 429"), ok()]).complete("s", "u" * 38_000, cache_key="k")
    assert c.usage.estimated_usd == 0 and c.usage.cost_usd == 0.01


def test_when_every_attempt_fails_the_estimate_reaches_the_investigations_spend(var, corpus):
    failure = ModelError("stalled", sent=True)
    failure.estimated_cost_usd = 0.02
    model = ScriptedModel(responder({"whole": [failure, failure]}))
    inv = Investigation.create(var, Spec(kind="contradictions"), corpus, model, WholeRecordJudge(model))
    assert inv.run() == Phase.failed
    assert inv.fold().spent == pytest.approx(0.04)


def test_projections_price_the_cache_cold_after_it_expires_and_include_every_judge_call(var, corpus):
    now = [1000.0]
    model = ScriptedModel(responder(CERTIFIES))
    inv = Investigation.create(var, Spec(kind="contradictions"), corpus, model, AdversarialJudge(model), clock=lambda: now[0])
    inv.journal.append("run_completed", {"run_id": "R01-whole", "strategy": {"family": "whole"}, "usage": Usage().model_dump(),
                                         "wall_seconds": 1, "calls": [], "rejected": [], "findings": []})
    executor = Executor(corpus, inv.spec.task(), model)
    whole = Strategy(family=Family.whole)
    warm, cold = executor.projected_cost(whole, True), executor.projected_cost(whole, False)
    now[0] = inv.journal.events[-1].t + 60
    assert inv._projected_costs(executor)["whole"] == pytest.approx(warm + 2 * warm, abs=1e-4)
    now[0] = inv.journal.events[-1].t + CACHE_TTL_SECONDS + 1
    assert inv._projected_costs(executor)["whole"] == pytest.approx(cold + 2 * warm, abs=1e-4)


def test_cancel_aborts_a_call_still_waiting_for_its_first_token(monkeypatch):
    import http.server
    import threading
    import time

    from surety.models import subq

    class Slow(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            self.wfile.flush()
            time.sleep(20)

        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Slow)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(subq, "BASE_URL", f"http://127.0.0.1:{server.server_address[1]}")
    s = Savant(RateLimiter(), attempts=3, api_key="test", sleep=lambda _: None)
    outcome = {}

    def call():
        t0 = time.monotonic()
        try:
            s.complete("s", "u", cache_key="k")
        except ModelError as e:
            outcome["error"], outcome["seconds"] = str(e), time.monotonic() - t0
    worker = threading.Thread(target=call)
    worker.start()
    time.sleep(0.5)
    s.abort()
    worker.join(5)
    server.shutdown()
    server.server_close()
    assert "cancelled" in outcome["error"] and outcome["seconds"] < 3


def test_a_stream_kept_alive_without_an_answer_is_abandoned(monkeypatch):
    import http.server
    import threading
    import time

    from surety.models import subq

    class KeepAlive(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for _ in range(40):
                try:
                    self.wfile.write(b": keep-alive\n\n")
                    self.wfile.flush()
                except OSError:
                    return
                time.sleep(0.1)

        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), KeepAlive)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(subq, "BASE_URL", f"http://127.0.0.1:{server.server_address[1]}")
    s = Savant(RateLimiter(), attempts=2, api_key="test", sleep=lambda _: None, first_token_deadline=0.5)
    t0 = time.monotonic()
    with pytest.raises(ModelError) as failed:
        s.complete("s", "u" * 38_000, cache_key="k")
    server.shutdown()
    server.server_close()
    assert "no first token" in str(failed.value) and time.monotonic() - t0 < 5
    assert failed.value.estimated_cost_usd > 0
