"""The investigation report: a pure projection of the journal, readable by people and by the web workspace."""
from __future__ import annotations

from ..assurance.estimators import ASSUMPTIONS
from ..domain.models import FindingStatus, Support
from .investigation import Investigation


def build_report(inv: Investigation) -> dict:
    f = inv.fold()
    ev = inv.journal.events
    created = ev[0]
    spec = created.payload["spec"]
    run_family = {r["run_id"]: r["strategy"]["family"] + (f"/{r['strategy']['lens']}" if r["strategy"].get("lens") else "") for r in f.runs}
    by_item: dict[str, dict] = {}
    for fid, x in f.findings.items():
        status = inv.status_of(f, fid)
        item = f.item_of.get(fid)
        key = item or f"unverified:{fid}"
        entry = by_item.setdefault(key, {"item": item, "status": status.value, "claim": x.claim,
                                         "anchors": [a.model_dump(mode="json") for a in x.anchors], "found_by": [], "evidence": [],
                                         "verdict": f.verdict_of_item[item].model_dump(mode="json") if item in f.verdict_of_item else None})
        run = x.run_id.split(".")[0]
        if run_family.get(run) and run_family[run] not in entry["found_by"]:
            entry["found_by"].append(run_family[run])
        if not entry["evidence"]:
            entry["evidence"] = [{"quote": q.text, "location": q.location.model_dump(mode="json"), "check": c.model_dump(mode="json")}
                                 for q, c in zip(x.evidence, f.checks.get(fid, []))]
    groups = {s.value: [v for v in by_item.values() if v["status"] == s.value] for s in FindingStatus}
    assessed = [e for e in ev if e.type == "assessed"]
    decided = [e for e in ev if e.type == "decided"]
    concluded = next((e for e in ev if e.type in ("concluded", "cancelled", "failed")), None)
    first_run = next((e for e in ev if e.type == "run_completed"), None)
    first_progress = next((e for e in ev if e.type == "run_progress"), None)
    first_supported = next((e for e in ev if e.type == "support_judged"
                            and any(v["verdict"] == Support.supported.value for v in e.payload["verdicts"].values())), None)
    touched = {a["doc"] for v in by_item.values() for a in v["anchors"]}
    supported_docs = {a["doc"] for v in groups[FindingStatus.supported.value] for a in v["anchors"]}
    usage = {"input_tokens": 0, "cached_tokens": 0, "output_tokens": 0, "cost_usd": 0.0, "calls": 0}
    for e in ev:
        u = e.payload.get("usage") if e.type in ("run_completed", "support_judged") else None
        for c in (e.payload.get("calls", []) if e.type == "run_failed" else []):
            u2 = c["usage"]
            for k in usage:
                usage[k] += u2.get(k, 0)
        if u:
            for k in usage:
                usage[k] += u.get(k, 0)
    usage["cost_usd"] = round(usage["cost_usd"], 4)
    since = lambda e: round(e.t - created.t, 1) if e else None
    return {
        "id": created.payload["id"], "task": spec["kind"], "question": spec.get("question"), "change": spec.get("change"),
        "corpus": {k: created.payload["manifest"][k] for k in ("name", "sha256", "documents", "chars")},
        "phase": f.phase.value,
        "decision": (concluded.payload.get("decision") if concluded and concluded.type == "concluded" else
                     {"action": f.phase.value, "explanation": concluded.payload.get("reason") if concluded else "in progress"}),
        "findings": {k: v for k, v in groups.items() if v},
        "counts": {k: len(v) for k, v in groups.items()},
        "assessment": assessed[-1].payload if assessed else None,
        "assumptions": list(ASSUMPTIONS),
        "coverage": {"documents": created.payload["manifest"]["documents"], "documents_with_findings": len(touched),
                     "documents_with_supported_findings": len(supported_docs),
                     "documents_never_reported": created.payload["manifest"]["documents"] - len(touched)},
        "runs": [{"run_id": r["run_id"], "strategy": run_family[r["run_id"]], "usage": r["usage"], "wall_seconds": r["wall_seconds"],
                  "findings": len(r["findings"])} for r in f.runs],
        "decisions": [{"seq": e.seq, "action": e.payload["action"], "rule": e.payload["rule"], "explanation": e.payload["explanation"],
                       "strategy": (e.payload.get("strategy") or {}).get("family")} for e in decided],
        "timing": {"to_first_progress_s": since(first_progress), "to_first_information_s": since(first_run), "to_first_supported_finding_s": since(first_supported),
                   "to_decision_s": since(concluded)},
        "usage": usage,
        "receipt": {"events": len(ev), "head": inv.journal.head, "policy": created.payload["policy"], "support_judge": created.payload["support_judge"]},
    }
