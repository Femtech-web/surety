"""D3: Savant completes a Codex run's list (see PREREG-D3.md). Usage: python3 -I d3_complete.py <exp dir> <codex json> <repo>"""
import json, os, sys, time
EXP, CODEX, REPO = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, REPO)
from cascade.agent import Run  # noqa: E402
task = open(f"{EXP}/task.md").read()
change = task.split("## The change", 1)[1].split("## What to determine", 1)[0].strip()
tag = os.path.basename(CODEX).replace(".json", "")
run = Run(f"{EXP}/record", change, f"{EXP}/runs/d3-{tag}", log=lambda *a: print(*a, flush=True))
for i, f in enumerate(x for x in json.load(open(CODEX)).get("affected", []) if isinstance(x, dict)):
    f.update(id=f"K{i + 1:03d}", status="verified", origin="codex"); run.findings.append(f)
t0 = time.time()
n0 = len(run.findings)
run.expand(1)
added = run.findings[n0:]
json.dump({"affected": added, "notes": f"Savant additions to {tag}"}, open(f"{EXP}/runs/d3-{tag}.json", "w"), indent=1, default=str)
json.dump({"wall_secs": round(time.time() - t0, 1), "cost_usd_list": round(run.cost, 4)}, open(f"{EXP}/runs/d3-{tag}.log.json", "w"))
print("done", EXP, tag, len(added), "added", round(run.cost, 4))
