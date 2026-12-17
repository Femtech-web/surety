"""Post-hoc arm D2: Cascade's discovery loop (investigate, 2 expand rounds, quote verification with reinvestigation).

Pre-registered at 05:20 WAT on 2026-12-17, after D's scores were seen. The prompts in cascade/prompts.py were frozen at
04:35, before the keys were unsealed, and are used unchanged. Pass: keyword-free recall >= 19/21 and strict precision
>= 0.85 on both records. Usage: python3 -I d_cascade.py <exp dir> <cascade repo>
"""
import json, os, sys, time

EXP, REPO = sys.argv[1], sys.argv[2]
sys.path.insert(0, REPO)
from cascade.agent import Run  # noqa: E402

task = open(f"{EXP}/task.md").read()
change = task.split("## The change", 1)[1].split("## What to determine", 1)[0].strip()
t0 = time.time()
run = Run(f"{EXP}/record", change, f"{EXP}/runs/cascade-1", log=lambda *a: print(*a, flush=True))
run.investigate()
run.expand(2)
for _ in range(2):
    failed = run.verify_evidence()
    if not failed:
        break
    for f in failed:
        f["problem"] = "quote not found in the record or not on the page given"
    run.reinvestigate(failed, "evidence")
for f in run.findings:
    if f["status"] in ("proposed", "relocated") and not f.get("evidence_ok"):
        f["status"] = "uncertain"
keep = [f for f in run.findings if f["status"] in ("verified", "relocated")]
json.dump({"affected": keep, "uncertain": [f for f in run.findings if f["status"] == "uncertain"], "unaffected_checked": run.unaffected,
           "notes": f"cascade discovery loop; {len(run.findings)} findings, {len(keep)} verified"}, open(f"{EXP}/runs/cascade-1.json", "w"), indent=1, default=str)
calls = [e["payload"] for e in run.receipt.of_kind("model_call")]
json.dump({"wall_secs": round(time.time() - t0, 1), "calls": len(calls),
           "tokens": {k: sum(c["tokens"][k] for c in calls) for k in ("input", "cached", "output")}, "cost_usd_list": round(run.cost, 4)},
          open(f"{EXP}/runs/cascade-1.log.json", "w"), indent=1)
run.receipt.save(f"{EXP}/runs/cascade-1.receipt.json")
print("done", EXP, len(keep), "verified", round(run.cost, 4), "USD", round(time.time() - t0), "s")
