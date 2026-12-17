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

## Claim 4: how well semantic support can be judged, and by what

Sample: 43 findings from Experiment E on the IPPS record whose quotes exist, 29 correct and 14 wrong, against CMS's correction.

| Judge | AUC | Kept correct | Kept wrong |
|---|---|---|---|
| Savant whole-record adjudication | 0.61 | 29 of 29 | 11 of 14 |
| Snap 1.3 (claim plus quotes, threshold 0.7) | 0.37 | 16 of 29 | 12 of 14 |

```bash
uv run python eval/measure_support_judges.py <exp-e dir> corpora/ipps-fy2027/record eval/keys/ipps-fy2027/key.json out.json
```

Savant is the support judge; Snap is not used. On the Nightshift holdout, no supported finding failed to match a planted contradiction.

## Claim 5: the adaptive policy never certifies an unsupported conclusion

Every live run is kept, including the ones that refused or went wrong. Receipts are in `eval/data/live/<run>/events.jsonl`, and each one verifies offline:

```bash
uv run surety verify eval/data/live/nightshift-policy-v2.1/events.jsonl corpora/nightshift-eu/corpus
uv run python eval/score_investigation.py nightshift eval/data/live/nightshift-policy-v2.1/events.jsonl eval/keys/nightshift-eu/placement.json
```

Receipts recorded under policy v2.0 re-check their hash chain, fingerprint, quotes and deduplication. Their assessments and decisions are reported as SKIP, because the current verifier implements v2.1.

<!-- LIVE:START -->
| Record | Policy | Methods, in order | Outcome | Against the answer key | Cost | Time |
|---|---|---|---|---|---|---|
| Nightshift | v2.0 | whole, whole, lens/wide, expand, whole | refused | 29 of 30 found; 0 supported findings wrong | $0.51 | 29 min |
| Nightshift | v2.1 | whole, whole, lens/wide | **certified** | 28 of 30 found; 0 wrong; 1 unsupported finding excluded. Its bound said up to 1.52 might remain, but 2 were missing: the bound did not hold (see below) | $0.18 (+$0.26 from a cold start) | 18 min |
| IPPS | v2.0 | whole, whole, window, expand, lens/gaps, whole | refused | 14 of 24 groups (11 of 21 keyword-free); 15 of 33 true pages among 27 supported pages | $0.89 | 86 min |
| IPPS | v2.1 | whole, whole, window, expand, lens/gaps, lens/wide, whole | refused | 14 of 24 groups (11 of 21 keyword-free); 18 of 33 true pages among 39 supported pages | $0.92 | 152 min |

**What changed between v2.0 and v2.1, and why.**
- **The flaw.** On Nightshift, v2.0 refused with two thirds of its budget left. One unproductive lens had retired every lens.
- **The fix.** v2.1 retires each lens separately (`tests/regression/test_policy_lens_retirement.py`), and the rerun certified.
- **The trade-off.** v2.0 found one more planted contradiction (29 vs 28), but it could not show that it had found enough.

**Correction: v2.1's certification rested on an interval that missed the truth.**
- **What was wrong.** An earlier version of this page said v2.1's certified bound "held". That was wrong: 2.8 was the policy's tolerance, not a bound. The bound was the largest upper estimate of what remained, 1.52, from Chao2's interval of 28.00–29.52. The truth was 30, so the interval did not cover it.
- **The second estimate.** The between-method estimate (lens against whole) was 28.00–28.00. All 24 of the lens's items were among the whole-record reads' 28, so it measured dependence, not coverage.
- **The fix.** Policy v2.2 (`tests/regression/test_policy_v22.py` reproduces this run):
  - It flags dependent estimates.
  - It adds a jackknife, whose upper bound on this run is 30.3 and does cover the truth.
  - It refuses to stop when methods only confirm each other while an item rests on a single run.
- **Under v2.2, this run would have continued instead of certifying.**
- **What still holds.** Every displayed interval is now the exact recorded value. A stop is called a stopping decision, never a coverage guarantee.

**IPPS v2.1 also refused, and its receipt shows why.**
- **The window sweep did most of the work.** Whole-record reads found 9, then 16 supported items. The complementary window sweep raised that to 39. Expansion and the lenses added the rest.
- **Lenses retired one at a time.** `lens/gaps` added nothing new and was retired alone, so `lens/wide` still ran. That is v2.1's fix at work on a live record.
- **The refusal named its blocker.** Every method in the change-impact set had been tried, and whole-record reads were retired for diminishing returns. Estimators still put up to 70 items unfound. So it refused with $0.58 of its budget left.
- **A weakness it exposed.** The window sweep was the most productive method, and the policy never repeats it. Allowing a second sweep before refusing is the clearest next improvement.
- **Merging, for comparison.** Merging whole-record reads stops early in 87% of orderings (Claim 2).

**IPPS v2.0 refused, which is the right outcome.** Its supported findings covered 14 of 24 groups. Its estimators said up to 127 items might remain, so it did not certify. Of its 27 supported pages:
- 15 are true pages;
- 12 are pages that CMS's correction notice does not list.

Those 12 are the support judge's weakness on this task (Claim 4). They are also why Surety does not rely on the support filter alone for change impact.

**Set aside.** A first v2.1 Nightshift attempt replayed v2.0's cached responses: the response cache was shared across investigations. The defect was fixed and pinned by a test. That receipt is kept in `eval/data/live/discarded-nightshift-cache-contaminated/` and excluded from every result.

**Live security probe.** A prompt-injection probe is reported in `docs/research/injection-probe.md`: Savant ignored the injected instruction in three of three reads.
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
