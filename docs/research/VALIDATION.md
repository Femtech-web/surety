# Validation evidence: error discovery, change impact, and alternatives

Date: 2026-12-16. Companion to `../subq-contextmax-discovery.md`.

Labels:
- **[measured]**: produced by a script in this folder.
- **[read]**: taken from a primary document.
- **[reported]**: a third party's claim.
- **[judgment]**: my inference.

---

## 0. Decision and what is still unproven

**What the evidence supports.**
- **Drop "Errata Forecast" as the headline.** Most real correction items are one of four kinds:
  - deterministic: references, amendatory instructions, placeholders;
  - local typos;
  - data errors that no reader could see;
  - stale wording inside one long section.

  A Savant-exclusive share exists, but it is small (§2).
- **Change impact (Hypothesis B) is the stronger capability.** One verified case shows it clearly. In the FY2027 IPPS rule, two misclassified hospitals produced:
  - 26 groups of downstream corrections across about 1.27M tokens;
  - 10 corrected tables, with **cell-level ground truth that CMS itself published** (original and corrected files side by side).

  Only 5 of the 26 groups even mention the root terms (§3).
- **Executable data relationships turn change impact into something provable.** A relationship stated in prose reproduces CMS's corrected Table 1A to within a cent (§4). So text-derived dependency claims can be checked by code against published numbers. Anyone can challenge them without trusting a model, which is the Tensile shape.
- **The "propagation miss" errors sit between A and B.** In these, a finalised change does not reach every dependent passage. They are the most Savant-like errors in the Medicare corrections (§2.3).
- **Semantic merge conflicts: do not pursue as the main entry.** Real, dispersed, independently verified cases are scarce. STALE found 1 interference in 834 runs on 417 real Django pairs. Existing labels are local by construction. The common constructed failures are caught by type checkers or caller search. Coding is Savant's weaker area (§5).
- **Evidence independence is a credible reserve.** The concrete case is multiple publications of the same study, double-counted in meta-analyses. It is not validated here (§6).

**Recommended direction [judgment].** A change-impact engine for large authoritative records:
1. Savant reads the whole record and states every dependency of a given change, including what does **not** change.
2. Code executes the dependencies it can (formulas, tables) and checks them against published before-and-after artifacts.
3. The same machinery, pointed inward, finds propagation misses: decisions the record changed in one place but not another.

**Not yet proven, and the gate.** Savant's contribution over two things:
- (a) a model with no documents that knows how Medicare ratesetting works in general;
- (b) a template list of ratesetting terms (88% page recall at 7% precision).

A model that knows the IPPS pipeline from training could list many generic downstream items without reading anything. Savant has to win on **precision and on year-specific dependencies**. That needs API runs (§8).

**API dependency.** This machine has **no SUBQ, Anthropic, OpenAI or Gemini keys** [measured: environment check]. Every Savant arm, agent baseline, second long-context model and no-documents control is blocked until keys are provided. Everything else in this document ran without them.

---

## 1. Sources frozen against contamination [measured]

| Source | Versions | Where |
|---|---|---|
| FY2027 IPPS final rule 2026-15833 (884 pages in text, about 1.47M tokens by bytes/4) and correction 2026-19946 | FR text, XML, govinfo HTML | `sources/fr/` |
| FY2027 IPPS tables 1A–1E, 2, 3, 4A, 5, 8A–8C, 18 | **Original (FR) and corrected (CN) sheets, as CMS ships them** | `sources/cms/ipps-tables/` |
| CY2026 PFS final 2025-19787 and corrections 2025-21458 and 2026-04797 | FR text and XML | `sources/fr/` |
| CY2027 PFS final 2026-22743, OPPS final 2026-22739 | FR text and XML | `sources/fr/` |
| CY2027 PFS Addendum B | **2026-11-05 original** (Wayback capture of 2026-11-25) and **2026-12-08 update** | `sources/cms/pfs2027/` |

**The 8 December Addendum B update is an unannounced correction [measured].**
- No Federal Register notice exists yet.
- 267 code rows changed: 23 root changes and 244 one-cent ripple rows.
- Root changes:
  - malpractice RVUs set to 0 for 61640–61642, G0660–G0668 and 77417;
  - practice-expense changes for 98975, 98979–98981, 99091 and 99453;
  - global period of 0592T changed from ZZZ to XXX.
- **Any prospective test must use the 5 November files**, which are now hashed. The 8 December changes are early ground truth, not input.

---

## 2. Medicare correction notices, re-examined (your G1 points 1–7)

### 2.1 Roots versus downstream [read; keys in `answer-keys/`]

**FY2027 IPPS (2026-19946): 13 independent root errors.**

| Group | Roots |
|---|---|
| Not findable from any public text (4) | CCN 250078 wrongly treated as a converted REH; CCN 360068 kept rural after a timely cancellation; merger data for 4 hospitals in Factor 3; ICD-10-PCS FY2027 errata posted after the rule (two new codes) |
| Rule plus public sources (4) | a statute year typo (1886(m)(6)(B)(iv), 2027 → 2026); an invalid code M06.10 → M06.1; two amendatory-instruction errors |
| Rule only (4) | a meaning-reversing phrase ("so not to underscore"); "the criteria (31),(32),(33)" against the policy's "one or more of", 288 pages away; a wrong section reference; an arithmetic error in the update table |
| Uncertain (1) | 495.40 end date |

Downstream corrections:
- **26 groups of downstream corrections in the Federal Register, on 34 pages**, almost all caused by the two hospital errors;
- **10 corrected web tables**.

**The number of amended locations is not the number of errors.** Two root errors caused over 100 corrected figures and thousands of table cells.

**CY2026 PFS (2025-21458 and 2026-04797): 31 root clusters at 116 corrected locations.**

| Kind | Count |
|---|---|
| Propagation misses | 8 |
| Deterministic reference or structure errors | 7 |
| External-reference checks | 5 |
| Cross-section semantic | 4 |
| Typo clusters | 2 (about 30 locations) |
| Data or external changes | 2 |
| Uncertain or not an error | 3 |

### 2.2 What is discoverable, and by what

| | IPPS FY2027 | PFS CY2026 |
|---|---|---|
| Roots findable from the rule alone | 4 | 14 |
| Findable with public external sources (statute, code sets, eCFR, crosswalk files) | 4 | 13 |
| Not findable from public text (data, later errata) | 4 | 2 |
| **Long-context candidates** (evidence far apart, no lexical hook) | **1** | **7** |

**Deterministic linter on the PFS rule** (`scripts/a_deterministic_pfs.py`) [measured]:
- **5 of 27 discoverable roots caught exactly**: the placeholder code 77X09, the placeholder reference "XX.XX.x.(2)", the staging URL edit.cms.gov, most "this proposed rule" leftovers, and several unresolved section references.
- It also found **genuine errors CMS never corrected**:
  - "section XX of this final rule" (p.49494);
  - placeholder codes "77X05, 77X07, 77X08, and 77X09" still on p.49994;
  - malformed references such as "III.C.d.4.(3)".
- **So a finding absent from the notice is not automatically a false positive.**
- The section-reference checker's precision is low because my heading parser is rough. These are candidates, not confirmed errors.

**Other agencies, 65 correction-titled rules since 2026-07-01** [read: 5 sampled].
- Almost all are 1–5 pages, correcting modest rules.
- The dominant consequential class is **amendatory instructions that silently delete text**. ITAR 2026-19404, for example, accidentally removed §125.4(b)(10)(i)–(iii) and §126.1(a)(2)–(3).
- An instruction simulator run against the eCFR catches that class. It needs no long context.
- Other cases: the EPA Lime NESHAP regulation-text error was corrected two years later; FAA part 450 corrections came six years later.

### 2.3 The interesting middle class: propagation misses

In the PFS rule, CMS changed several decisions between the proposed and final rule but did not update every passage that depended on them:
- Small practices may report quality at the group (TIN) level. About 11 passages from p.49563 to 49699 still describe individual-only reporting.
- The definition "ASM low back pain participant" was dropped. Stale mentions remain on 4 pages.
- The two-calculation QP policy needed new definitions. The bullet list, the explanation and the amendatory instructions all omitted them.
- Several measure-set "with modification" changes were not reflected.

These are B's failure mode, a change not propagated, found as A, an inconsistency.

**[judgment]** Most of them sit inside one long section (about 150 pages, roughly 250K tokens). A 1M-token model could hold that section. **Savant's exclusive advantage here is not demonstrated.**

### 2.4 Is the official notice enough ground truth? (point 5)

- **For change impact:** the notice is enough at the level of artifacts and passages. **CMS's paired FR and CN tables give exact cell-level truth.**
- **The notice is incomplete** [measured]: Virginia's Table 8B capital cost-to-charge ratio changed from 0.018 to 0.019, and the notice mentions only Mississippi.
- **For error discovery:** the notice is a lower bound. The linter's uncorrected placeholders prove that.

---

## 3. Hypothesis B evidence: the IPPS cascade [measured]

| Measure | Result | Script |
|---|---|---|
| Downstream groups that mention the root terms (REH, §412.103, rural reclassification, merger, Factor 3) | **5 of 26** | `b_lexical_reach.py` |
| Precision of flagging every page that mentions a root term | 0–13% | same |
| Span of the downstream set | p.49669–50458, **about 1.27M tokens** | same |
| Template baseline, narrow (budget neutrality, standardized amount, fixed-loss, capital rate, impact tables) | 59% page recall at 16% precision (121 pages flagged) | `b_template_baseline.py` |
| Template baseline, broad | 88% recall at 7% precision (400 pages flagged) | same |

**Cell-level truth from CMS's paired original and corrected tables** (`b_table_diff.py`):

| Table | Changed | Character |
|---|---|---|
| 2 (hospitals) | 3,102 of 3,221 rows (10,240 cells), plus CCN 250078 restored | dense |
| 3 (CBSAs) | 465 of 473 | dense |
| 5 (MS-DRGs) | 727 of 769 | dense |
| 18 (Factor 3) | 1,235 of 3,013; 6 merged rows removed | half |
| 4A (out-migration) | **11 of 205 counties**, in California, New Mexico, Ohio, South Carolina, Virginia, West Virginia and Puerto Rico | sparse and computational |
| 8A, 8C | **Mississippi only** | sparse and deducible: CCN prefix 25 is Mississippi |
| 8B | **Mississippi and Virginia** (Virginia not in the notice) | sparse |

**Reading [judgment].**
1. Generic knowledge gets high recall at low precision. The real test is **scope and negatives**: what changes, how widely, and what stays fixed.
2. Some impacts are **computations, not text**. No reader, Savant included, can name the 11 counties without running the methodology on commuting and wage data.
3. The right scoring unit is the **artifact plus its scope**. Example: "Table 8A: urban Mississippi only", "Table 4A: some counties", "Tables 6A–6K and 10: unchanged". Exact cells are the right unit only where code can execute the relationship (§4).

---

## 4. Executable data relationships [measured]

**Test.** Take the factors and relationship stated in the correction notice's standardized-amount table (FY2026 base × update × seven budget-neutrality and outlier factors) and recompute Table 1A.

**Result.**
- Published corrected values: 4519.68 / 2328.32 / 4413.65 / 2273.70 / 4484.34 / 2310.11 / 4378.30 / 2255.49.
- Recomputed: 4519.68 / 2328.32 / 4413.64 / 2273.69 / 4484.33 / 2310.11 / 4378.30 / 2255.48.
- Maximum difference 0.01, which is rounding (`results/c_executable_table1a.json`).
- The change from original to corrected (4520.33 → 4519.68) is explained entirely by the corrected factors.

**Why it matters.**
- A dependency that Savant extracts from prose can be turned into code and **checked against CMS's own published numbers**.
- When a root changes, the executable part of the graph propagates exactly, and the corrected tables score it.
- A reviewer does not need to trust the model: run the formula and compare.

**Limit.** Many relationships need data CMS does not publish, such as claims-level MedPAR. Only part of the graph will be executable. Report the executable share honestly.

---

## 5. Semantic merge conflicts: critical assessment

**Evidence [read].**
- **SAM** (Da Silva, Borba et al., JSS 2024, arXiv 2310.02395). It generates unit tests for base, left, right and merge versions.
  - Result: **9 of 28 known conflicts detected (32% recall), 3 false positives**, on 85 change pairs from 51 scenarios in 31 Java projects.
  - The ground truth is "local", in the authors' words: "Our manual analysis is local". Global interference through distant callers is out of scope.
  - 13 of the 19 misses would be caught by adapted tests.
  - The authors also say semantic-conflict frequency "cannot be assessed without the developers' intentions".
- **LLM test generation** (Barbosa, Borba, Da Silva). Code Llama was integrated into the SMAT tool in 2025. The 2026 LUCIA work reports that "no single model surpassed traditional tools"; a combination of models did better, finding 3 more conflicts.
- **STALE** (Xia, Wu, Park, Sept 2026).
  - Among 834 runs on 417 real Django PR pairs, **only 1 showed interference**. The authors conclude: "merged PR history is a poor source of examples of unresolved parallel changes".
  - Constructed cases (rename, new required argument, or changed return type of 12 Django helpers) fail 97% of the time blind. A message describing the concurrent change recovers 82%.
  - No detection baseline is evaluated.
- **NP-Bench (2610.07261).** Proactive scope planning raises clean integration from 1/9 to 9/9 scenarios.
- **AIDev study (2607.04697).** Co-active agent PRs have textual conflicts 19.8% of the time (same agent) and 41.7% (different agents). These are textual, not semantic.

**Assessment [judgment].**

| Question | Answer |
|---|---|
| Real historical cases with dispersed dependencies and verified failures? | Scarce. Mined history filters them out (STALE). SAM's 28 are local. I found no public dataset of dispersed, test-invisible conflicts. Rust's bors rollup failures and Chromium reverts may hold some; unverified. |
| Would whole-repo context beat SAM, merge queues and tests? | Merge queues and CI catch every test-visible conflict. Type checkers and caller search catch the renames, signatures and return types that dominate constructed benchmarks. Savant's niche is test-invisible, distant behavioural interaction: exactly the class with no ground truth. |
| Executable counterexamples? | The best proof form: a test passing on base and each parent and failing on the merge is self-certifying. But it measures precision only. Recall stays unknown without labelled dispersed conflicts. |
| Savant fit | Coding is its weaker area (DeepSWE 66.4 vs Sonnet 71.0, vendor numbers). The repo-audit field already has 25+ entries. |
| Parallel AI agents | Real and timely, but the measured fix (a message describing the concurrent change) is cheap and does not need 4M tokens. |
| Configuration and interconnected systems | Plausible extensions. No ground truth located. |

**Verdict.** Not the main entry. It could become a strong agent-workflow demo only if a source of real, dispersed, test-invisible conflicts is found first.

---

## 6. Evidence independence [read; not validated]

**Concrete form.** Several publications that report the same participants (follow-ups, secondary analyses, conference versions, overlapping registry cohorts) and get counted as independent evidence in a meta-analysis.

- **Existing tools** deduplicate citation records well (Deduklick reports 99.51% recall). I found no tool for *different* papers with overlapping participants.
- **Ground truth would be** Cochrane reviews' grouping of reports into studies, which is expert and large.
- **The long-context argument:** pairing 100+ full methods sections, with different titles, authors and outcomes, is an all-pairs semantic comparison.
- **Strong baselines exist:** trial registration IDs plus author, site and sample-size matching work well for modern trials.
- **Access:** many full texts are paywalled; the PMC open-access subset limits scope.
- **Status:** a promising reserve. Not tested today.

---

## 7. Comparison [judgment]

Scored 1–5 on evidence gathered so far.

| Direction | Real problem | Independent ground truth | Savant indispensability | Executable proof | Originality vs field | Demo strength | Evidence status |
|---|---|---|---|---|---|---|---|
| **Change impact plus executable relationships (CMS first)** | 4 | **5** (paired original/corrected tables; notices; 8 Dec update) | 3, unproven against a no-documents control | **5** (Table 1A reproduced) | 4 (no rival seen) | 4 | strongest |
| Propagation misses (A∩B) | 4 | 3 (notice is a lower bound) | 2–3 (mostly inside one ~250K-token section) | 2 | 4 | 3 | medium |
| Errata Forecast, original A framing | 3 | 3 | 2 (deterministic and data errors dominate) | 2 | 3 | 3 | **weakened** |
| Semantic merge conflicts | 4 | 1 (scarce, local) | 2 | 5 for precision only | 2 | 4 | weak |
| Evidence independence (same-study detection) | 4 | 4 (Cochrane groupings) | 3 | 2 | 4 | 3 | unvalidated |
| Generic standards change impact (WHATWG HTML, 8.2 MB source) | 3 | 2 (few follow-ups) | 3 | 2 | 3 | 2 | thin |

---

## 8. The gate: pre-registered benchmark (needs keys)

**Data.** FY2027 IPPS as the primary blind replay. Then the CY2027 PFS 8 December roots (prospective-style), and other IPPS years if CMS's paired tables exist (unverified).

**Task B1.** Given only the original rule and the root change, list:
- every affected artifact (section or page, figure or table, scope, direction);
- every unaffected artifact.

The root change is stated as: "CCN 250078 is an IPPS hospital, not an REH, MGCRB reclass to CBSA 25060; CCN 360068 cancelled its §412.103 rural reclassification."

**Task A1.** Given the CY2026 PFS final rule, find passages inconsistent with decisions the rule finalised.

**Arms.**

| Arm | What it is |
|---|---|
| Deterministic | linter; template; instruction simulator against eCFR |
| Agentic retrieval | frontier model with BM25, embeddings and multi-hop tools, budget-matched |
| Savant, full context | whole rule; multiple samples |
| Savant, restricted | ≤1M tokens and section-only |
| Other native long-context model | ≤1M tokens, sections that fit |
| **No-documents control** | the same prompt with no rule text |

**Metrics, reported separately.**
- independent-root recall (A);
- downstream artifact recall and **scope accuracy**, including negatives (B);
- relationship accuracy (executable share checked by code);
- unsupported findings;
- abstention;
- run-to-run repeatability;
- cost, time to first verified finding, and total time.

**Scoring rules.**
- Undiscoverable roots (data errors) are excluded from A recall.
- Findings absent from the notice are adjudicated, not counted as false.
- Amended locations are never counted as independent errors.

**Pass condition.** Savant full context beats the no-documents control and the agentic baseline on B scope accuracy, especially negatives and sparse tables, by more than its run-to-run spread.

**Cost estimate [judgment].** Savant: about 20M input tokens, under $5. A frontier agent: about $10–40.

**Keys needed.** `SUBQ_API_KEY`, and one of Anthropic or OpenAI for the agent baseline. Optionally Gemini for a second long-context model.

---

## 9. Files

| File | Contents |
|---|---|
| `answer-keys/ipps-fy2027.json` | roots, downstream groups and web tables |
| `answer-keys/pfs-cy2026.json` | roots with kind and discoverability |
| `results/a_deterministic_pfs.json` | linter flags |
| `results/b_lexical_reach_ipps.json` | lexical reachability |
| `results/b_template_baseline_ipps.json` | template baseline |
| `results/b_table_diff_ipps.json` | cell-level table diffs |
| `results/c_executable_table1a.json` | Table 1A recomputation |
| `results/corrections_since_2026-07.json` | correction notices since July 2026 |
