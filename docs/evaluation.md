# Evaluation: every claim, its evidence, and how to reproduce it

Answer keys live in `eval/keys/` and are read only by the scorers in `eval/`. The engine (`surety/`) never imports anything from `eval/`; investigations are scored after they finish.

## Claim 1: when evidence is far apart, whole-record reading finds what windows and retrieval cannot

The holdout is the Nightshift benchmark, independently authored by Atropos: 30 contradictions **planted** in 2.89M tokens of EU law, with their positions committed (SHA-256) before any of their or our runs.

| Method (same model, Savant 1.4) | Found, single pass | Why |
|---|---|---|
| Whole record, one request | 21–29 of 30 (8 reads) | Both halves of every pair are in context |
| 128K windows (22 calls) | 2 of 30 | Only 2 pairs have both halves in one window |
| Retrieval (BM25 pairs, 10 calls) | 0 of 30 | No pair is ever retrieved together |

```bash
make corpora    # rebuilds the corpus with our clean-room reimplementation; reproduces Nightshift's committed scores exactly
python3 -I eval/harness/holdout/h_bench.py score corpora/nightshift-eu eval/data/exp-e/nightshift/*.md
```

**Economics.** One whole-record read of 2.89M tokens costs $0.297 cold and about $0.04 cached (`eval/data/exp-e/nightshift/*.log.json`). A frontier model with a 1M-token window cannot hold a pair that is 2.4M tokens apart in one request at any price.

## Claim 2: merging repeated investigations is not assurance

Take the "stop when an investigation adds nothing new" rule, applied over every ordering of the recorded whole-record reads (`eval/compare_with_merging.py`):

| Case | Orderings | Stopped while findings were still missing | Mean recall at stop |
|---|---|---|---|
| Nightshift holdout (8 reads) | 40,320 | **61%** | 0.977 |
| IPPS (7 valid reads) | 5,040 | **87%** | **0.45** |

Merging also counts every finding whose quote exists. On IPPS, 30–37% of those locations are wrong (Experiment E, strict precision 0.63–0.70).

## Claim 3: tasks that decompose locally favour agents and windows, and Surety routes accordingly

This is the IPPS change-impact case, a real 1.55M-token rule with CMS's real correction:

| Method | Groups (of 24) | Keyword-free (of 21) |
|---|---|---|
| Codex search agent | 21–22 | 19 |
| Savant, two window sweeps | 19–20 | 17 |
| Savant, 7–8 whole-record reads, merged | 14–19 | 12–17 |

Policy v2 therefore takes a window sweep as the complementary method for change impact, and escalates to a search agent or refuses rather than certify.

## Claim 4: the adaptive policy never certifies an unsupported conclusion

Live runs of policy v2.0 and v2.1 are recorded in `web/public/recordings/` and in `var/investigations/` (receipts). Every one is re-derivable with `make verify`. Its live results are filled in below once the runs finish.

<!-- LIVE:START -->
<!-- LIVE:END -->

## Failures and fixes found during the build

| Found by | Defect | Fix |
|---|---|---|
| Experiment E | Policy v1 repeated whole-record reads indefinitely on IPPS | v2 retirement rules (`tests/regression/test_ipps_policy_failure.py`) |
| Experiment E | Verified-but-wrong findings inflated estimates | Only semantically supported findings are counted |
| Experiment E | Failed calls were scored as investigations that found nothing | A stream without an answer is an error (`models/subq.py`) |
| Test suite | A prompt-keyed response cache replayed the first read instead of sampling afresh | The cache is keyed by request **and** run slot |
| Live run (Nightshift v2.0) | One unproductive lens retired every lens; refused with budget left | v2.1 retires lenses individually (`tests/regression/test_policy_lens_retirement.py`) |
| Live run (Nightshift v2.1, first attempt) | The response cache was shared across investigations, so a new investigation replayed another's reads | The cache slot includes the investigation id (`test_separate_investigations_never_share_responses`); the contaminated run is set aside in `var/discarded/` |
| API test | The event stream could end before delivering the final `concluded` event | Terminality is decided before draining |
