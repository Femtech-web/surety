"""Independent verification of a receipt (an investigation journal), with no model and no API key.

Re-derives every deterministic step from the corpus and the recorded model outputs: the hash chain, the corpus
fingerprint, every quote check, every deduplication, every assessment and every policy decision.
"""
from __future__ import annotations

import json
from dataclasses import dataclass

from ..assurance.policy import POLICY_VERSION, SUPPORTED_VERSIONS, Thresholds, assess, decide, thresholds_for
from ..corpus.corpus import Corpus
from ..domain.models import Finding, QuoteStatus
from ..findings.items import ItemRegistry
from ..verify.quotes import QuoteVerifier
from .investigation import Investigation, Spec
from .journal import Event, Journal, verify_chain


@dataclass
class Check:
    name: str
    ok: bool
    detail: str
    skipped: bool = False

    @property
    def verdict(self) -> str:
        return "SKIP" if self.skipped else "PASS" if self.ok else "FAIL"


def _view(events: list[Event], corpus: Corpus, spec: Spec, th: Thresholds) -> Investigation:
    inv = object.__new__(Investigation)
    inv.journal = object.__new__(Journal)
    inv.journal.events = events
    inv.corpus, inv.spec, inv.th = corpus, spec, th
    return inv


def verify_signature(events_path: str, signature_path: str, public_key: str) -> Check:
    """Authenticity: was this exact journal signed by the trusted key? Separate from the hash chain's integrity."""
    from . import signing
    with open(events_path) as f:
        lines = f.read().splitlines()
    with open(signature_path) as f:
        sig = json.load(f)
    ok, detail = signing.verify(sig, public_key, json.loads(lines[-1])["hash"], len(lines))
    return Check("signature", ok, detail)


def verify_receipt(path: str, corpus: Corpus) -> list[Check]:
    with open(path, encoding="utf-8") as f:
        raw = [json.loads(line) for line in f if line.strip()]
    checks: list[Check] = []
    ok, why = verify_chain(raw)
    checks.append(Check("hash chain", ok, why))
    if not ok:
        return checks
    events = [Event(**r) for r in raw]
    created = events[0].payload
    checks.append(Check("corpus fingerprint", created["manifest"]["sha256"] == corpus.sha256,
                        f"receipt {created['manifest']['sha256'][:16]}, corpus {corpus.sha256[:16]}"))
    spec, th = Spec(**created["spec"]), thresholds_for(str(created["policy"]["version"]), created["policy"]["thresholds"])
    task = spec.task()
    verifier = QuoteVerifier(corpus)
    registry = ItemRegistry(task.tolerance)
    findings: dict[str, Finding] = {}
    order: dict[str, list[str]] = {}
    q_bad = q_n = item_bad = 0
    for e in events:
        if e.type == "run_completed":
            order[e.payload["run_id"]] = [x["id"] for x in e.payload["findings"]]
            for x in e.payload["findings"]:
                findings[x["id"]] = Finding.model_validate(x)
        if e.type == "evidence_checked":
            for fid in order.get(e.payload["run_id"], []):
                recorded = e.payload["checks"][fid]
                x = findings[fid]
                redo = [verifier.check(q) for q in x.evidence]
                q_n += len(redo)
                q_bad += sum(1 for a, b in zip(redo, recorded) if a.status.value != b["status"])
                anchors = set(x.anchors)
                passes = all(c.verified or (c.status == QuoteStatus.elsewhere and q.location not in anchors) for c, q in zip(redo, x.evidence))
                if passes != (fid in e.payload["items"]):
                    item_bad += 1
                elif passes and registry.assign(x) != e.payload["items"][fid]:
                    item_bad += 1
    checks.append(Check("quote checks", q_bad == 0, f"{q_n} quotes re-checked against the corpus, {q_bad} differ"))
    checks.append(Check("deduplication", item_bad == 0, f"{len(registry.items)} items re-derived, {item_bad} differ"))
    recorded = str(created["policy"]["version"])
    if recorded not in SUPPORTED_VERSIONS:
        note = f"recorded under policy v{recorded}; this verifier re-derives v{', v'.join(SUPPORTED_VERSIONS)}, so they are not re-derived"
        return checks + [Check("assessments", True, note, skipped=True), Check("policy decisions", True, note, skipped=True)]
    a_bad = d_bad = n_a = n_d = 0
    for i, e in enumerate(events):
        if e.type not in ("assessed", "decided"):
            continue
        view = _view(events[:i], corpus, spec, th)
        state = view.policy_state(view.fold())
        a = assess(state, th)
        if e.type == "assessed":
            n_a += 1
            redone = a.model_dump(mode="json")
            a_bad += {k: redone.get(k) for k in e.payload} != e.payload
        else:
            n_d += 1
            state.assessments.append(a)
            d = decide(state, spec.kind, e.payload["projected_costs"], th)
            same = d.action.value == e.payload["action"] and d.rule == e.payload["rule"] and \
                (d.strategy.model_dump(mode="json") if d.strategy else None) == e.payload.get("strategy")
            d_bad += not same
    checks.append(Check("assessments", a_bad == 0, f"{n_a} assessments recomputed from the evidence, {a_bad} differ"))
    checks.append(Check("policy decisions", d_bad == 0, f"{n_d} decisions recomputed under policy v{created['policy']['version']}, {d_bad} differ"))
    return checks
