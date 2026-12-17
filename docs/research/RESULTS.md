# Hypothesis B, empirical results: does Savant beat the strongest alternatives at change impact?

Date: 2026-12-16. All runs were blinded.
- Answer keys, correction notices and corrected tables were AES-encrypted on disk until every agent that could read the filesystem had finished.
- The B1 key hash `d5c35061…1546` was recorded before any model ran, and it matches.
- Every arm received the same frozen original record, the same change description, the same task text and the same inventory.

## Tasks

- **B1, inside one rule.** FY2027 IPPS final rule (1.55M tokens, plus the original web tables). Change: CCN 250078 is not a converted REH, and CCN 360068 cancelled its §412.103 rural reclassification. Classify 64 artifacts as affected, unaffected or cannot-determine, with scope and verbatim evidence. Ground truth: CMS correction 2026-19946, plus the paired original and corrected tables.
- **B2, across rules.** Five real FY2027 final rules (IPPS, SNF, IPF, hospice, IRF) plus two unrelated rules: 1.99M tokens. The same change. Classify 37 artifacts, including whether the 360068 correction reaches each post-acute rule (it does not). Ground truth: CMS correction notices 2026-19946, 19959, 20067, 20131 and 20134.

## Arms

| Arm | What it is |
|---|---|
| Savant, full context | Whole record in one request; 3 runs each |
| Savant, restricted | Same model, search/read tools, small context per call; 1 valid run each (two re-runs pending after API stalls) |
| Savant, no documents | 3 runs (B1), 2 runs (B2) |
| Codex `gpt-6.1-sol`, xhigh search agent | Read-only sandbox, ChatGPT subscription; 3 runs each |
| Claude Opus 5.5 search agent | grep/read on the record only; 3 runs each |
| Claude, no documents | 3 runs (B1), 2 runs (B2) |
| Deterministic | "Everything affected"; a ratesetting-term template (oracle-informed upper bound) |

## Results

**Full-coverage accuracy** (cannot-determine counted as not correct), mean and range:

| Arm | B1 (64 items) | B2 (37 items) |
|---|---|---|
| **Savant full context** | **0.849** (0.766–0.938) | **0.919** (0.865–0.946) |
| Claude Opus search agent | 0.844 (0.828–0.859) | 0.838 (all three runs identical) |
| Codex search agent | 0.839 (0.812–0.859) | 0.685 (0.378–0.838) |
| Claude no documents | 0.745 (0.641–0.797) | **0.838** (identical to the Claude search agent) |
| Savant restricted (1 run) | 0.719 | 0.757 |
| Savant no documents | 0.667 | 0.541 |
| Deterministic: everything affected | 0.703 | 0.595 |

**Accuracy on decided items only:**
- B1: Savant full 0.958, Claude agent 0.994, Codex 0.970, Claude no-docs 0.950.
- B2: Savant full 0.963, Claude agent 1.000, Codex 1.000, Claude no-docs 1.000.

**Other measurements:**

| | Savant full | Claude agent | Codex agent |
|---|---|---|---|
| Verbatim-valid evidence quotes | B1 87%, **B2 73%** | **100%** | 99% |
| Run-to-run agreement on status (B1) | 0.72–0.89 | 0.91–0.95 | 0.92–0.95 |
| Run-to-run agreement on status (B2) | 0.89–0.97 | 1.00 | 0.54–1.00 |
| Sparse-scope checks (B1, of 5) | **4, 3, 5** | 2, 2, 3 | 2, 2, 2 |
| 360068 negatives in B2 (of 4) | 4, 4, 4 | 4, 4, 4 | 4, 4, 4 |
| Wall time per run | 5–12 min | 3–7 min (resumed) | 12–15 min |
| Cost per run | $0.03 cached, $0.17 cold (list) | about 0.3–0.5M Opus tokens (subscription) | about 0.17–0.25M tokens (subscription) |

## Verdict

**Not supported: Savant shows no material advantage over the strongest search agent on this task.**

1. **B1 is a tie** at the top: 0.849, 0.844 and 0.839.
   - Savant answered the sparse state tables (8A, 8B and 8C: Mississippi) where both agents abstained.
   - But one Savant run flipped the whole relative-weight cluster to "unaffected".
2. **The B2 lead comes from committing, not from discriminating.**
   - On the six items every other arm abstained on, Savant mostly answered "affected".
   - It was right on the four truly affected items (IRF outlier threshold; IPF, hospice and IRF impact tables).
   - It was wrong on both true negatives: the IPF outlier threshold in all 3 runs, and the SNF impact table, which CMS says is "not affected at the displayed level", in 1 run.
   - The agents' abstentions were explicitly reasoned and arguably the right epistemic answer, because whether a re-solved threshold moves at displayed precision cannot be read from text.
3. **The no-documents control is too strong for this format.**
   - In B2, Claude with no documents made the same decisions as the Claude search agent.
   - Medicare ratesetting is well-documented public knowledge, and the inventory names the artifacts. Together these leak the dependency structure.
4. **Evidence quality and stability are worse for Savant.** 73–87% verbatim quotes against 99–100% for the agents, and lower agreement between runs.
5. **What Savant does show:**
   - Its full read clearly beats its own search loop: B1 0.849 vs 0.719; B2 0.919 vs 0.757; on the 360068 items, 12 of 12 correct vs 0 of 4.
   - It is far cheaper per whole-record pass: $0.03–0.17.
   - It covers more items: fewer abstentions.
   - Reliability: 2 of about 110 restricted-arm calls stalled for 15 minutes with no stream data.

## What this means

- Change impact in a well-known public domain mostly measures **domain priors**. Every strong model already knows how IPPS ratesetting propagates.
- Whole-record reading can only show unique value where priors do not exist: private or unfamiliar records, or records whose structure is novel.
- The remaining fair tests of the dependency-discovery claim:
  - **Prior-free replay.** The same CMS record and consequences, with programs, terms and table names systematically renamed (anti-memorisation, as SiliconSmith did), and open-ended discovery with no inventory.
  - **Recovery on long, unfamiliar records**, such as long agent histories. arXiv 2608.10502 names this gap: "Inferring missing support or lifecycle edges from raw natural-language logs is outside the scope of this work." Its public benchmark is small (2.7 MB repository) and would need long-horizon extension.
- Until one of these shows Savant ahead of a strong search agent, the honest claim is economics and coverage, not superior dependency discovery.
