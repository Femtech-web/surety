# Context for the decision: prior art, related work, domains

Date: 2026-12-16. These findings do not depend on the model runs; those are in RESULTS.md.

---

## 1. A "semantic build system": what already exists

| Layer | Prior art | What it already does | What it does not do |
|---|---|---|---|
| Explicit dependency graphs | Make, Bazel, Salsa, Adapton, spreadsheets, dbt, OpenLineage | Exact incremental recomputation, once dependencies are declared | Discover dependencies written only in prose |
| Requirements traceability | DOORS, Jama, Polarion "suspect links"; NASA's LLM trace pipeline; TraceLLM (2602.01253); TVR for automotive (2504.15427); ProReFiCIA (2511.00262); DRILS (2610.33920) | Link requirements; flag links as suspect when one end changes; LLM-assisted change-impact analysis that leaves 2.1–8.5% of requirements to review | Work on retrieval or pairwise prompts over requirement lists. No multi-million-token records. No external ground truth for consequences. |
| Change-propagation research | EditPropBench (2605.02083): LLM editors fail to propagate edits to *implicit* dependents. Semantically seeded graph propagation (2606.18855). Merkle-DAG impact boundaries (2610.36549) | Show the problem is real and implicit dependencies are the hard part | Single documents or software artifacts, synthetic edits |
| Rules as Code | Catala, OpenFisca; LLM-to-Catala (NLLP 2025; ICML 2026 workshop); grading executable legal rules against real records (2611.24055) | Turn law into executable code, written by experts or LLMs, paragraph by paragraph | Do not discover cross-document dependencies at whole-record scale, and do not propagate a real change against an agency's own corrected outputs |
| Regulatory change management | MetricStream, CUBE, Harvey and similar (vendor claims) | Map new obligations to internal controls and policies | Retrieval-based mapping. No recomputation. No verified consequences. |

**Verdict.** "LLM finds dependencies, then a graph propagates impact" is **not** new.

What I could not find anywhere:
1. Discovering implicit dependencies across a **whole multi-document record, larger than 1M tokens**, in one reading.
2. Separating affected from **unaffected** artifacts, with scope.
3. **Executing** the dependencies that have formulas.
4. Scoring all of the above against **consequences an independent authority published later**.

That combination is the possible contribution. It holds only if the experiments show that the long-context read adds something the retrieval agent and the no-documents control cannot.

---

## 2. Related public work

**Atropos Nightshift** read 77 EU acts (about 2.7M tokens) in one request and found 27 of 30 planted cross-act contradictions, against 2 of 30 for 128K windows and 0 of 30 for BM25. Its plants were pre-registered by hash. We later used its released benchmark as our holdout (`RESULTS-E.md`).

**What we did not find in public work.**
- Take a real change.
- Trace it through several independently published documents.
- Separate what must change from what must not.
- Recompute the consequences.
- Match them against what an authority later published, including in documents that never mention the change.

---

## 3. Domain challenge (evidence so far)

| Domain | One change, many consequences? | Independent after-the-fact truth | Long-context need | Verdict |
|---|---|---|---|---|
| **CMS payment rules** | Yes. One IPPS data error reached 5 separately published rules (IPPS, SNF, IPF, hospice, IRF). | **Yes**: five correction notices, paired original and corrected tables, executable rate relationships | Yes: the five rules total about 1.82M tokens, and the dependency is prose with no shared keywords | **Best proving ground found** |
| Federal rules generally | Mostly local amendatory errors | Correction notices are small | Low | Weak |
| Financial restatements (10-K and 10-K/A) | Yes (restated items ripple through statements and notes) | XBRL diffs could give cell-level truth (unverified) | One 10-K is usually under 400K tokens | Plausible; a similar public project exists |
| Standards (HTML spec, 3GPP) | Yes | Follow-up fixes are sparse (HTML); 3GPP linked CRs unverified | HTML source is about 2M tokens | Thin ground truth |
| Software, semantic merges | Yes | Scarce and local (STALE 1/834; SAM's 28 are local) | Mostly local | Weak |
| Clinical guidelines and evidence | Yes | NICE surveillance decisions (unverified) | Moderate | Unexplored |
| Engineering, manufacturing, organisational policies | Yes | Rarely public | High | Product value high; proof hard |

**Reading.** CMS is the rare domain where an authority publishes the full set of consequences of a single upstream change, across several documents, with numbers. That makes it a proving ground.
- The product does not need to be "Medicare intelligence".
- The capability (propagating a change through an interconnected record of prose and tables) applies wherever derived documents depend on shared inputs: policy manuals, contracts, engineering specifications, financial reporting packs.
- But only CMS gives independent proof today.

---

## 4. Evidence independence (reserve)

- **Concrete form:** several publications that report the same participants, double-counted in a meta-analysis.
- **Ground truth:** Cochrane groupings of reports into studies.
- **The obstacle:** strong non-long-context baselines. Registry IDs, author overlap, site and sample-size blocking, then pairwise comparison of about 30K tokens per pair. Candidate pairs can be generated cheaply, so whole-corpus context is not obviously needed. Full texts are often paywalled.
- **Verdict:** lower Savant indispensability than the cross-rule change case. Keep as reserve. Not tested.
