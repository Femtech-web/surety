# Experiment D: open-ended discovery of hidden downstream changes

Date: 2026-12-17. **Verdict: FAIL.** Savant's whole-record reading does not beat a strong search agent at discovering the downstream consequences of a real change. The search agent is far better, and more stable.

## Design

**Record.** The FY 2027 IPPS/LTCH PPS final rule (FR Doc. 2026-15833, 884 pages) plus 12 original CMS web tables, about 1.55M tokens.
- **Original:** the record as published.
- **Renamed (anti-memorisation control):** programmes, terms, acronyms, CFR parts, statute sections, URLs and table file names systematically renamed (Medicare → Halden, wage index → labor cost factor, IPPS → ARS, and so on; map in `exp-d/rename-map.json`). Page markers, numbers, CCNs and geography are unchanged, so locations stay comparable.

**Change.** The real post-publication data errors that CMS fixed in correction notice 2026-19946:
- CCN 250078 was wrongly excluded as a converted Rural Emergency Hospital;
- CCN 360068's rural reclassification had been cancelled.

**Task.** Open-ended: "find every location whose published content must change". There is **no inventory**. Locations are scored by page, so a model cannot guess them from prior knowledge.

**Ground truth.**
- 24 downstream correction groups on 32 pages, from CMS's notice.
- **21 of the 24 never mention the changed hospitals or root terms (keyword-free).**
- Table-level labels for the 12 web tables.

**Blinding.**
- The notice, keys, prior runs and reports were AES-sealed during all runs.
- The archive was verified by extract-and-diff before the plaintext was removed.
- Codex logs were audited: all reads were inside the arm's own record, with no web use.
- Savant and Snap see only what is sent to them.

**Adjudication.**
- The protocol was fixed before scoring (`exp-d/ADJUDICATION.md`).
- Unlisted pages first got a deterministic restatement test.
- They then went to a blinded, shuffled independent reviewer (a fresh Claude Opus session that was not an arm).

## Results

Keyword-free recall is out of 21; groups are out of 24. Strict precision counts only pages the notice lists; adjudicated precision also counts valid-unlisted pages.

| Arm | Record | Keyword-free | All groups | Pages flagged | Strict precision | Adjudicated | Verified quotes | Cost and time |
|---|---|---|---|---|---|---|---|---|
| **Codex search agent** (gpt-6.1-sol, xhigh), run 1 | original | **19** | 21 | 28 | 0.929 | 0.964 | 116/117 | 254K tokens, 850 s |
| Codex, run 2 | original | **19** | 21 | 30 | 0.867 | 0.900 | 121/124 | 226K tokens, 778 s |
| Codex, run 1 | renamed | **19** | 22 | 30 | 0.933 | 0.967 | 104/105 | 268K tokens, 832 s |
| Codex, run 2 | renamed | **19** | 21 | 28 | 0.929 | 0.964 | 113/114 | 255K tokens, 820 s |
| Savant full context, run 1 | original | 6 | 7 | 9 | 0.889 | 1.000 | 11/20 | $0.175, 440 s |
| Savant full context, run 2 (cached) | original | 10 | 10 | 16 | 0.750 | 0.750 | 21/29 | $0.033, 372 s |
| Savant full context, run 1 | renamed | 13 | 15 | 22 | 0.727 | 0.727 | 45/50 | $0.174, 525 s |
| Savant full context, run 2 (cached) | renamed | 4 | 5 | 5 | 1.000 | 1.000 | 14/16 | $0.025, 223 s |
| Savant + BM25 retrieval (100K tokens) | original | 6 | 6 | 19 | 0.316 | 0.368 | 14/36 | $0.015, 117 s |
| Savant + BM25 retrieval (100K tokens) | renamed | 3 | 3 | 13 | 0.231 | 0.231 | 19/32 | $0.022, 330 s |
| Snap 1.3 page screening (p ≥ 0.5) | both | 0 | 0 | 0 | n/a | n/a | n/a | $0.075, 17 s |
| Snap at p ≥ 0.05 | original | 5 | 6 | 62 | 0.129 | n/a | n/a | same |
| Snap at p ≥ 0.05 | renamed | 16 | 17 | 115 | 0.183 | n/a | n/a | same |
| Lexical reach (pages naming the root terms) | both | 1 | 3 | 29 | 0.103 | n/a | n/a | free |
| Savant chunked dependency graph (42 excerpts, 2,603 nodes; seed, then graph walk) | original | 0 | 1 | 5 | 0.200 | n/a | 12/12 | $0.473, 5,140 s |
| Savant chunked dependency graph | renamed | 0 | 1 | 3 | 0.333 | n/a | 12/12 | $0.523, 4,657 s |
| Cascade loop (post-hoc): investigate, 2 expand rounds, quote verification | original | 15 | 16 | 29 | 0.621 | 0.655 | 53/60 | $0.397, 1,999 s, 5 calls |
| Cascade loop (post-hoc) | renamed | 9 | 10 | 18 | 0.611 | 0.611 | 28/30 | $0.256, 1,946 s, 5 calls |

**Cascade loop (post-hoc arm D2).**
- Pre-registered after D's scores were seen. The prompts had been frozen before unsealing.
- Pass bar: at least 19/21 keyword-free recall and at least 0.85 precision on both records. **Fail.**
- Expansion rounds raise recall over a single pass (original 6–10 → 15), but precision falls to about 0.6, and the loop takes about 33 minutes against Codex's 14.
- Two unlisted pages from this arm (49608, 50385) were not adjudicated. Counting both as valid would raise precision only to 0.69.

**Repeatability.** Page-set overlap (Jaccard) between Savant's two runs is 0.19 on the original record and 0.23 on the renamed one. Codex found the same 19 keyword-free groups in all four runs.

**Complementarity.**
- Across all Savant full-context runs, Savant found **one** group that Codex never found: G07, national average CCRs, in one original run.
- Codex found 7–8 groups that Savant never found.
- Even counting Savant's evidence pages and its "uncertain" list as hits, its best run reaches 17 of 24 groups.

**Renaming.** Removing Medicare vocabulary did not hurt Codex at all (19/21 on both records). Its advantage comes from searching and reading, not from prior knowledge of Medicare.

**Savant as completeness reviewer (post-hoc arm D3).**
- Pre-registered in `exp-d/PREREG-D3.md` before running.
- Savant got each Codex run's list and was asked for further dependents, using the frozen expand prompt.
- Pass bar: at least one new true group, with additions at least 50% correct, in 3 of 4 runs.
- **Fail: 0 of 4.**
  - On the original record it added 7 and 4 pages, none of them correct.
  - On the renamed record it recovered one group Codex had missed in each run (G10 in one, G20 in the other), each alongside 12 incorrect pages, so its additions were about 8% correct.

**Savant as the model inside the Codex agent harness (post-hoc arm D4).**
- Pre-registered in `exp-d/PREREG-D4.md` before running.
- Setup: same harness, prompt and record as the Codex arm; only the model provider changed. Answer files were sealed again during the runs, and the logs show every read was inside the record.
- Pass bar: at least 17/21 keyword-free recall and at least 0.85 precision on both records. **Fail.**
- Original record:
  - run 1 ended after 144 s with a tool call written as plain text, so there was no answer (a harness failure);
  - the allowed retry found 14/21 keyword-free and 17/24 groups, at precision 0.786 (adjudicated 0.821), using 465K tokens over 42 min.
- Renamed record: 11/21 keyword-free and 12/24 groups, at precision 0.800 (adjudicated 0.850), using 798K tokens over 30 min.
- On the original record, the agentic harness improved Savant's recall over its single pass, but it is clearly below gpt-6.1-sol in the same harness (19/21 in every run), and slower.

## Adjudication of unlisted pages

49 unlisted pages, pooled across all arms, were reviewed. Verdicts: **1 valid-unlisted, 9 plausible, 39 invalid.** Verdicts and reasons are in `exp-d/adjudication-results.json`.

**Valid-unlisted: page 50393.** The page states "we calculated an incremental GAF budget neutrality adjustment factor of 0.9916 for FY 2027".
- CMS's notice corrects this factor to 0.9915 where page 50394 restates it, but never corrects page 50393.
- **The official correction notice is itself incomplete.**
- I confirmed this deterministically: a whole-record scan for old values the notice corrected finds exactly this one unlisted restatement within the data change.
- Found by: Codex in all 4 runs, Savant full context in 1 of 4, and BM25 retrieval in 1 of 2.

**Plausible pages.** Nine pages derive from corrected tables, but a change at the displayed precision cannot be shown. Examples:
- the capital outlier factor 0.9677 (0.967684 → 0.967699 still rounds to 0.9677);
- narrative restatements of impact-table percentages that the corrected tables leave unchanged.

## Interpretation

1. On a real, structured, 1.55M-token record, an agent with shell search tools beats a single 4M-context pass on every measure:
   - recall of hidden consequences, 19/21 against 4–13/21;
   - stability across runs;
   - evidence fidelity, 99% of quotes verified against 55–90%.
   Savant is 10–100 times cheaper per pass, but that does not offset a recall gap of this size.
2. The renamed record removes any advantage from prior knowledge, and the agent still wins. It navigates by the record's own structure: section headings, table titles and stated formulas.
3. This matches B1, B2 and C, where every arm tied when an inventory turned each item into a lookup. With the inventory removed, the agent pulls far ahead.
4. Snap is not a useful page-level screener for this change: it gives almost no signal above p = 0.1.
5. A product built on "Savant discovers hidden consequences that agents miss" is contradicted by this evidence.
