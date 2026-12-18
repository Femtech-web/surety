# Experiment E: can repeated AI investigations tell you what they missed?

Date: 2026-12-17. Pre-registration: `exp-e/PREREG-E.md`. Scores: `exp-e/scores-final.json`.

**Verdict, against the pre-registered criteria:**

| Criterion | Result |
|---|---|
| C1 calibration | **Fail** |
| C2 architectural advantage | **Fail as stated; passes only on the distant-evidence holdout** |
| C3 adaptive agent | **Pass** on safety (no false certification). The adaptive policy had a flaw, recorded below. |

## Scoring units (why 24 groups and 33 pages are both correct)

- **Downstream groups (24, of which 21 keyword-free).** The groups of corrections CMS lists in notice 2026-19946 for the two data errors. Experiment D's recall is per group.
- **True pages (33).**
  - The 24 groups span **32** distinct Federal Register pages.
  - Add **1** page that our blinded adjudication found CMS should also have corrected and did not: p. 50393 restates the GAF budget-neutrality factor 0.9916, which the notice corrects to 0.9915 only on p. 50394.
  - Experiment E's estimators count investigation items, which are locations, so E's truth is 33 pages.
- **Items.** The deduplicated locations an investigation reports with at least one verified quote. Items include wrong findings: a quote can exist without supporting the claim.
- **Holdout (30).** The 30 contradictions **planted** by Atropos Nightshift in 2.7M tokens of EU law (`atroposhu/atropos-nightshift`, planted list SHA-256 `b4fadc2d…429f5`, committed before their own runs).
  - This is an independently authored benchmark with synthetic, planted findings, not naturally occurring ground truth.
  - We reimplemented its planting and scoring from its published source, read as text. The reimplementation reproduces their committed results exactly (A 27, B 2, C 0, O 24; quotes 55/56, 21/22, 31/31, 48/48).

## Results

### IPPS FY2027 (one 1.55M-token record, two versions: original and renamed)

| Arm | Valid runs | Groups (of 24) | Keyword-free (of 21) | Pages (of 33) | Strict precision of union | Evidence validity | Cost |
|---|---|---|---|---|---|---|---|
| W, whole-context reads, original | 7 (1 failed after retries) | 14 | 12 | 17 | 0.63 | 0.83 | $0.54 |
| W, whole-context reads, renamed | 8 | 19 | 17 | 23 | 0.70 | 0.81 | $0.53 |
| S, window sweeps (~130K-token windows), original | 2 | **20** | **17** | 28 | 0.76 | 0.90 | $0.41 |
| S, window sweeps, renamed | 2 | 19 | 17 | 25 | 0.64 | 0.88 | $0.47 |
| R, BM25 retrieval reads (100K), original | 8 | 8 | 7 | 9 | 0.53 | 0.86 | $0.14 |
| R, BM25 retrieval reads, renamed | 8 | 8 | 6 | 10 | 0.50 | 0.85 | $0.13 |
| A, Codex gpt-6.1-sol search agent (from D) | 2 + 2 | **21–22** | **19** | 27–29 | 0.90–0.97 | 0.98–0.99 | ~226–268K tokens per run (ChatGPT subscription) |

**Estimation on IPPS.** Chao2 on the whole-context reads, at the final k:

| Record | All verified items | True items only (oracle-cleaned, not deployable) | Truth |
|---|---|---|---|
| Original | 88.9 (41.3–295.6) | 27.5 (18.9–75.8) | 33 |
| Renamed | 41.8 (35.2–68.1) | 26.7 (23.6–45.9) | 33 |

- Wrong findings that are still evidence-verified **inflate** the deployable estimate: they behave like rare true items.
- Items that whole reads rarely detect pull even the oracle-cleaned estimate **low**: a shared blind spot.
- **Neither is calibrated.**

**Certification on IPPS:**

| Rule | Result |
|---|---|
| Naive merge rule ("certify when a read adds nothing new") | Certified falsely at recall about 0.5–0.7 (original: 1 of 7 checkpoints; renamed: 2 of 8). Also certified falsely on the R arm (2 of 8 on each record) |
| Single-family Chao rule | Never certified (0 false certifications) |
| Adaptive agent | Never certified |

### Holdout: Nightshift EU SME rulebook (2.89M tokens, 30 planted contradictions)

| Arm | Runs | Found per run | Union | Estimate (Chao2, final k) | Cost |
|---|---|---|---|---|---|
| W, whole-context reads (1 by Nightshift, 7 ours) | 8 | 27, 21, 26, 26, 29, 28, 23, 25 | **30/30 by read 5** | 30.0 (30–30), covers | $0.55 for our 7 ($0.30 cold, then about $0.04 each) |
| B, 128K windows (Nightshift's committed run) | 1 sweep | 2 | 2/30 | n/a | n/a |
| C, retrieval (Nightshift's committed run) | 10 calls | 0 | 0/30 | n/a | n/a |
| A, strong search agent | — | — | **not run** | — | Codex quota preserved for verifying the product |

- Arm A was run later, isolated and pre-registered, as Experiment F (`RESULTS-F.md`): 29 and 23 of 30, with no finding outside the key.
- B and C are capped by construction: only 2 of the 30 planted pairs ever share one of their contexts (Nightshift's `coverage.json`).
- With 8 reads, both the naive and the Chao rules certify on the holdout without error, because per-read recall is high (70–97%).

### Adaptive assurance agent (policy v1, fixed before any of its runs)

| Case | Outcome | Investigations | Cost | Time |
|---|---|---|---|---|
| Holdout | **Certified, 30/30 true**: 3 whole reads, then one "wide" lens read (two methods agree) | 4 | $0.15 | 824 s |
| IPPS original | **Refused**: estimate rose from 30 to 109 | 8 whole reads + 1 failed call | about $0.41 | stopped by the operator |
| IPPS renamed | **Refused**: estimate rose from 24 to 74 | 8 whole reads + 1 failed call | about $0.39 | stopped by the operator |

## The policy flaw (recorded as observed)

- **What happened.** On IPPS, v1 chose "read the whole record again" whenever reads were unstable. Unstable reads stay unstable, so it never tried a complementary method.
- **How it ended.** Each run ended only when calls began failing at zero cost (rate limits and network errors), so the budget never ran out, and the operator stopped it. Its item sets were not saved; it behaved as a merge of whole-context reads.
- **What survived.** Its refusals were correct: it never certified falsely.
- **What it did not show.** It did not demonstrate any improvement over simply merging repeated reads on IPPS.
- **Value over merging on the holdout.** It stopped at 4 investigations and $0.15 with 30/30. Merging 8 reads cost $0.55, and the naive merge rule would have stopped at read 3 with 29/30.

## What the evidence supports

1. **Distant evidence is where Savant is necessary.**
   - On an independent benchmark, whole-record reads find 70–97% of planted cross-document contradictions per read.
   - 128K windows find 7% and retrieval finds 0%. Both are structurally capped: the two halves never share a context.
2. **Tasks that decompose locally favour agents and windows.**
   - On IPPS, a strong search agent is best (19/21 keyword-free).
   - Savant over bounded windows (20/24 groups) beats Savant over the whole record (14–19/24) at similar cost.
3. **Assurance needs more than one method and semantic verification.**
   - A single family of reads shares blind spots: R by construction, W on IPPS.
   - Verified-but-wrong findings inflate estimates.
   - Merging alone certifies falsely.
4. **Statistical convergence is not completeness.** Even oracle-cleaned estimates on IPPS sat below the truth.

These findings set the product's claims and its policy v2:
- semantic support judging before anything is estimated;
- at least two methods before certification;
- explicit rules that retire an ineffective family;
- bounded windows as the complementary method for local tasks;
- refusal or escalation when coverage cannot be shown.

Policy v2 is evaluated separately, in the product repository, not retroactively here.
