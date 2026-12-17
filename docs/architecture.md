# Architecture

Surety runs an investigation over a complete record and answers four questions:
1. What did it discover?
2. What evidence supports each finding?
3. What might it have missed?
4. Is there enough to stop?

Every answer is derived from a hash-chained journal that anyone can re-check offline.

## Lifecycle

```
created ──► investigating ──► certified | refused | escalated
                 │   ▲
                 ▼   │ resume
               failed            (cancelled is reachable from any non-terminal state)
```

Each step of `investigating` appends an event:

```
assessed → decided → run_started → run_completed | run_failed → evidence_checked → support_judged | support_failed → … → concluded
```

**State is never stored separately. It is a fold over the journal** (`engine/investigation.py: Investigation.fold`). Three properties follow:
- **Resumption** replays the journal and continues from the first incomplete step.
- **The receipt** is the journal itself.
- **Every decision is re-derivable**, because the policy is a pure function of the folded state.

## Layers

```
domain ─────────────── typed records (pydantic, frozen); no I/O
corpus ─────────────── immutable, content-addressed corpus of line-addressed documents
verify ─────────────── quote existence (deterministic) · semantic support (a judge behind a protocol)
findings ───────────── deduplication into items (deterministic)
assurance ──────────── estimators · assumptions · policy (pure functions)
strategy ───────────── executors: whole, lens, expand, window
models ─────────────── ports (protocols) · SubQ clients · fakes for tests
engine ─────────────── lifecycle, journal, response cache, report, recording, offline verification
api / cli / app ────── HTTP + SSE, command line, composition root
eval (separate) ────── benchmarks, answer keys, scorers; never imported by the engine
```

- Dependencies point downward only.
- The engine receives its models through `models/ports.py`. Only `app.py` chooses concrete clients, which is what makes every orchestration path testable with scripted models.

## Which operation uses what, and why

| Operation | Implementation | Why |
|---|---|---|
| Hashing, manifest, staleness | Deterministic | Exactness |
| Quote exists where cited | Deterministic (`verify/quotes.py`) | Exactness; a model must never grade its own citations |
| Deduplication into items | Deterministic (anchors within tolerance, or the same page) | Reproducible counts are a precondition for estimation |
| Estimators and policy decisions | Deterministic (`assurance/`) | Re-derivable by anyone from the receipt |
| Discovering relationships across the whole record | **Savant** (whole, lens, expand) | The only method that holds both halves of a far-apart pair in one context (Experiment E holdout: whole reads find 70–97% per read; 128K windows find 7%; retrieval finds 0%) |
| Locally decidable sweeps | **Savant** over bounded windows | Experiment E on IPPS: windows beat whole-record reads at similar cost |
| Does the evidence support the claim? | **Savant** whole-record adjudication | Measured on 43 IPPS findings with known truth: Savant AUC 0.61 (kept all 29 correct, rejected 3 of 14 wrong); Snap AUC 0.37, worse than chance, so Snap is not used (`docs/research/scores/support-judges-ipps.json`) |
| Exhaustive local search with tools | External agent (escalation) | Experiment D: a strong search agent beats whole-record reading on locally decomposable tasks |
| Page screening, support triage | Not done by Snap | Snap was measured twice and did not discriminate: page screening gave no signal above p = 0.1 (Experiment D); as a support judge it scored AUC 0.37 |

## The assurance policy (`assurance/policy.py`, version 2.1)

**Certification (`P1`).** An investigation certifies only when all of these hold:
- at least two investigation methods contributed supported findings;
- every estimator's upper bound on unfound items is within 10% of its estimate (pooled Chao2 and every between-method Chapman);
- at least 90% of cited quotes exist;
- at least 60% of evidence-verified findings are semantically supported;
- unresolved findings stay within 10%.

**Next step.** Otherwise the policy chooses the first affordable step in this order:

| Rule | When it applies |
|---|---|
| `P2-replicate` | Fewer than two whole-record investigations exist; no estimate is possible yet |
| `P3-complement` | A method that differs from everything tried, in a task-specific order (contradictions: lenses, then expansion; change impact: a window sweep, then expansion, then lenses) |
| `P4-resample` | Another whole-record read, only while that family has not been retired |
| `P5-escalate` / `P6-refuse` | Nothing affordable is left that could close the gap. The refusal names what blocked it (the cheapest next step against the budget left, or every retired method and why) and lists every unmet condition |

**Retirement.** A method is retired when any of these holds. Lenses are retired one at a time: in v2.0 one unproductive lens retired every lens, and Nightshift refused with two thirds of its budget left (`tests/regression/test_policy_lens_retirement.py`).
- its findings are mostly unsupported;
- its quotes mostly fail;
- repeated runs overlap by less than 0.3 while the estimate keeps rising;
- the last run added fewer than max(1, 10% of known) new supported items;
- it reached the cap of 4 whole-record reads.

This is the fix for the policy v1 flaw recorded in `docs/research/RESULTS-E.md`, where v1 repeated whole-record reads indefinitely on IPPS. The regression is pinned by `tests/regression/test_ipps_policy_failure.py`.

**Only supported items enter estimates.** Unsupported findings (quotes exist, claim not established) and unresolved findings never inflate coverage. That was the second failure seen on IPPS.

## Reliability

- **Rate limiting.** One process-wide sliding-window limiter reserves estimated input tokens against SubQ's roughly 5M-tokens-per-minute account limit, with a concurrency cap, so parallel strategies queue instead of failing with 429s.
- **Bounded retries.** Retries back off on retryable HTTP codes and network errors. A stream that ends without an answer is an error, never an empty result. In Experiment E, empty results from failed calls were silently counted as investigations that found nothing.
- **Response cache keyed by request and run slot.** A resumed run never pays twice. A new run always samples afresh: identical prompts must yield independent samples, and a cache keyed only by prompt silently replayed the first read (caught by `test_repeated_failures_stop_then_resume_without_paying_twice`).
- **Budget.** Every decision checks the projected cost against the remaining budget, and the refusal says so.
- **Cancellation** takes effect between steps.
- **Staleness.** A corpus whose fingerprint differs from the journal's is rejected: its evidence is stale.
- **Failure handling.** Two consecutive failures move the investigation to `failed`, which is resumable.

## Receipts

`surety verify events.jsonl <corpus>` re-derives, with no model (assessments and decisions only for receipts recorded under the verifier's policy version; older receipts report them as SKIP):
- the hash chain;
- the corpus fingerprint;
- every quote check;
- every deduplication;
- every assessment;
- every policy decision (using the cost projections recorded at decision time).

The recorded model outputs are inputs to the check. Everything computed from them is recomputed.
