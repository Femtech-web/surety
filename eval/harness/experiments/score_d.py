"""Score Experiment D (open-ended, no inventory) after unsealing. Usage: python3 -I score_d.py <exp-d dir> <key.json> <cascade repo>"""
import glob, json, os, re, sys

D, KEY, REPO = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, REPO)
from cascade.compare import adjudication_queue, jaccard, locations, score  # noqa: E402
from cascade.corpus import Corpus  # noqa: E402
from cascade.evidence import QuoteIndex  # noqa: E402

key = json.load(open(KEY))
ROOT_TERMS = {"orig": [r"250078", r"360068", r"Rural Emergency Hospital", r"\bREHs?\b", r"412\.103", r"\b25060\b"],
              "ren": [r"250078", r"360068", r"Standby Clinic", r"\bSBCs?\b", r"712\.103", r"\b25060\b"]}
ARMS = [("Savant full context", "subq-savant-1.4-full-*.json"), ("Savant + BM25 retrieval (100K)", "subq-savant-1.4-rag-*.json"),
        ("Savant chunked dependency graph", "graph-1.json"), ("Snap page screening (p>=0.5)", "snap-1.json"), ("Codex search agent", "codex-[0-9].json")]


def lexical(corpus, terms):
    pages = set()
    for doc in corpus.paged_docs():
        for t in terms:
            for m in re.finditer(t, doc.text):
                pages.add(doc.page_at(m.start()))
    return {"affected": [{"location": {"page": p}} for p in sorted(x for x in pages if x)]}


def cost(path):
    lg = path.replace(".json", ".log.json")
    if not os.path.exists(lg): return None
    d = json.load(open(lg))
    return {k: d.get(k) for k in ("wall_secs", "tokens", "cost_usd_list")}


out, queue_in = {}, {}
for v in ("orig", "ren"):
    corpus = Corpus.load(f"{D}/{v}/record"); index = QuoteIndex(corpus)
    runs = [("Lexical reach (root terms)", "lexical", lexical(corpus, ROOT_TERMS[v]))]
    for name, pat in ARMS:
        for f in sorted(x for x in glob.glob(f"{D}/{v}/runs/{pat}") if not x.endswith((".log.json", ".probs.json"))):
            runs.append((name, os.path.basename(f), json.load(open(f))))
    print(f"\n######## {v}")
    pagesets = {}
    for name, fname, run in runs:
        if "affected" not in run:
            print(f"  {name} [{fname}]: NO OUTPUT {str(run)[:120]}"); continue
        r = score(run, key, corpus, index); r["cost"] = cost(f"{D}/{v}/runs/{fname}")
        out[f"{v}/{name}/{fname}"] = r
        pagesets[f"{name}/{fname}"] = locations(run, corpus)[0]
        queue_in[f"{v}:{name}/{fname}"] = pagesets[f"{name}/{fname}"]
        print(f"  {name} [{fname}]: groups {r['group_recall']} | keyword-free {r['keyword_free_recall']} | flagged {r['pages_flagged']} "
              f"(listed {r['pages_listed']}, unlisted {r['pages_unlisted']}, precision vs notice {r['page_precision_vs_notice']}) | tables {r['tables_affected_found']} false {r['tables_false']} | quotes {r['quotes_verified']} | {r['cost']}")
    full = [k for k in pagesets if k.startswith("Savant full context/")]
    if len(full) == 2:
        out[f"{v}/repeatability_full"] = jaccard(pagesets[full[0]], pagesets[full[1]]); print("  repeatability (Jaccard, full runs):", out[f"{v}/repeatability_full"])
    pp = f"{D}/{v}/runs/snap-1.probs.json"
    if os.path.exists(pp):
        probs = json.load(open(pp)); sweep = {}
        for th in (0.05, 0.1, 0.2, 0.3, 0.5):
            pages = {int(k.split(":p")[1]) for k, p in probs.items() if ":p" in k and p is not None and p >= th}
            r = score({"affected": [{"location": {"page": p}} for p in pages]}, key, corpus, index)
            sweep[th] = {k: r[k] for k in ("group_recall", "keyword_free_recall", "pages_flagged", "page_precision_vs_notice")}
        out[f"{v}/snap_sweep"] = sweep; print("  Snap threshold sweep:", sweep)
    queue = adjudication_queue({k.split(":", 1)[1]: s for k, s in queue_in.items() if k.startswith(v + ":")}, key, corpus)
    out[f"{v}/adjudication_queue"] = queue
    print(f"  unlisted pages to adjudicate: {len(queue)}; with restated corrected values: {sum(1 for q in queue if q['restated_old_values'])}")
json.dump(out, open(f"{D}/scores.json", "w"), indent=1)
