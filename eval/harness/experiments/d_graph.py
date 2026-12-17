"""Chunked dependency-graph arm: the same model with short context only.

Stage 1 builds a dependency graph excerpt by excerpt (the change is not shown, as in a provenance index built ahead of
time). Stage 2 seeds the nodes the change touches directly. Stage 3 walks the graph in rounds: each round asks which
other nodes take any already-affected node as an input. Every call sees at most one excerpt or the compact node list.

Usage: python3 -I d_graph.py --exp <exp dir> [--concurrency 6]
Outputs <exp>/runs/graph-1.json (findings in the common schema), graph-nodes.json and graph-1.log.json.
"""
import argparse, concurrent.futures as cf, json, os, re, ssl, time, urllib.request

SSL_CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)
BASE, MODEL = "https://api.subq.ai/v1", "subq-savant-1.4"
CHUNK_CHARS, TABLE_CHARS = 200_000, 60_000

EXTRACT = """You are building a dependency graph of a long regulatory record, one excerpt at a time.
From the excerpt below, extract up to 80 nodes: published quantities, tables and value-bearing statements, prioritising
values that are computed (factors, rates, thresholds, counts, totals, table columns) over values merely cited.
For each node give:
- name: a descriptive canonical name another reader could match (e.g. "FY 2027 operating outlier fixed-loss threshold");
- page: the page of the nearest preceding [[Page N]] marker (null for table files without markers);
- quote: a verbatim quote (at most 200 characters) from the excerpt containing the value or statement;
- inputs: names of the data, factors or quantities it is computed from or depends on, as the excerpt describes them
  (they may be defined outside this excerpt).
Output only JSON: {"nodes": [{"name": "...", "page": 0, "quote": "...", "inputs": ["..."]}]}

EXCERPT ({label}):
"""
SEED = """Below is a dependency graph extracted from a regulatory record (one line per node: id | name | inputs).
A change has occurred:
{change}
Which nodes are DIRECTLY affected, i.e. their published value is computed from the changed data or classifications
(not through another listed node)? Output only JSON: {{"seeds": ["id", ...], "why": "..."}}

NODES:
{nodes}"""
WALK = """Below is a dependency graph extracted from a regulatory record (one line per node: id | name | inputs).
These nodes are already known to change: {affected}
Which OTHER nodes take any of the changed nodes (or the data behind them) as an input, so that their published value
must also change? Output only JSON: {{"affected": ["id", ...]}} (an empty list if none).

NODES:
{nodes}"""


def call(key, prompt, effort="low", max_tokens=40000):
    body = {"model": MODEL, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens, "stream": True,
            "stream_options": {"include_usage": True}, "reasoning_effort": effort}
    for attempt in range(3):
        try:
            req = urllib.request.Request(BASE + "/chat/completions", data=json.dumps(body).encode(),
                                         headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
            out, usage, t0 = [], None, time.time()
            with urllib.request.urlopen(req, timeout=900, context=SSL_CTX) as r:
                for raw in r:
                    line = raw.decode("utf-8", "replace").strip()
                    if not line.startswith("data:") or line[5:].strip() == "[DONE]": continue
                    ev = json.loads(line[5:])
                    if ev.get("usage"): usage = ev["usage"]
                    for ch in ev.get("choices", []):
                        if ch.get("delta", {}).get("content"): out.append(ch["delta"]["content"])
            return "".join(out), usage or {}, time.time() - t0
        except Exception as e:
            err = repr(e); time.sleep(20 * (attempt + 1))
    return "", {"error": err}, 0.0


def parse(text):
    m = re.search(r"\{.*\}", text or "", re.S)
    try: return json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError: return {}


def chunks(root):
    out = []
    for d, _, fs in os.walk(root):
        for f in sorted(fs):
            p = os.path.join(d, f); rel = os.path.relpath(p, root); t = open(p, encoding="utf-8", errors="replace").read()
            if "[[Page" in t:
                parts = re.split(r"(?=\[\[Page \d+\]\])", t); buf = ""
                for part in parts:
                    if len(buf) + len(part) > CHUNK_CHARS and buf:
                        out.append((rel, buf)); buf = ""
                    buf += part
                if buf: out.append((rel, buf))
            else:
                out.append((rel, t[:TABLE_CHARS] + ("\n[... table truncated ...]" if len(t) > TABLE_CHARS else "")))
    return out


def compact(nodes):
    return "\n".join(f"{n['id']} | {n['name']} | {'; '.join(n.get('inputs') or [])}" for n in nodes)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--exp", required=True); ap.add_argument("--concurrency", type=int, default=6)
    a = ap.parse_args(); key = os.environ["SUBQ_API_KEY"]
    task = open(f"{a.exp}/task.md").read()
    change = task.split("## The change", 1)[1].split("## What to determine", 1)[0].strip()
    os.makedirs(f"{a.exp}/runs", exist_ok=True)
    log = {"calls": [], "t0": time.time()}
    cs = chunks(f"{a.exp}/record")

    def extract(i):
        rel, text = cs[i]
        out, usage, secs = call(key, EXTRACT.replace("{label}", rel) + text)
        return i, parse(out).get("nodes") or [], usage, secs

    nodes = []
    with cf.ThreadPoolExecutor(a.concurrency) as ex:
        for i, ns, usage, secs in ex.map(extract, range(len(cs))):
            log["calls"].append({"stage": "extract", "chunk": i, "file": cs[i][0], "secs": round(secs, 1), "usage": usage, "nodes": len(ns)})
            for n in ns:
                if isinstance(n, dict) and n.get("name"):
                    n["file"] = cs[i][0]; n["id"] = f"n{len(nodes)}"; nodes.append(n)
    json.dump(nodes, open(f"{a.exp}/runs/graph-nodes.json", "w"), indent=1)
    listing = compact(nodes)

    out, usage, secs = call(key, SEED.format(change=change, nodes=listing), effort="high", max_tokens=60000)
    log["calls"].append({"stage": "seed", "secs": round(secs, 1), "usage": usage})
    byid = {n["id"]: n for n in nodes}
    affected = {s for s in parse(out).get("seeds") or [] if s in byid}
    frontier, rounds = set(affected), 0
    while frontier and rounds < 6:
        rounds += 1
        names = "; ".join(f"{i} ({byid[i]['name']})" for i in sorted(affected))
        out, usage, secs = call(key, WALK.format(affected=names, nodes=listing), effort="high", max_tokens=60000)
        new = {s for s in parse(out).get("affected") or [] if s in byid} - affected
        log["calls"].append({"stage": f"walk-{rounds}", "secs": round(secs, 1), "usage": usage, "new": len(new)})
        affected |= new; frontier = new

    findings = [{"location": {"page": byid[i].get("page"), "table_file": None if byid[i].get("page") else byid[i]["file"]},
                 "artifact": byid[i]["name"], "what_changes": "", "scope": "", "dependency_path": [],
                 "evidence": [{"page": byid[i].get("page"), "quote": byid[i].get("quote", "")}], "confidence": None}
                for i in sorted(affected, key=lambda x: int(x[1:]))]
    json.dump({"affected": findings, "unaffected_checked": [], "uncertain": [], "notes": f"{len(nodes)} nodes, {len(affected)} affected, {rounds} walk rounds"},
              open(f"{a.exp}/runs/graph-1.json", "w"), indent=1)
    u = [c.get("usage") or {} for c in log["calls"]]
    inp = sum(x.get("prompt_tokens", 0) for x in u); cached = sum((x.get("prompt_tokens_details") or {}).get("cached_tokens", 0) for x in u)
    outp = sum(x.get("completion_tokens", 0) for x in u)
    log.update({"wall_secs": round(time.time() - log.pop("t0"), 1), "tokens": {"input": inp, "cached": cached, "output": outp},
                "cost_usd_list": round((inp - cached) * 1e-7 + cached * 1e-8 + outp * 5e-7, 4), "chunks": len(cs), "nodes": len(nodes), "affected": len(affected)})
    json.dump(log, open(f"{a.exp}/runs/graph-1.log.json", "w"), indent=1)
    print(a.exp, {k: log[k] for k in ("wall_secs", "tokens", "cost_usd_list", "chunks", "nodes", "affected")}, flush=True)


if __name__ == "__main__":
    main()
