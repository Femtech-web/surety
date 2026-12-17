# Experiment E: can repeated AI investigations tell you what they missed?

Pre-registered 2026-12-17, before any Experiment E run.

## Question

A single whole-record AI investigation silently misses things. In Experiment D, two Savant reads of the same record overlapped by only about 20%.

This experiment asks whether an assurance system can do four things:
1. Estimate how many consequential items exist.
2. Say how many remain unfound.
3. Choose further investigation strategies that complement what has been tried.
4. Refuse to certify results that are not well enough supported.

It also asks whether Savant's whole-record architecture does this better per dollar than short-context alternatives.

## Cases

- **IPPS original** and **IPPS renamed** (from Experiment D).
  - Truth: 24 groups of downstream corrections on 32 pages, plus 1 adjudicated valid-unlisted page.
  - These are two versions of **one** record. They are not independent validation.
- **Holdout:** at least one independent long-record case with ground truth that was not built by us and is not Medicare. Chosen before any run on it, and documented in the holdout section below.

## Arms (all on SubQ unless stated)

1. **W: repeated whole-context Savant investigations.** Same open-ended task and prompt as D, effort high, 8 reads per case. Reads 1 and 2 are D's existing runs; reads 3–8 are new, on the same cached prefix.
2. **R: repeated retrieval investigations.** Savant over the BM25 top ~100K tokens for the change, 8 reads per case.
   - Every R read sees the same retrieved context, so the reads share blind spots **by construction**.
   - This is the designed shared-blind-spot failure case.
3. **S: repeated restricted-context sweeps.** The record is split into windows of about 130K tokens at page boundaries. Savant runs the same task inside each window, and one sweep is the union over all windows. 2 sweeps per case, which is about budget-matched to W's 8 reads.
4. **A: strong search agent.** Codex gpt-6.1-sol, xhigh, from D (2 runs per IPPS case). On the holdout it runs only if the quota allows; otherwise it is reported as missing.
5. **U: simple merging without estimation.** The union of the first k reads of an arm, with the naive stopping rule "certify when a new read adds no new item".
6. **E: capture–recapture estimation** on each arm's k reads:
   - Chao2 incidence estimator, with a log-normal 95% interval;
   - first-order jackknife;
   - Lincoln–Petersen / Chapman dual-system estimation between methods (W against A, W against R).
7. **AA: adaptive assurance agent**, built after the arms have run, with its policy fixed before it is evaluated on the holdout:
   - It starts with whole reads.
   - It estimates the remaining items and diagnoses uncertainty (singletons, missing overlap, coverage gaps by section).
   - It picks complementary strategies: lens reads, expansion from found items, retrieval as an independent method, windows covering sections with low coverage.
   - It escalates to an agent where needed.
   - It certifies only when the upper bound on remaining items is at most 10% of the estimated total **and** at least two different methods support the estimate. Otherwise it refuses.

## Items and metrics

- **Items:** a finding's location (a page, or a table file). Only findings with at least one verified quote count. Locations are matched to truth groups for recall.
- **Actual recall** of the union: groups out of 24, and keyword-free groups out of 21.
- **Estimation accuracy:** the estimate against the true number of items, and whether the 95% interval covers the truth.
- **False certification rate:** a rule certifies "complete" while recall is below 0.75.
- **Evidence validity:** the share of the union's quotes that verify, and precision (strict, and adjudicated using D's verdicts and the deterministic restatement test; any new unlisted page is counted as unadjudicated and reported).
- **Cost** (US dollars, from API usage) and **wall-clock latency.**

## Pass criteria

1. **Calibration.** On W with k = 8: the 95% interval covers the truth, and the point estimate is within ±20%, on at least 2 of 3 cases including the holdout. The naive merge rule and the R arm are expected to certify falsely; that is the failure case, and it is reported as such.
2. **Architectural advantage.** At matched budget, W has higher actual recall than S and R on at least 2 of 3 cases, including the holdout.
3. **Adaptive agent.**
   - Zero false certifications across all cases.
   - When it certifies, recall is at least 0.9.
   - When it refuses, it says why and where coverage is short.
   - It reaches recall within 2 groups of A, at a cost no greater than A's, or else it correctly refuses.

Anything not met is reported as a fail.
