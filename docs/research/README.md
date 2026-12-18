# Research record

Everything Surety claims rests on these experiments. They are kept in full, including the hypotheses that failed. Pre-registrations are in `prereg/` and machine-readable scores in `scores/`.

The planning notes (`CONTEXT.md`, `RECOVERY.md`, `PIVOT.md`, `GAP-ANALYSIS.md`) commented on other competition projects by name. Those comments were removed before publication; the experiments, pre-registrations and scores are unchanged.

Token counts in these documents are Savant's own counts of the record as the experiments sent it. Surety numbers every line so that quotes can be checked, which makes the same record larger: the Medicare record is 1.55M tokens here and 1.85M in Surety.

## The question

What can an agent accomplish with SubQ Savant (a 4M-token context) that it otherwise could not accomplish reliably or economically?

## Chronology

| Exp. | Hypothesis | Record and ground truth | Result | Document |
|---|---|---|---|---|
| A / G1 | Predicting an agency's own correction notices (Errata Forecast) | FY2027 IPPS rule and CMS notice 2026-19946 | Weakened: most corrections are typos or data errors that cannot be discovered from the text | `VALIDATION.md` |
| B1 | Savant decides change impact better than a search agent, given an inventory | IPPS rule; 64 items keyed by CMS | **Tie**: Savant 0.849, Claude agent 0.844, Codex agent 0.839 | `RESULTS.md` |
| B2 | The same across five rules plus distractors (1.99M tokens) | Five CMS rules; 37 items | Savant 0.919 vs agent 0.838, but the gain came from committing where the others abstained, not from discriminating | `RESULTS.md` |
| C | Counterfactual records that defeat prior knowledge; orchestration arms | Edited CMS record (V1, V2) | **Ceiling**: every arm that read the record scored 100%. Savant assistance added nothing measurable | `RESULTS-C.md` |
| Pivot | Dependency-aware agent recovery | Census of Traverse, AgentRx, Exgentic, AMA-Bench, LongMemEval-V2, StateMemBench, memory-rollback, AutomationBench | No public benchmark sits in Savant's 1–3.5M window. Where recovery is hard, the difficulty is reasoning, not context length | `PIVOT.md` |
| D | **Open-ended** discovery of hidden downstream consequences, original and renamed (anti-memorisation) records, blinded | IPPS; 24 groups (21 keyword-free) | **Fail**: Codex agent 19/21 in all four runs; Savant whole-record 4–13/21 (run-to-run Jaccard 0.2); retrieval, Snap screening and the chunked dependency graph were all weaker | `RESULTS-D.md` |
| D2–D4 | Savant loop; Savant completing the agent's list; Savant inside the Codex harness | Same | All fail their pre-registered bars | `RESULTS-D.md` |
| — | A real finding along the way | CMS notice 2026-19946 | The official correction missed a restatement on p. 50393 (0.9916 → 0.9915 was corrected only on p. 50394). Confirmed by a blinded reviewer and a deterministic scan | `RESULTS-D.md` |
| Gap analysis | What public Savant work (about 190 projects) leaves undone | Review of public projects | Nobody reports what an investigation **missed** or when it is safe to stop | `GAP-ANALYSIS.md` |
| E | Can repeated investigations estimate what they missed, and does whole-record reading help? | IPPS (33 true pages); Nightshift holdout (30 planted, independently authored) | C1 calibration **fail**; C2 architecture **pass only where evidence is far apart** (holdout: whole reads 21–29/30 per read; windows 2/30; retrieval 0/30); C3 safety **pass** (no false certification). Policy v1 flaw recorded | `RESULTS-E.md` |
| F | A strong, isolated search agent on the Nightshift holdout (pre-registered; outputs frozen before scoring) | Nightshift holdout (30 planted) | **Agent matched Surety**: Codex 29 and 23 of 30, no finding outside the key, every quote exact; Surety v2.2 29. Neither estimated what it missed; their misses differ | `RESULTS-F.md` |

## What we can and cannot claim

**Can:**
- When evidence is far apart, whole-record reading finds what bounded windows and retrieval structurally cannot. Holdout, single reads: 70–97% vs 7% (windows) vs 0% (retrieval).
- Assurance needs more than one method plus semantic verification. Merging repeated reads certified falsely; requiring two methods did not.
- An investigation can refuse honestly, with reasons, when coverage cannot be shown.

**Cannot:**
- Savant is better than strong search agents in general. On locally decomposable tasks it is not (Experiment D), and on the Nightshift holdout an isolated search agent matched Surety (Experiment F).
- Statistical estimates guarantee completeness. Our oracle-cleaned estimates on IPPS sat below the truth.
- The Nightshift results reflect naturally occurring contradictions. They were planted by that benchmark's authors.

## Reproducing

- `eval/harness/experiments/`: the runners and scorers for Experiments D and E.
- `eval/harness/holdout/h_bench.py`: the clean-room reimplementation of the Nightshift benchmark. It reproduces Nightshift's committed results exactly.
- `eval/keys/`: answer keys. The engine never imports anything under `eval/`.
