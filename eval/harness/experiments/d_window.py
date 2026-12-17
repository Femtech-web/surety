"""Restricted-context sweep: the same open-ended task run inside each ~130K-token window of the record; one sweep is the
union over windows. Usage: python3 -I d_window.py --exp <dir> --sweep <n> [--window-chars 500000] [--concurrency 2]"""
import argparse, concurrent.futures as cf, json, os, re, sys, time
# Historical experiment code, kept as run. It imports the earlier prototype (CASCADE_DIR) and a tools folder (HOLDOUT_TOOLS).
sys.path.insert(0, os.environ.get("CASCADE_DIR", "../cascade"))
from cascade import subq  # noqa: E402

SYSTEM = "You are evaluating the downstream impact of a change in a large regulatory record. Follow the task exactly and output only the JSON object."


def windows(root, limit):
    out, tables = [], []
    for d, _, fs in os.walk(root):
        for f in sorted(fs):
            p = os.path.join(d, f); rel = os.path.relpath(p, root); t = open(p, encoding="utf-8", errors="replace").read()
            if "[[Page" not in t:
                tables.append(f"===== FILE: {rel} =====\n{t}"); continue
            parts = re.split(r"(?=\[\[Page \d+\]\])", t); buf = ""
            for part in parts:
                if len(buf) + len(part) > limit and buf:
                    out.append(f"===== FILE: {rel} (excerpt) =====\n{buf}"); buf = ""
                buf += part
            if buf: out.append(f"===== FILE: {rel} (excerpt) =====\n{buf}")
    buf = ""
    for t in tables:
        if len(buf) + len(t) > limit and buf:
            out.append(buf); buf = ""
        buf += t + "\n\n"
    if buf: out.append(buf)
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--exp", required=True); ap.add_argument("--sweep", type=int, required=True)
    ap.add_argument("--window-chars", type=int, default=500_000); ap.add_argument("--concurrency", type=int, default=2)
    a = ap.parse_args()
    task = open(f"{a.exp}/task.md").read()
    ws = windows(f"{a.exp}/record", a.window_chars)

    def run(i):
        msgs = [{"role": "system", "content": SYSTEM},
                {"role": "user", "content": "EXCERPT OF THE RECORD:\n" + ws[i] + "\n\n" + task +
                 "\n\nCONDITION: you see only this excerpt of the record (one window of a larger record). Report only locations inside this excerpt."}]
        try:
            res, call = subq.savant(msgs, effort="high", max_tokens=60_000, cache_key=f"win-{os.path.basename(a.exp)}-{i}")
            return i, subq.parse_json(res["text"]), call
        except Exception as e:
            return i, {}, {"error": repr(e)[:300], "cost_usd": 0, "tokens": {"input": 0, "cached": 0, "output": 0}, "secs": 0}

    t0 = time.time(); merged = {"affected": [], "unaffected_checked": [], "uncertain": []}; calls = []
    with cf.ThreadPoolExecutor(a.concurrency) as ex:
        for i, r, call in ex.map(run, range(len(ws))):
            calls.append({"window": i, **call})
            for k in merged:
                merged[k] += [x for x in r.get(k) or [] if isinstance(x, dict)]
    merged["notes"] = f"restricted sweep {a.sweep}: {len(ws)} windows"
    os.makedirs(f"{a.exp}/runs", exist_ok=True)
    json.dump(merged, open(f"{a.exp}/runs/window-{a.sweep}.json", "w"), indent=1)
    log = {"wall_secs": round(time.time() - t0, 1), "windows": len(ws), "errors": sum(1 for c in calls if c.get("error")),
           "tokens": {k: sum(c["tokens"][k] for c in calls) for k in ("input", "cached", "output")}, "cost_usd_list": round(sum(c["cost_usd"] for c in calls), 4)}
    json.dump(log, open(f"{a.exp}/runs/window-{a.sweep}.log.json", "w"), indent=1)
    print(a.exp, a.sweep, len(merged["affected"]), "affected", log, flush=True)


if __name__ == "__main__":
    main()
