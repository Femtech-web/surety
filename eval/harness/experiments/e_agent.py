"""Run the adaptive assurance agent on a case. Usage:
  python3 -I e_agent.py ipps <exp-e case dir> <out.json> [--budget 0.6]
  python3 -I e_agent.py holdout <holdout run dir> <out.json> [--budget 0.8]
The agent never sees answer keys; scoring is separate (e_score.py).
"""
import json, os, re, sys
# Historical experiment code, kept as run. It imports the earlier prototype (CASCADE_DIR) and a tools folder (HOLDOUT_TOOLS).
sys.path.insert(0, os.environ.get("CASCADE_DIR", "../cascade"))
sys.path.insert(0, os.environ.get("HOLDOUT_TOOLS", "eval/harness/holdout"))
from cascade import subq  # noqa: E402
from cascade.assure_agent import Adapter, AssuranceAgent  # noqa: E402
from cascade.corpus import Corpus  # noqa: E402
from cascade.evidence import QuoteIndex  # noqa: E402

def savant(messages, **kw):
    import time
    for attempt in range(6):
        try:
            return subq.savant(messages, **kw)
        except subq.SubQError as e:
            print("  retry after", repr(e)[:120], flush=True); time.sleep(60 * (attempt + 1))
    raise SystemExit("Savant unavailable")


IPPS_SYSTEM = "You are evaluating the downstream impact of a change in a large regulatory record. Follow the task exactly and output only the JSON object."


def ipps_adapter(case):
    task = open(f"{case}/task.md").read()
    corpus = Corpus.load(f"{case}/record"); index = QuoteIndex(corpus)
    full = "\n\n".join(f"===== FILE: {f} =====\n{d.text}" for f, d in corpus.docs.items())
    cache = f"{os.path.basename(case.rstrip('/'))}-full"

    def run(lens, known):
        extra = ""
        if lens: extra += "\n\nLENS: " + lens
        if known: extra += ("\n\nThese locations are already established as changing:\n" + known +
                            "\nFind every OTHER location whose published content uses, is computed from, or restates any value at these locations, and must also change. Do not repeat listed locations.")
        user = "THE RECORD:\n" + full + "\n\n" + task + "\n\nCONDITION: the whole record is above." + extra + "\n\ninventory.json:\n(none: the task defines what to decide)"
        res, call = savant([{"role": "system", "content": IPPS_SYSTEM}, {"role": "user", "content": user}], effort="high", max_tokens=100_000, cache_key=cache)
        return subq.parse_json(res["text"]), call

    def items(parsed):
        keys, ok, total = set(), 0, 0
        for f in parsed.get("affected") or []:
            if not isinstance(f, dict): continue
            loc = f.get("location") or {}
            try: page = int(loc.get("page")) if loc.get("page") not in (None, "", 0) else None
            except (TypeError, ValueError): page = None
            key = page or (corpus.table_number(loc.get("table_file") or "") and "T" + corpus.table_number(loc.get("table_file") or ""))
            good = False
            for e in f.get("evidence") or []:
                if isinstance(e, dict) and len(str(e.get("quote", ""))) >= 12:
                    total += 1
                    try: ep = int(e.get("page")) if e.get("page") else None
                    except (TypeError, ValueError): ep = None
                    if index.check(e["quote"], ep).ok(): ok += 1; good = True
            if key and good: keys.add(key)
        return keys, ok, total

    return Adapter(run, items, lambda k: f"page {k}" if isinstance(k, int) else f"table {k[1:]}")


def holdout_adapter(run_dir):
    import h_bench as hb
    docs = hb.load(run_dir); lines = {p.split("/")[-1]: ls for p, ls in docs}
    body = f"<corpus>\n{hb.render(docs)}\n</corpus>\n\n"
    task = hb.TASK.format(evidence_rules=hb.EVIDENCE_RULES)
    registry = []

    def run(lens, known):
        extra = ""
        if lens: extra += "\n\nLENS: " + lens
        if known: extra += "\n\nThese contradiction pairs are already established:\n" + known + "\nFind every OTHER contradiction pair. Do not repeat listed pairs."
        res, call = savant([{"role": "system", "content": hb.SYSTEM}, {"role": "user", "content": body + task + extra}],
                                effort="high", max_tokens=100_000, cache_key="nightshift-holdout-A")
        return hb.extract_json(res["text"]) or {}, call

    def key_of(f):
        halves = []
        for e in (f.get("evidence") or [])[:2]:
            s = hb._span(e.get("location")) if isinstance(e, dict) else None
            if s: halves.append((s[0], s[1]))
        if len(halves) < 2 or halves[0][0] == halves[1][0] and abs(halves[0][1] - halves[1][1]) < 3: return None
        halves.sort()
        for k in registry:
            if all(a[0] == b[0] and abs(a[1] - b[1]) <= 3 for a, b in zip(k, halves)): return k
        k = tuple(halves); registry.append(k); return k

    def items(parsed):
        keys, ok, total = set(), 0, 0
        for f in parsed.get("contradictions") or []:
            if not isinstance(f, dict): continue
            ev = [e for e in (f.get("evidence") or []) if isinstance(e, dict)]
            v = [hb._verify(e, lines) for e in ev]
            ok += sum(v); total += len(v)
            k = key_of(f)
            if k and len(v) >= 2 and all(v[:2]): keys.add(k)
        return keys, ok, total

    return Adapter(run, items, lambda k: f"{k[0][0]}:{k[0][1]} <-> {k[1][0]}:{k[1][1]}")


if __name__ == "__main__":
    kind, case, out = sys.argv[1], sys.argv[2], sys.argv[3]
    budget = float(sys.argv[sys.argv.index("--budget") + 1]) if "--budget" in sys.argv else 0.6
    adapter = ipps_adapter(case) if kind == "ipps" else holdout_adapter(case)
    agent = AssuranceAgent(adapter, budget_usd=budget, log=lambda *a: print(*a, flush=True))
    r = agent.run()
    r["items"] = [list(map(list, k)) if isinstance(k, tuple) else k for k in r["items"]]
    r["investigations"] = [{"family": i.family, "lens": i.lens, "items": sorted(map(str, i.items)), "cost_usd": i.cost_usd, "secs": i.secs,
                            "evidence": [i.evidence_ok, i.evidence_total]} for i in agent.done]
    json.dump(r, open(out, "w"), indent=1, default=str)
    print("done", kind, "certified" if r["certified"] else "refused", len(r["items"]), "items", r["spent_usd"], "USD", r["wall_secs"], "s")
