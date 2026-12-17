"""Write a small synthetic recording (scripted models, no API key) for frontend development and tests."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import tests.conftest as fx  # noqa: E402
from surety.corpus.corpus import Corpus  # noqa: E402
from surety.engine.investigation import Investigation, Spec  # noqa: E402
from surety.engine.recording import export  # noqa: E402
from surety.models.fakes import ScriptedModel  # noqa: E402
from surety.verify.support import WholeRecordJudge  # noqa: E402

out = sys.argv[1]
root = tempfile.mkdtemp()
docs = {f"act-{n:02d}.txt": [f"Article {k} of act {n}: general provisions apply as set out." for k in range(1, 201)] for n in range(8)}
for a_doc, a_line, a_text, b_doc, b_line, b_text in fx.PAIRS.values():
    docs[a_doc][a_line - 1] = a_text
    docs[b_doc][b_line - 1] = b_text
docs[fx.DECOY[0]][fx.DECOY[1] - 1] = fx.DECOY[2]
for n, lines in docs.items():
    with open(os.path.join(root, n), "w") as f:
        f.write("\n".join(lines) + "\n")
corpus = Corpus.load(root, "synthetic acts (sample)")
model = ScriptedModel(fx.responder({"whole": [["P1", "P2", "P3", "P4", "DECOY"], ["P1", "P3", "P4", "P2!"]], "lens": [["P1", "P2", "P3", "P4", "P5", "P6"]] * 3}))
inv = Investigation.create(tempfile.mkdtemp(), Spec(kind="contradictions", budget_usd=1.0), corpus, model, WholeRecordJudge(model))
print(inv.run())
export(inv, out, "Synthetic sample", "A scripted investigation used to develop the workspace. Not a real model run.")
