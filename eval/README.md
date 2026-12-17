# Evaluation

Everything here measures Surety from outside. The engine (`surety/`) never imports from this folder, and answer keys are moved here, out of every record, before any run.

| Path | What it is |
|---|---|
| `keys/` | Answer keys: Nightshift's planted contradictions (rebuilt by `make corpora`), CMS's correction for the IPPS rule, and the demo record's key |
| `score_investigation.py` | Scores a finished investigation's receipt against a key, after the fact |
| `compare_with_merging.py` | Each investigation against merging repeated whole-record reads at the same cost |
| `measure_support_judges.py`, `measure_judges_v2.py`, `measure_judges_contradictions.py` | Support-judge measurements (results and raw outputs in `docs/research/scores/`) |
| `data/live/` | Receipts of every live investigation, including the refused and the discarded runs; `make verify` re-derives them |
| `data/exp-e/` | Recorded outputs of Experiment E (single whole-record reads, window sweeps) |
| `data/injection-probe/` | The prompt-injection probe's record and receipt |
| `data/sample-record-v1/` | The demo record as it was before its 17 December correction, so receipts made on it still re-derive |
| `harness/holdout/` | Clean-room reimplementation of the Nightshift benchmark's preparation and scoring |
| `harness/experiments/` | Experiment code from the research phase, kept exactly as run (it imports the earlier prototype; see `docs/research/`) |

`scripts/build_results.py` regenerates every published figure from these.
