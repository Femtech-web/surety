"""The investigation lifecycle. Event-sourced: every step appends to the journal, and state is a fold over it.

created -> investigating -> (certified | refused | escalated)   cancelled at any point; failed is resumable
"""
from __future__ import annotations

import os
import threading
import time
import uuid
from dataclasses import dataclass, field

from ..assurance.policy import POLICY_VERSION, RunStats, State, Thresholds, assess, decide
from ..corpus.corpus import Corpus
from ..domain.models import (Action, Family, Finding, FindingStatus, Location, Phase, QuoteCheck, QuoteStatus, Strategy, Support,
                             SupportCheck, Usage)
from ..findings.items import ItemRegistry
from ..models.ports import Completion, LongContextModel, ModelError
from ..strategy.executors import Context, Executor
from ..tasks.tasks import SYSTEM, Task, change_impact, contradictions
from ..verify.quotes import QuoteVerifier
from ..verify.support import SupportJudge
from .journal import Journal, digest

MAX_CONSECUTIVE_FAILURES = 2


CACHE_TTL_SECONDS = 900  # SubQ's prompt cache was observed to expire after about 20 idle minutes


@dataclass(frozen=True)
class Spec:
    kind: str
    question: str | None = None
    change: str | None = None
    budget_usd: float = 1.0
    escalation_available: bool = False

    def task(self) -> Task:
        if self.kind == "contradictions":
            return contradictions(self.question)
        if self.kind == "change_impact":
            if not self.change:
                raise ValueError("a change_impact investigation needs a change description")
            return change_impact(self.change)
        raise ValueError(f"unknown task kind {self.kind}")


class ResponseCache:
    """Model responses addressed by request hash: a resumed investigation never pays twice for the same call."""

    def __init__(self, root: str):
        self.root = root
        os.makedirs(root, exist_ok=True)

    def get_or_call(self, model: LongContextModel, user: str, cache_key: str, slot: str, on_first_token=None) -> tuple[Completion, bool]:
        """`slot` names the run and call: a resumed run reuses its own responses, while a new run always samples afresh."""
        key = digest({"model": model.name, "system": SYSTEM, "user": user, "slot": slot})
        path = os.path.join(self.root, key + ".json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                return Completion.model_validate_json(f.read()), True
        c = model.complete(SYSTEM, user, cache_key=cache_key, on_first_token=on_first_token)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(c.model_dump_json())
        os.replace(tmp, path)
        return c, False


@dataclass
class Folded:
    phase: Phase = Phase.created
    findings: dict[str, Finding] = field(default_factory=dict)
    checks: dict[str, list[QuoteCheck]] = field(default_factory=dict)
    item_of: dict[str, str] = field(default_factory=dict)
    item_anchors: dict[str, list] = field(default_factory=dict)
    verdict_of_item: dict[str, SupportCheck] = field(default_factory=dict)
    runs: list[dict] = field(default_factory=list)
    failures: int = 0
    spent: float = 0.0
    pending_run: dict | None = None


class Investigation:
    def __init__(self, root: str, corpus: Corpus, model: LongContextModel, judge: SupportJudge, *, thresholds: Thresholds = Thresholds(),
                 cache_root: str | None = None, clock=time.time):
        self.root, self.corpus, self.model, self.judge, self.th, self.clock = root, corpus, model, judge, thresholds, clock
        self.journal = Journal(os.path.join(root, "events.jsonl"))
        self.cache = ResponseCache(cache_root or os.path.join(root, "responses"))
        self.verifier = QuoteVerifier(corpus)
        self._cancel = threading.Event()
        created = self.journal.of("created")
        self.spec = Spec(**created[0].payload["spec"]) if created else None
        if created and created[0].payload["manifest"]["sha256"] != corpus.sha256:
            raise ValueError("the corpus has changed since this investigation was created; its evidence is stale")

    # -- lifecycle -------------------------------------------------------------------------------------------------
    @classmethod
    def create(cls, root_dir: str, spec: Spec, corpus: Corpus, model: LongContextModel, judge: SupportJudge, **kw) -> "Investigation":
        inv_id = time.strftime("%Y%m%d-%H%M%S", time.gmtime()) + "-" + uuid.uuid4().hex
        inv = cls(os.path.join(root_dir, inv_id), corpus, model, judge, **kw)
        spec.task()
        inv.spec = spec
        inv.journal.append("created", {"id": inv_id, "spec": spec.__dict__, "manifest": corpus.manifest(),
                                       "policy": {"version": POLICY_VERSION, "thresholds": inv.th.__dict__}, "support_judge": judge.name,
                                       "model": model.name})
        return inv

    @property
    def id(self) -> str:
        return os.path.basename(self.root)

    def cancel(self) -> None:
        """Takes effect at once: the model call in flight is aborted, and the run is recorded as stopped by cancellation."""
        self._cancel.set()
        abort = getattr(self.model, "abort", None)
        if abort:
            abort()

    def run(self) -> Phase:
        task = self.spec.task()
        executor = Executor(self.corpus, task, self.model)
        while True:
            f = self.fold()
            if f.phase.terminal or f.phase == Phase.failed:
                return f.phase
            if self._cancel.is_set():
                self.journal.append("cancelled", {"reason": "cancelled by the user"})
                return Phase.cancelled
            if f.failures >= MAX_CONSECUTIVE_FAILURES:
                self.journal.append("failed", {"reason": "the model failed repeatedly; resume to retry"})
                return Phase.failed
            if f.pending_run:
                self._execute(executor, task, Strategy.model_validate(f.pending_run["strategy"]), f.pending_run["run_id"])
                continue
            if self._unjudged(f):
                if not self._judge(task, "pending", self._unjudged(f)):
                    self.journal.append("failed", {"reason": "the support judge is unavailable; resume to retry"})
                    return Phase.failed
                continue
            state = self.policy_state(f)
            state.assessments.append(assess(state, self.th))
            self.journal.append("assessed", state.assessments[-1].model_dump(mode="json"))
            costs = self._projected_costs(executor)
            d = decide(state, self.spec.kind, costs, self.th)
            self.journal.append("decided", {**d.model_dump(mode="json"), "projected_costs": costs,
                                            "remaining_budget_usd": round(self.spec.budget_usd - f.spent, 6)})
            if d.action == Action.run:
                run_id = f"R{len(f.runs) + 1:02d}-{d.strategy.name.replace('/', '-')}"
                self.journal.append("run_started", {"run_id": run_id, "strategy": d.strategy.model_dump(mode="json"),
                                                    "projected_cost_usd": costs.get(d.strategy.name)})
                self._execute(executor, task, d.strategy, run_id)
                continue
            phase = {Action.certify: Phase.certified, Action.refuse: Phase.refused, Action.escalate: Phase.escalated}[d.action]
            self.journal.append("concluded", {"phase": phase.value, "decision": d.model_dump(mode="json")})
            return phase

    def _candidates(self) -> list[Strategy]:
        return [Strategy(family=Family.whole), Strategy(family=Family.window), Strategy(family=Family.expand)] + \
               [Strategy(family=Family.lens, lens=l) for l in ("wide", "gaps", "back", "front")]

    def _projected_costs(self, executor: Executor) -> dict[str, float]:
        """Upper-bound cost of each candidate run, including the support judging that follows it. SubQ's prompt cache is
        assumed warm only if a call succeeded within its expiry window; otherwise the next read is priced cold."""
        last_ok = max((e.t for e in self.journal.events if e.type in ("run_completed", "support_judged")), default=None)
        warm = last_ok is not None and self.clock() - last_ok < CACHE_TTL_SECONDS
        whole = Strategy(family=Family.whole)
        judge_calls = getattr(self.judge, "calls_per_batch", 1)
        costs = {}
        for s in self._candidates():
            reads_whole = s.family != Family.window   # the judge's first call shares the run's cached prefix
            judging = executor.projected_cost(whole, warm or reads_whole) + (judge_calls - 1) * executor.projected_cost(whole, True)
            costs[s.name] = round(executor.projected_cost(s, warm) + judging, 4)
        return costs

    def _execute(self, executor: Executor, task: Task, strategy: Strategy, run_id: str) -> None:
        f = self.fold()
        ctx = Context(known=tuple(self._describe_item(f, k) for k in self._supported_items(f)),
                      covered=tuple(Location.model_validate(a) for k in self._supported_items(f) for a in f.item_anchors[k]))
        calls: list[dict] = []

        def complete(user: str, key: str) -> Completion:
            def started(seconds: float) -> None:
                self.journal.append("run_progress", {"run_id": run_id, "call": key, "first_token_seconds": seconds,
                                                     "meaning": "the model has processed its whole input and is writing"})

            c, cached = self.cache.get_or_call(self.model, user, key, f"{self.id}|{run_id}|{key}", started)
            calls.append({"model": c.model, "finish": c.finish, "first_token_seconds": c.first_token_seconds,
                          "usage": c.usage.model_dump(), "from_response_cache": cached, "response_sha256": digest(c.text)})
            return c

        t0 = self.clock()
        try:
            report, usage, _ = executor.run(strategy, ctx, run_id, complete)
        except ModelError as e:
            if e.estimated_cost_usd:
                calls.append({"model": self.model.name, "finish": None, "first_token_seconds": None, "from_response_cache": False,
                              "usage": Usage(cost_usd=e.estimated_cost_usd, estimated_usd=e.estimated_cost_usd).model_dump()})
            self.journal.append("run_failed", {"run_id": run_id, "strategy": strategy.model_dump(mode="json"), "error": str(e),
                                               "retryable": e.retryable, "calls": calls})
            return
        self.journal.append("run_completed", {"run_id": run_id, "strategy": strategy.model_dump(mode="json"), "usage": usage.model_dump(),
                                              "wall_seconds": round(self.clock() - t0, 2), "calls": calls, "rejected": report.rejected,
                                              "findings": [x.model_dump(mode="json") for x in report.findings]})
        self._verify(task, run_id, report.findings)

    def _verify(self, task: Task, run_id: str, findings: list[Finding]) -> None:
        f = self.fold()
        registry = ItemRegistry(task.tolerance, {k: tuple(Location.model_validate(a) for a in v) for k, v in f.item_anchors.items()})
        checks, items = {}, {}
        for x in findings:
            anchors = set(x.anchors)
            cs = [self.verifier.check(q) for q in x.evidence]
            checks[x.id] = [c.model_dump(mode="json") for c in cs]
            ok = all(c.verified or (c.status == QuoteStatus.elsewhere and q.location not in anchors) for c, q in zip(cs, x.evidence))
            if ok:
                items[x.id] = registry.assign(x)
        self.journal.append("evidence_checked", {"run_id": run_id, "checks": checks, "items": items,
                                                 "item_anchors": {k: [a.model_dump(mode="json") for a in v] for k, v in registry.items.items()}})
        pending = self._unjudged(self.fold())
        if pending:
            self._judge(task, run_id, pending)

    def _unjudged(self, f: Folded) -> list[Finding]:
        """One representative finding for every evidence-verified item that has no support verdict yet."""
        out: dict[str, Finding] = {}
        for fid, item in f.item_of.items():
            if item not in f.verdict_of_item and item not in out:
                out[item] = f.findings[fid]
        return list(out.values())

    def _judge(self, task: Task, run_id: str, findings: list[Finding]) -> bool:
        try:
            verdicts, usage = self.judge.judge(self.corpus, task, findings)
        except ModelError as e:
            self.journal.append("support_failed", {"run_id": run_id, "error": str(e),
                                                   "usage": Usage(cost_usd=e.estimated_cost_usd, estimated_usd=e.estimated_cost_usd).model_dump()})
            return False
        self.journal.append("support_judged", {"run_id": run_id, "method": self.judge.name, "usage": usage.model_dump(),
                                               "verdicts": {fid: v.model_dump(mode="json") for fid, v in verdicts.items()}})
        return True

    # -- state -----------------------------------------------------------------------------------------------------
    def fold(self) -> Folded:
        f = Folded()
        for e in self.journal.events:
            p = e.payload
            if e.type == "created":
                f.phase = Phase.investigating
            elif e.type == "run_started":
                f.pending_run = p
            elif e.type == "run_completed":
                f.pending_run = None
                f.failures = 0
                f.spent += p["usage"]["cost_usd"]
                for x in p["findings"]:
                    f.findings[x["id"]] = Finding.model_validate(x)
                f.runs.append({"run_id": p["run_id"], "strategy": p["strategy"], "ok": True, "usage": p["usage"], "t": e.t,
                               "findings": [x["id"] for x in p["findings"]], "wall_seconds": p["wall_seconds"]})
            elif e.type == "run_failed":
                f.pending_run = None
                f.failures += 1
                f.spent += sum(c["usage"]["cost_usd"] for c in p.get("calls", []))
            elif e.type == "evidence_checked":
                f.checks.update({k: [QuoteCheck.model_validate(c) for c in v] for k, v in p["checks"].items()})
                f.item_of.update(p["items"])
                f.item_anchors = p["item_anchors"]
            elif e.type == "support_failed":
                f.spent += (p.get("usage") or {}).get("cost_usd", 0.0)
            elif e.type == "support_judged":
                f.spent += p["usage"]["cost_usd"]
                for fid, v in p["verdicts"].items():
                    item = f.item_of.get(fid)
                    if item and item not in f.verdict_of_item:
                        f.verdict_of_item[item] = SupportCheck.model_validate(v)
            elif e.type in ("concluded", "cancelled"):
                f.phase = Phase(p["phase"]) if e.type == "concluded" else Phase.cancelled
            elif e.type == "failed":
                f.phase = Phase.failed
            elif e.type == "resumed":
                f.phase = Phase.investigating
                f.failures = 0
        return f

    def _supported_items(self, f: Folded) -> list[str]:
        return [k for k, v in f.verdict_of_item.items() if v.verdict == Support.supported]

    def _describe_item(self, f: Folded, item: str) -> str:
        fid = next(fid for fid, k in f.item_of.items() if k == item)
        x = f.findings[fid]
        return " <-> ".join(a.label() for a in x.anchors) + f": {x.claim[:140]}"

    def status_of(self, f: Folded, fid: str) -> FindingStatus:
        cs = f.checks.get(fid)
        if cs is None:
            return FindingStatus.proposed
        if fid not in f.item_of:
            return FindingStatus.evidence_failed
        v = f.verdict_of_item.get(f.item_of[fid])
        if v is None:
            return FindingStatus.evidence_verified
        return {Support.supported: FindingStatus.supported, Support.unsupported: FindingStatus.unsupported,
                Support.uncertain: FindingStatus.unresolved}[v.verdict]

    def policy_state(self, f: Folded) -> State:
        state = State(budget_usd=self.spec.budget_usd, spent_usd=f.spent, escalation_available=self.spec.escalation_available)
        seen: set = set()
        for r in f.runs:
            fids = r["findings"]
            ver = [fid for fid in fids if fid in f.item_of]
            sup = frozenset(f.item_of[fid] for fid in ver
                            if f.verdict_of_item.get(f.item_of[fid]) and f.verdict_of_item[f.item_of[fid]].verdict == Support.supported)
            qs = [c for fid in fids for c in f.checks.get(fid, [])]
            state.runs.append(RunStats(strategy=Strategy.model_validate(r["strategy"]), supported=sup, new_supported=len(sup - seen),
                                       quotes_total=len(qs), quotes_verified=sum(1 for c in qs if c.status != QuoteStatus.missing),
                                       findings_verified=len(ver),
                                       findings_supported=sum(1 for fid in ver if f.verdict_of_item.get(f.item_of[fid]) and
                                                              f.verdict_of_item[f.item_of[fid]].verdict == Support.supported),
                                       cost_usd=r["usage"]["cost_usd"]))
            seen |= sup
        state.unresolved = sum(1 for v in f.verdict_of_item.values() if v.verdict == Support.uncertain)
        return state

    def resume(self) -> Phase:
        if self.fold().phase == Phase.failed:
            self.journal.append("resumed", {})
        return self.run()
