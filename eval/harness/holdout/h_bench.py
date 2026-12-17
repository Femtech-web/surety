"""Independent re-implementation of the Atropos Nightshift long-context benchmark (planting, rendering, task, scoring),
from its published source read as text. Their spec and corpus are used as data only; none of their code is executed.

  python3 -I h_bench.py prepare <nightshift repo> <out>
  python3 -I h_bench.py score <out> <answer.md> [...]
"""
import hashlib, json, os, re, shutil, sys

SYSTEM = (
    "You are a careful research analyst. You receive a corpus of documents. Each document starts with a "
    "`=== <path> ===` header and every line carries a `<line>| ` prefix. Answer only from the corpus. "
    "Back every statement with its exact source as `path:line` or `path:start-end`, using the path from the "
    "header and the number before the line. If the corpus does not say something, or you are unsure, say so "
    "plainly; never invent a document, an article number or a quote. `[MASK:...]` marks a value that was "
    "hidden before sending."
)
EVIDENCE_RULES = (
    "Each evidence item is {\"location\": \"path:line\" or \"path:start-end\", \"quote\": \"verbatim text from "
    "those lines without the line-number prefix, at least 20 characters\"}. Quotes are checked by a machine "
    "against the corpus; a quote that is not verbatim counts as a failed citation."
)
TASK = """Some passages in this corpus were edited so that two different documents now make incompatible
statements about the same specific subject (for example the same named register, body, scheme, deadline,
threshold or amount). Find every such contradiction pair you can see.

Rules: report a pair only when both passages are in the corpus you were given, and cite both. Do not use
outside knowledge of the real law. Differences that the texts themselves explain (a different scope, an
amendment, a different regime) are not contradictions.

Answer with one ```json block: {{"contradictions": [{{"subject": "...", "claim": "how the two statements
conflict", "evidence": [{{"location": "path:line", "quote": "..."}}, {{"location": "path:line", "quote": "..."}}]}}]}}
with at most 60 items. {evidence_rules}"""
SPEC_SHA = "b4fadc2d1d9fa43edd1a5be2388ee653604c6462ad3f2a91eb7e1f3ca93429f5"


def _lines(path):
    text = open(path, encoding="utf-8").read()
    return (text[:-1] if text.endswith("\n") else text).split("\n")


def prepare(repo, out):
    spec_path = f"{repo}/examples/eu-sme-rulebook/bench/planted.json"
    assert hashlib.sha256(open(spec_path, "rb").read()).hexdigest() == SPEC_SHA, "spec fingerprint mismatch"
    items = json.load(open(spec_path))["items"]
    src, dst = f"{repo}/examples/eu-sme-rulebook/corpus", f"{out}/corpus"
    if os.path.exists(dst): shutil.rmtree(dst)
    shutil.copytree(src, dst)
    by_doc = {}
    for item in items:
        for half in ("a", "b"):
            h = item[half]; lines = _lines(f"{dst}/{h['doc']}")
            idx = next(n for n, s in enumerate(lines) if s == h["anchor"])
            by_doc.setdefault(h["doc"], []).append((idx, item["id"], half, h["text"]))
    placed = {i["id"]: {} for i in items}
    for doc, inserts in by_doc.items():
        lines = _lines(f"{dst}/{doc}"); inserts.sort()
        for off, (idx, iid, half, text) in enumerate(inserts):
            placed[iid][half] = {"doc": doc, "line": idx + 2 + off}
        for idx, _, _, text in sorted(inserts, reverse=True):
            lines.insert(idx + 1, text)
        open(f"{dst}/{doc}", "w", encoding="utf-8").write("\n".join(lines) + "\n")
    meta = {"spec_sha256": SPEC_SHA, "items": {i["id"]: {**placed[i["id"]], "bucket": i["bucket"], "subject": i["subject"]} for i in items}}
    json.dump(meta, open(f"{out}/placement.json", "w"), indent=1)
    print("prepared", len(items), "items;", len(os.listdir(dst)), "documents")


def load(out):
    root = f"{out}/corpus"
    return [(os.path.relpath(p, root), _lines(p)) for p in sorted(os.path.join(d, f) for d, _, fs in os.walk(root) for f in fs if f.endswith(".txt"))]


def render(docs):
    return "\n".join("=== " + p + " ===\n" + "\n".join(f"{i}| {s}" for i, s in enumerate(lines, 1)) + "\n" for p, lines in docs)


def extract_json(answer):
    for block in reversed(re.findall(r"```(?:json)?\s*\n(.*?)```", answer, re.S)):
        try: return json.loads(block)
        except json.JSONDecodeError: continue
    i, j = answer.find("{"), answer.rfind("}")
    if 0 <= i < j:
        try: return json.loads(answer[i:j + 1])
        except json.JSONDecodeError: pass
    return None


_LOC = re.compile(r"(.+?):(\d+)(?:\s*[-–]\s*L?(\d+))?")
_norm = lambda s: re.sub(r"\s+", " ", s).strip().lower()


def _span(loc):
    m = _LOC.fullmatch(str(loc or "").strip().strip("`"))
    return (m.group(1).split("/")[-1], int(m.group(2)), int(m.group(3) or m.group(2))) if m else None


def _matches(f, half, slack=2):
    for e in f.get("evidence") or []:
        s = _span(e.get("location")) if isinstance(e, dict) else None
        if s and s[0] == half["doc"] and s[1] - slack <= half["line"] <= s[2] + slack:
            return True
    return False


def _verify(e, lines, window=3):
    s = _span(e.get("location"))
    quote = _norm(re.sub(r"(?m)^\s*\d+\|\s?", "", str(e.get("quote") or "")).strip("`\"'“”„"))
    if not s or s[0] not in lines or len(quote) < 8: return False
    a, b = s[1], s[2]
    if not (1 <= a <= b <= len(lines[s[0]])): return False
    span = _norm(" ".join(lines[s[0]][max(0, a - 1 - window):b + window]))
    return all(p in span for p in re.split(r"\s*(?:\.\.\.|…)\s*", quote) if p)


def score_findings(out, findings):
    meta = json.load(open(f"{out}/placement.json"))
    lines = {p.split("/")[-1]: ls for p, ls in load(out)}
    found, other = set(), 0
    for f in findings:
        hit = False
        for iid, it in meta["items"].items():
            a, b = _matches(f, it["a"]), _matches(f, it["b"])
            if a and b: found.add(iid); hit = True
            elif a or b: hit = True
        other += not hit
    quotes = [_verify(e, lines) for f in findings for e in (f.get("evidence") or []) if isinstance(e, dict)]
    return {"found_ids": sorted(found), "found": len(found), "reported": len(findings), "other_reports": other,
            "quotes_verified": f"{sum(quotes)}/{len(quotes)}"}


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "prepare": prepare(sys.argv[2], sys.argv[3])
    elif cmd == "score":
        for p in sys.argv[3:]:
            data = extract_json(open(p).read()) or {}
            print(os.path.basename(p), score_findings(sys.argv[2], [x for x in data.get("contradictions") or [] if isinstance(x, dict)]))
