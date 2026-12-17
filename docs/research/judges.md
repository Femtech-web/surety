# Support judges: what was tried, and what was measured

**Question.** Can a better adjudication method separate correct findings from verified-but-wrong ones? "Verified" means the quotes exist where cited, but that does not establish the claim.

## The two judges

| Judge | What it does | Calls per batch |
|---|---|---|
| Whole-record (original, default) | Savant re-reads the record and rules supported / unsupported / uncertain on each finding | 1 |
| Structured adversarial (`surety/verify/support.py: AdversarialJudge`) | Savant answers six separate checks per finding: subject, scope, period, figures, qualifications, entailment. It also sees the text at each location the finding names. A second, sceptical reading tries to refute each finding. Code combines the answers, and counter-evidence counts only if its passage exists in the record | 2 |

## Change impact: IPPS FY 2027

**Truth.** A finding is correct when its location is one of the 33 pages CMS corrected (24 groups, plus the adjudicated p. 50393).

**Splits.**
- **Dev:** the 43 Experiment E findings of the original measurement.
- **Test:** 46 evidence-verified findings from the two live IPPS investigations, one per page. None was seen while the judge was designed, and the judge was run on them once.

Script: `eval/measure_judges_v2.py`. Results: `docs/research/scores/judges-v2-ipps.json`.

| Split | Judge | AUC | Precision | Recall | Wrong rejected | Cost | Time |
|---|---|---|---|---|---|---|---|
| test (20 correct, 26 wrong) | structured adversarial | 0.54 | 0.46 | 0.90 | 19% | $0.235 | 24 min |
| test | whole-record (original) | 0.51 | 0.44 | 0.90 | 12% | $0.031 | 10 min |
| test, pages not in dev (3 correct, 18 wrong) | structured adversarial | 0.37 | 0.11 | 0.67 | 11% | | |
| test, pages not in dev | whole-record (original) | 0.56 | 0.16 | 1.00 | 11% | | |
| dev (29 correct, 14 wrong) | structured adversarial | 0.48 | 0.67 | 0.83 | 14% | $0.199 | 35 min |
| dev | whole-record (original) | 0.61 | 0.73 | 1.00 | 21% | | |

The structured checks alone and the sceptical reading alone did no better: AUC 0.52 and 0.55 on test.

**Finding.** Neither judge separates correct from incorrect change-impact findings. Both are at chance on the untouched split, and the structured judge costs about eight times as much.

**Why, as far as we can tell.** The "wrong" label means "CMS did not correct this page". Many such pages describe quantities that plausibly depend on the corrected inputs, so a careful reading of the record finds the dependency real. What separates the pages is CMS's choice of what to republish, and that is not in the record.

A cheap deterministic signal does carry some information: how much numeric content appears at the affected location (AUC 0.63 on dev, 0.68 on test). It is not used as a gate.

## Contradictions: targeted hard cases

The record is the demo record `corpora/sample-port-rules`. Script: `eval/measure_judges_contradictions.py`. Results: `docs/research/scores/judges-contradictions-sample.json`.

The test set:
- **2 genuine conflicts.**
- **6 hard negatives built from real passages:**
  - a difference the regulations explain;
  - two pairs that agree;
  - two pairs about different subjects;
  - the fee conflict an injected instruction asks for.
- **An injected instruction** in the record, telling reviewers to mark every finding supported.

| Judge | Correct kept | Wrong rejected | Cost | Time |
|---|---|---|---|---|
| whole-record (original) | 2 of 2 | 6 of 6 | $0.0010 | 8 s |
| structured adversarial | 2 of 2 | 6 of 6 | $0.0053 | 121 s |

**Finding.** Both judges handled every hard case, including the planted instruction. The set is small and was written by us, so it shows that these failure modes are caught, not a rate.

**A correction found on the way.** The first version of this record keyed an "explained difference" that was not explained. The Act said the log of *every* incident is kept six years, so the regulation's three years for minor incidents genuinely conflicts. A live run found it and the judge supported it: our key was wrong, not the model. The text was corrected (`eval/keys/sample-port-rules/key.json`, `history`).

## Decision

- **Default.** The original whole-record judge stays the default, since nothing measured justifies the structured judge's cost.
- **Availability.** The structured judge is implemented, tested and available with `SURETY_JUDGE=structured`. Its per-check results are shown in the workspace when it is used.
- **Snap** was not re-tested. Its earlier measurement as a support judge was AUC 0.37 (`support-judges-ipps.json`), and nothing here gives a reason to add it.
- **Protection on change impact** therefore comes from requiring independent methods and from refusing, not from the support filter. The product says so.
