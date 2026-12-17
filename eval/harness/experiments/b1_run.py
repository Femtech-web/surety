"""Run change-impact arms against any OpenAI-compatible endpoint (SubQ, OpenAI, Anthropic or Gemini compat).

Arms:
  full    whole record in one request
  agent   tool loop (search / read_pages / read_lines) over the same record; restricted context per call
  nodocs  task and inventory only

Usage:
  python3 -I scripts/b1_run.py --exp <exp dir> --arm full --base https://api.subq.ai/v1 --model subq-savant-1.4 --key-env SUBQ_API_KEY --runs 3
The answer key is never read here. Outputs: <exp>/runs/<model>-<arm>-<n>.json and .log.json
"""
import argparse, json, math, os, re, ssl, sys, time, urllib.request
from collections import Counter

SSL_CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)


def call(base, key, model, messages, tools=None, effort="high", max_tokens=100000, cache_key=None):
    """Streaming chat completion; returns a non-streaming-shaped dict plus timing."""
    body = {"model": model, "messages": messages, "max_tokens": max_tokens, "stream": True, "stream_options": {"include_usage": True}}
    if "subq" in base: body["reasoning_effort"] = effort
    if cache_key: body["prompt_cache_key"] = cache_key
    if tools: body["tools"] = tools
    req = urllib.request.Request(base.rstrip("/") + "/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    t0 = time.time(); ttft = None; content = []; calls = {}; usage = None; finish = None
    with urllib.request.urlopen(req, timeout=900, context=SSL_CTX) as r:
        for raw in r:
            line = raw.decode("utf-8", "replace").strip()
            if not line.startswith("data:"): continue
            data = line[5:].strip()
            if data == "[DONE]": break
            ev = json.loads(data)
            if ev.get("usage"): usage = ev["usage"]
            for ch in ev.get("choices", []):
                d = ch.get("delta", {})
                if ttft is None and (d.get("content") or d.get("reasoning") or d.get("tool_calls")): ttft = time.time() - t0
                if d.get("content"): content.append(d["content"])
                for tc in d.get("tool_calls") or []:
                    slot = calls.setdefault(tc.get("index", 0), {"id": "", "type": "function", "function": {"name": "", "arguments": ""}})
                    if tc.get("id"): slot["id"] = tc["id"]
                    fn = tc.get("function") or {}
                    slot["function"]["name"] += fn.get("name") or ""
                    slot["function"]["arguments"] += fn.get("arguments") or ""
                if ch.get("finish_reason"): finish = ch["finish_reason"]
    msg = {"role": "assistant", "content": "".join(content)}
    if calls: msg["tool_calls"] = [calls[i] for i in sorted(calls)]
    return {"choices": [{"message": msg, "finish_reason": finish}], "usage": usage, "ttft": ttft}, time.time() - t0


class Record:
    def __init__(self, root):
        self.files = {}
        for dirpath, _, names in os.walk(root):
            for n in sorted(names):
                p = os.path.join(dirpath, n)
                self.files[os.path.relpath(p, root)] = open(p, encoding="utf-8", errors="replace").read()
        self.pages = {f: [(m.start(), int(m.group(1))) for m in re.finditer(r"\[\[Page (\d+)\]\]", t)] for f, t in self.files.items()}

    def page_of(self, f, pos):
        last = None
        for s, p in self.pages[f]:
            if s > pos: break
            last = p
        return last

    def search(self, pattern, max_hits=25):
        hits = []
        for f, t in self.files.items():
            for m in re.finditer(pattern, t, re.I):
                hits.append({"file": f, "page": self.page_of(f, m.start()), "snippet": re.sub(r"\s+", " ", t[max(0, m.start() - 220):m.end() + 220])})
                if len(hits) >= max_hits: return hits
        return hits

    def read_pages(self, f, first, last):
        pg = self.pages.get(f) or []
        if not pg: return "no page markers in this file; use read_lines"
        last = min(last, first + 4)
        starts = [s for s, p in pg if first <= p <= last]
        if not starts: return "pages not found"
        after = [s for s, p in pg if p > last]
        return self.files[f][starts[0]:after[0] if after else len(self.files[f])]

    def read_lines(self, f, start, count):
        lines = self.files.get(f, "").splitlines()
        return "\n".join(lines[start:start + min(count, 200)])

    def full_text(self):
        return "\n\n".join(f"===== FILE: {f} =====\n{t}" for f, t in self.files.items())


def bm25_context(files, question, budget=400_000, size=6000):
    chunks = [(f, i, t[i:i + size]) for f, t in sorted(files.items()) for i in range(0, len(t), size)]
    tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
    docs = [Counter(tok(c[2])) for c in chunks]
    df = Counter(w for d in docs for w in d); n = len(docs); avg = sum(sum(d.values()) for d in docs) / n
    q = tok(question)
    def score(d):
        L = sum(d.values()); s = 0.0
        for w in q:
            if w in d:
                idf = math.log(1 + (n - df[w] + 0.5) / (df[w] + 0.5))
                s += idf * d[w] * 2.2 / (d[w] + 1.2 * (0.25 + 0.75 * L / avg))
        return s
    ranked = sorted(range(n), key=lambda i: -score(docs[i])); picked, used = [], 0
    for i in ranked:
        if used + len(chunks[i][2]) > budget: break
        picked.append(i); used += len(chunks[i][2])
    picked.sort()
    return "\n\n".join(f"===== FILE: {chunks[i][0]} (excerpt at character {chunks[i][1]}) =====\n{chunks[i][2]}" for i in picked)


TOOLS = [
    {"type": "function", "function": {"name": "search", "description": "Case-insensitive regex search across all record files. Returns file, page and snippet.",
     "parameters": {"type": "object", "properties": {"pattern": {"type": "string"}}, "required": ["pattern"], "additionalProperties": False}}},
    {"type": "function", "function": {"name": "read_pages", "description": "Read pages first..last (max 5) of a record file with [[Page N]] markers.",
     "parameters": {"type": "object", "properties": {"file": {"type": "string"}, "first": {"type": "integer"}, "last": {"type": "integer"}}, "required": ["file", "first", "last"], "additionalProperties": False}}},
    {"type": "function", "function": {"name": "read_lines", "description": "Read up to 200 lines of a record file (useful for tables).",
     "parameters": {"type": "object", "properties": {"file": {"type": "string"}, "start": {"type": "integer"}, "count": {"type": "integer"}}, "required": ["file", "start", "count"], "additionalProperties": False}}},
]


def extract_json(text):
    m = re.search(r"\{.*\}", text or "", re.S)
    if not m: return None
    try: return json.loads(m.group(0))
    except json.JSONDecodeError: return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--exp", required=True); ap.add_argument("--arm", required=True, choices=["full", "agent", "nodocs", "rag"])
    ap.add_argument("--base", required=True); ap.add_argument("--model", required=True)
    ap.add_argument("--key-env", required=True); ap.add_argument("--runs", type=int, default=1); ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--effort", default="high"); ap.add_argument("--max-steps", type=int, default=50); ap.add_argument("--max-tokens", type=int, default=100000)
    a = ap.parse_args()
    key = os.environ[a.key_env]
    task = open(f"{a.exp}/task.md").read()
    inv = open(f"{a.exp}/inventory.json").read() if os.path.exists(f"{a.exp}/inventory.json") else "(none: the task defines what to decide)"
    rec = Record(f"{a.exp}/record")
    os.makedirs(f"{a.exp}/runs", exist_ok=True)
    sysmsg = "You are evaluating the downstream impact of a change in a large regulatory record. Follow the task exactly and output only the JSON object."
    for n in range(a.start, a.start + a.runs):
        log = {"arm": a.arm, "model": a.model, "run": n, "calls": [], "tool_calls": 0}
        if a.arm == "nodocs":
            user = task + "\n\nCONDITION: no documents. Answer from your own knowledge only; give no quotes.\n\ninventory.json:\n" + inv
        elif a.arm == "rag":
            change = task.split("## The change", 1)[1].split("## What to determine", 1)[0]
            user = ("RETRIEVED EXCERPTS OF THE RECORD (BM25 top passages for the change, about 100K tokens, in record order):\n" + bm25_context(rec.files, change)
                    + "\n\n" + task + "\n\nCONDITION: you see only the retrieved excerpts above, selected by keyword search on the change description.\n\ninventory.json:\n" + inv)
        elif a.arm == "full":
            user = "THE RECORD:\n" + rec.full_text() + "\n\n" + task + "\n\nCONDITION: the whole record is above.\n\ninventory.json:\n" + inv
        else:
            user = task + "\n\nCONDITION: you can access the record only through the tools search, read_pages and read_lines. Record files: " + ", ".join(rec.files) + "\n\ninventory.json:\n" + inv
        msgs = [{"role": "system", "content": sysmsg}, {"role": "user", "content": user}]
        final, t0 = None, time.time()
        steps = a.max_steps if a.arm == "agent" else 1
        for step in range(steps):
            out = None
            for attempt in range(4):
                try:
                    out, secs = call(a.base, key, a.model, msgs, TOOLS if a.arm == "agent" else None, a.effort, a.max_tokens, cache_key=f"{os.path.basename(a.exp)}-{a.arm}")
                    break
                except Exception as e:
                    log["calls"].append({"error": repr(e), "attempt": attempt + 1})
                    time.sleep(45 * (attempt + 1))
            if out is None: break
            log["calls"].append({"secs": round(secs, 1), "ttft": out.get("ttft"), "usage": out.get("usage"), "finish": out["choices"][0].get("finish_reason")})
            m = out["choices"][0]["message"]
            if a.arm == "agent" and m.get("tool_calls") and step < steps - 1:
                msgs.append({"role": "assistant", "content": m.get("content") or "", "tool_calls": m["tool_calls"]})
                for tc in m["tool_calls"]:
                    log["tool_calls"] += 1
                    try:
                        args = json.loads(tc["function"]["arguments"] or "{}"); fn = tc["function"]["name"]
                        res = rec.search(args["pattern"]) if fn == "search" else rec.read_pages(args["file"], args["first"], args["last"]) if fn == "read_pages" else rec.read_lines(args["file"], args["start"], args["count"])
                    except Exception as e:
                        res = f"tool error: {e!r}"
                    msgs.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(res)[:50000]})
                continue
            if a.arm == "agent" and m.get("tool_calls"):
                msgs.append({"role": "user", "content": "Step limit reached. Output the final JSON now."})
                out, secs = call(a.base, key, a.model, msgs, None, a.effort, a.max_tokens)
                log["calls"].append({"secs": round(secs, 1), "usage": out.get("usage"), "finish": out["choices"][0].get("finish_reason")})
                m = out["choices"][0]["message"]
            final = extract_json(m.get("content"))
            if final is None: log["raw_tail"] = (m.get("content") or "")[-2000:]
            break
        log["wall_secs"] = round(time.time() - t0, 1)
        u = [c.get("usage") or {} for c in log["calls"]]
        inp = sum(x.get("prompt_tokens", 0) for x in u); cached = sum((x.get("prompt_tokens_details") or {}).get("cached_tokens", 0) for x in u)
        outp = sum(x.get("completion_tokens", 0) for x in u)
        log["tokens"] = {"input": inp, "cached": cached, "output": outp}
        if "subq" in a.base: log["cost_usd_list"] = round((inp - cached) * 0.10e-6 + cached * 0.01e-6 + outp * 0.50e-6, 4)
        tag = f"{a.exp}/runs/{a.model.replace('/', '_')}-{a.arm}-{n}"
        json.dump(final or {"error": "no json"}, open(tag + ".json", "w"), indent=1)
        json.dump(log, open(tag + ".log.json", "w"), indent=1)
        print(tag, json.dumps({k: log[k] for k in ("wall_secs", "tokens", "tool_calls")}), log.get("cost_usd_list"), "ok" if final else "NO JSON", flush=True)


if __name__ == "__main__":
    main()
