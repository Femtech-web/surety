# Experiment C: counterfactual records and orchestration

Date: 2026-12-17.
- Answer key hash `9a218d2d…6c95` was recorded before any run, and it matches.
- All answer-revealing files were AES-sealed during the runs.

## Design

**Records.** The real five-rule FY2027 CMS record plus two distractor rules (about 1.99M tokens), in two variants:
- **V1:** the SNF rule is edited to use the post-reclassification, post-floor IPPS wage index.
- **V2:** the IRF rule is edited to use proposed-rule IPPS wage data that is not updated for final-rule corrections.

**Questions.** Four corrections × seven rules = 28 decisions per variant:

| Change | Status |
|---|---|
| C1: CCN 250078 restored | real, CMS-verified |
| C2: CCN 360068 rural reclassification cancelled | real, CMS-verified |
| C3: Ohio rural floor corrected | constructed; label grounded in the rule texts |
| C4: an unidentified hospital's wage data corrected | constructed |

Cell types per variant:
- 12 historical cells;
- 12 constructed-change cells;
- 4 counterfactual-edit cells, of which 2 contradict real-world priors.

The task also asked for the C4 scope (the exact area cannot be determined) and a **repair**: recompute four IPF rates from a corrected factor, scored exactly against CMS's published values ($912.13, $894.29, $688.38, $674.93).

## Results

| Arm | V1 accuracy | V2 accuracy | Prior-defeating cells | Repair | Verbatim quotes | Savant calls and cost |
|---|---|---|---|---|---|---|
| Savant full context, standalone (2 runs V1, 1 run V2) | 1.00, 1.00 | 1.00 | 2/2 every run | 4/4 | **18–21 of 31–34 (about 58%)** | 1 call; $0.21 cold / $0.03 cached; 6–8 min |
| A0 Claude Opus search agent alone | 1.00 | 1.00 | 2/2 | 4/4 | 124/124, 107/107 | none; about 50 tool calls |
| A1 Claude agent, double budget (V1) | 1.00 | stopped | 2/2 | 4/4 | 134/134 | none |
| A2 Claude agent + retrieval Savant (V2) | stopped | 1.00 | 2/2 | 4/4 | 121/121 | 1 call, $0.012 |
| A3 Claude agent + full-context Savant | 1.00 | 1.00 | 2/2 | 4/4 | 129/129, 108/108 | 2 calls each; $0.05 / $0.08; 4–11 min of oracle time |
| Claude no documents | 0.929 | 0.929 | **0/2** | 0/4 | n/a | none |
| Savant no documents (V1) | 0.679 | n/a | 0/2 | 0/4 | n/a | n/a |

**Stopped to save tokens** once the ceiling was clear: A1 on V2, A2 on V1, and the Codex re-runs (Codex hit its ChatGPT usage limit first).

## Verdict

1. **The counterfactual design works.**
   - The no-documents arms fail exactly the prior-defeating cells (Claude 0/2, Savant 0/2) while getting the historical cells right.
   - So these cells measure reading the record, not knowing Medicare.
2. **Every arm that reads the record solves the task perfectly**, including the Claude search agent alone. This is a ceiling.
   - Savant assistance (A3) added no correctness over the agent alone (A0), over more budget (A1), or over retrieval-based Savant (A2).
   - **The contribution of Savant's extended context to orchestration is not measurable on this task.**
3. **Standalone Savant matches the frontier agent on correctness:**
   - one request instead of an agent loop of about 50 tool calls;
   - $0.03 cached per pass, against roughly 0.25–0.5M Opus tokens per agent run.
   - But only about 58% of its quotes are verbatim, against 100% for the agent, so its evidence needs a deterministic quote gate before anyone relies on it.
4. **Across B1, B2 and C there is no evidence of an accuracy advantage over a strong search agent.**
   - The defensible Savant advantages are economic and architectural: whole-record answers in one call at a few cents, at frontier-agent correctness on these tasks.
   - The costs: weaker evidence fidelity, minutes of latency, and occasional stream stalls.
