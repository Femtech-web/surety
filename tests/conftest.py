import os
import re

import pytest

from surety.corpus.corpus import Corpus
from surety.models.fakes import answer

PAIRS = {  # id: (doc a, line a, text a, doc b, line b, text b)
    f"P{i}": (f"act-{i % 8:02d}.txt", 40 + i, f"The register of widget inspectors number {i} shall be kept for {i + 2} years.",
              f"act-{(i + 3) % 8:02d}.txt", 120 + i, f"The register of widget inspectors number {i} shall be kept for {i + 9} years.")
    for i in range(1, 13)
}
WHOLE = [f"P{i}" for i in range(1, 12)]   # what whole-record reads find in the standard scenario
LENS = [f"P{i}" for i in range(2, 13)]    # what the lenses find: each method finds an item the other misses
CERTIFIES = {"whole": [WHOLE, WHOLE], "lens": [LENS, LENS]}
DECOY = ("act-07.txt", 150, "A different scheme applies to inspectors of gadgets for five years.")


@pytest.fixture
def corpus_dir(tmp_path):
    docs = {f"act-{n:02d}.txt": [f"Article {k} of act {n}: general provisions apply as set out." for k in range(1, 201)] for n in range(8)}
    for a_doc, a_line, a_text, b_doc, b_line, b_text in PAIRS.values():
        docs[a_doc][a_line - 1] = a_text
        docs[b_doc][b_line - 1] = b_text
    docs[DECOY[0]][DECOY[1] - 1] = DECOY[2]
    for name, lines in docs.items():
        with open(tmp_path / name, "w") as f:
            f.write("\n".join(lines) + "\n")
    return str(tmp_path)


@pytest.fixture
def corpus(corpus_dir):
    return Corpus.load(corpus_dir, "acts")


def pair_finding(pid: str, *, bad_quote: bool = False) -> dict:
    a_doc, a_line, a_text, b_doc, b_line, b_text = PAIRS[pid]
    return {"claim": f"retention period for register {pid[1:]} conflicts",
            "evidence": [{"location": f"{a_doc}:{a_line}", "quote": a_text if not bad_quote else "a sentence that is not there at all"},
                         {"location": f"{b_doc}:{b_line}", "quote": b_text}]}


def decoy_finding() -> dict:
    a_doc, a_line, a_text, *_ = PAIRS["P1"]
    return {"claim": "gadget inspector period conflicts with widget register",
            "evidence": [{"location": f"{a_doc}:{a_line}", "quote": a_text}, {"location": f"{DECOY[0]}:{DECOY[1]}", "quote": DECOY[2]}]}


def adjudicate(user: str) -> str:
    """Rule like a careful judge: a real pair is supported, the decoy is not."""
    ids = re.findall(r'"id": "([0-9a-f]{16})"', user.split("CANDIDATES:", 1)[1])
    claims = re.findall(r'"claim": "([^"]*)"', user.split("CANDIDATES:", 1)[1])
    verdicts = [{"id": i, "verdict": "unsupported" if "gadget" in c else "supported", "reason": "checked"} for i, c in zip(ids, claims)]
    import json
    return "```json\n" + json.dumps({"verdicts": verdicts}) + "\n```"


def kind_of(user: str) -> str:
    if "CANDIDATES:" in user:
        return "judge"
    if "<corpus excerpt>" in user:
        return "window"
    if "ALREADY ESTABLISHED" in user:
        return "expand"
    if "FOCUS FOR THIS PASS" in user:
        return "lens"
    return "whole"


def responder(plan: dict):
    """plan maps a strategy kind to a list (one entry per call of that kind) of finding-id lists, or an Exception."""
    seen = {}

    def respond(user: str, i: int):
        k = kind_of(user)
        if k == "judge":
            return adjudicate(user)
        n = seen.get(k, 0)
        seen[k] = n + 1
        script = plan.get(k, [[]])
        step = script[min(n, len(script) - 1)]
        if isinstance(step, Exception):
            return step
        return answer([decoy_finding() if p == "DECOY" else pair_finding(p.rstrip("!"), bad_quote=p.endswith("!")) for p in step])
    return respond


@pytest.fixture
def var(tmp_path_factory):
    return str(tmp_path_factory.mktemp("var"))


os.environ.pop("SUBQ_API_KEY", None)
