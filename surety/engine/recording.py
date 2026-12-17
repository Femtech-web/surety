"""Export an investigation as a self-contained recording for the web workspace and for independent verification."""
from __future__ import annotations

import json
import os
import shutil

from ..corpus.corpus import Corpus
from .investigation import Investigation
from .report import build_report

CONTEXT_LINES = 4
CHARS_PER_TOKEN = 3.8


def measured_ratio(inv: Investigation) -> float:
    """Tokens per character, calibrated from the largest recorded whole-record request (falls back to an estimate)."""
    best = 0
    for e in inv.journal.of("run_completed"):
        if e.payload["strategy"]["family"] in ("whole", "lens", "expand"):
            best = max(best, max((c["usage"]["input_tokens"] for c in e.payload["calls"]), default=0))
    return best / (inv.corpus.chars + 4000) if best else 1 / CHARS_PER_TOKEN


def corpus_map(corpus: Corpus, ratio: float = 1 / CHARS_PER_TOKEN) -> dict:
    """Document order, sizes and token offsets, so findings can be drawn at their true positions in the record."""
    docs, offset = [], 0
    for d in corpus.documents:
        chars = sum(len(l) + 1 for l in d.lines)
        docs.append({"path": d.path, "lines": len(d.lines), "start_token": round(offset * ratio),
                     "tokens": round(chars * ratio),
                     "pages": [d.page_at(1), d.page_at(len(d.lines))] if d.page_at(len(d.lines)) else None})
        offset += chars
    return {"name": corpus.name, "sha256": corpus.sha256, "tokens": round(offset * ratio), "documents": docs,
            "tokens_measured": ratio != 1 / CHARS_PER_TOKEN}


def token_position(corpus: Corpus, path: str, line: int, ratio: float) -> int:
    offset = 0
    for d in corpus.documents:
        if d.path == path:
            return round((offset + sum(len(l) + 1 for l in d.lines[:line - 1])) * ratio)
        offset += sum(len(l) + 1 for l in d.lines)
    return 0


def excerpts(inv: Investigation, ratio: float) -> dict:
    out = {}
    for x in inv.fold().findings.values():
        for q in x.evidence + x.anchors:
            loc = q.location if hasattr(q, "location") else q
            key = f"{loc.doc}:{loc.line_start}"
            if key in out:
                continue
            d = inv.corpus.by_path[loc.doc]
            a, b = max(1, loc.line_start - CONTEXT_LINES), min(len(d.lines), loc.line_end + CONTEXT_LINES)
            out[key] = {"doc": loc.doc, "start": a, "lines": list(d.lines[a - 1:b]), "token": token_position(inv.corpus, loc.doc, loc.line_start, ratio),
                        "page": loc.page}
    return out


def export(inv: Investigation, out_dir: str, title: str, summary: str) -> None:
    os.makedirs(out_dir, exist_ok=True)
    shutil.copyfile(os.path.join(inv.root, "events.jsonl"), os.path.join(out_dir, "events.jsonl"))
    report = build_report(inv)
    with open(os.path.join(out_dir, "report.json"), "w") as f:
        json.dump({"title": title, "summary": summary, "recorded": True, **report}, f, indent=1)
    ratio = measured_ratio(inv)
    with open(os.path.join(out_dir, "corpus-map.json"), "w") as f:
        json.dump(corpus_map(inv.corpus, ratio), f)
    with open(os.path.join(out_dir, "excerpts.json"), "w") as f:
        json.dump(excerpts(inv, ratio), f)
