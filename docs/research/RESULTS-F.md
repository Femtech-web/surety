# Experiment F: a strong search agent on the Nightshift holdout

Run on 18 December 2026 under the pre-registration in [`prereg/PREREG-F.md`](prereg/PREREG-F.md). Order of commits: pre-registration `c53c953`, scorer `e5d8994`, frozen outputs `35c0b76`, scores `7b34859`. Everything is in `eval/data/exp-f/`.

## Result

**An isolated Codex search agent matched Surety on Nightshift.** In two independent runs it found 29 and 23 of the 30 planted contradictions. Every finding it reported was a planted pair, and every one of its 104 quotations was exact at the cited line. Surety v2.2 found 29 with none outside the key.

So Nightshift does not show that Savant is needed against a capable search agent. Searching with tools is not limited by a context window, and each planted pair names the same subject in both halves ("repair voucher", "cyber clinic"), which search can find. Whole-record reading still beats 128K windows (2 of 30) and retrieval (0 of 30), which are capped by construction.

Neither method knew what it had missed. Each missed different pairs, and Surety v2.2 and Codex's second run together cover all 30.

## All six methods

| Method | Found (of 30) | Reports not matching a planted pair | Effort | How it decided to stop |
|---|---|---|---|---|
| Savant, one whole-record read (Experiment E, 8 reads) | 21–29 per read | 16 of 145 across the first five reads; the reviewer found all 16 cite the wrong lines | about $0.30 cold, $0.04 cached | single pass |
| 128K windows (Nightshift's committed run) | 2 | — | — | single sweep |
| BM25 retrieval (Nightshift's committed run) | 0 | — | — | 10 calls |
| Merging the first five whole reads ($0.46) | 30 | the same 16 mis-cited reports; none a genuine extra contradiction | $0.46 | none; "stop when nothing is new" stops with items missing in 61% of orderings |
| **Surety v2.2** | **29** (missed P29) | 0 supported findings outside the key | $0.48; 6 calls; 17.3M input tokens (14.4M cached), 93K output; 24 min | estimates and fixed rules, re-derivable from the signed receipt; they put 0 remaining, one short |
| **Codex search agent, run 1** | **23** (missed P07, P08, P10, P18, P20, P22, P28) | 0 | 43 commands; 7.08M input tokens (6.57M cached), 30K output including 14K reasoning; about $1.98–3.81 at API list prices; about 34 min awake | its searches stopped producing candidates; no estimate |
| **Codex search agent, run 2** | **29** (missed P18) | 0 | 32 commands; 4.83M input tokens (4.37M cached), 24K output including 9K reasoning; about $1.59–3.06 at API list prices; about 31 min awake | the same |

- **Not compared on equal terms:** the Experiment E reads were told that passages had been edited; Surety and Codex were not. Codex ran on a ChatGPT subscription; its dollar figures are API-equivalent estimates (below).
- **Quotes:** Codex 46 of 46 and 58 of 58 at the cited lines, by both `h_bench` and Surety's quote check. Savant's whole reads sometimes cite the wrong line; Surety's quote check rejects those before anything is counted, which is why its supported set had none.

## Cost estimate

The pre-registration reported Codex's effort in tokens only, because the runs used a ChatGPT subscription. This API-equivalent estimate was added after scoring, and changes no pre-registered measure.

**Model.** The run script (committed before the runs) passed `-m gpt-6.1-sol -c model_reasoning_effort="xhigh"` with `--ignore-user-config`. A one-line session with the same flags on the same Codex CLI (0.167.0), run afterwards, recorded `model: gpt-6.1-sol, effort: xhigh` in its session file and no model reroute. The runs themselves were ephemeral and left no session file. Reasoning effort changes how many tokens are used, not their price.

**Codex's token counts.** Each run reports one cumulative usage record (`turn.completed` in `codex-*.events.jsonl`).
- In Codex's `TokenUsage` ([`codex-rs/protocol/src/protocol.rs`](https://github.com/openai/codex/blob/main/codex-rs/protocol/src/protocol.rs)), cached input is part of `input_tokens`: `non_cached_input()` is `input_tokens - cached_input_tokens`.
- Reasoning tokens are counted as part of output, as the Responses API reports them (see the caveats below).
- Neither run wrote to the cache (`cache_write_input_tokens` 0).

**Prices.** `gpt-6.1-sol`, standard tier, per 1M tokens ([announcement](https://openai.com/index/introducing-gpt-6-1-sol/), [pricing](https://developers.openai.com/api/docs/pricing)):

| Rate | Input | Cached input | Output |
|---|---|---|---|
| Up to 272K input tokens per request | $2.00 | $0.10 | $10.00 |
| Above 272K input tokens, applied to the whole request | $4.00 | $0.20 | $15.00 |

| Run | Non-cached input | Cached input | Output | At short-context rates | If every request were long-context |
|---|---|---|---|---|---|
| 1 | 510,289 | 6,571,233 | 29,988 | **$1.98** ($1.02 + $0.66 + $0.30) | $3.81 |
| 2 | 456,471 | 4,369,904 | 23,921 | **$1.59** ($0.91 + $0.44 + $0.24) | $3.06 |

**Caveats.**
- The usage is cumulative, so how many requests passed 272K input tokens is not known. The API cost lies between the two columns.
- Codex's source does not itself show that reasoning is inside `output_tokens`. If reasoning were billed on top, add $0.14 (run 1) and $0.09 (run 2).
- Requests that timed out while the host slept appear in no usage record. Any that were processed anyway would add to the figure.
- These are list prices for this agent and configuration, not what the subscription cost. Other agents, models and settings will differ.

## What the agent did

From its event logs: it indexed all 77 documents (98,031 lines) and compared repeated and stemmed phrases, rare shared words, named subjects and numeric templates across documents. It then read candidate pairs in context and checked every quotation against its line before answering. Its scratch scripts are kept in `eval/data/exp-f/scratch-1` and `scratch-2`.

## Why the two runs differ

Run 1 saw all seven pairs it did not report: each subject appears 6–9 times in its own search output. Its coverage statement says it "omitted compatible nested bounds, minimum requirements and nonexclusive eligibility expansions", and all seven have that shape. For example, one act requires the SME cybersecurity alert hotline to acknowledge alerts "within four hours", and another "within 72 hours". A four-hour acknowledgement satisfies both.

Run 2 reported pairs of that shape but dropped P18 ("at least one regional cyber clinic" against "no fewer than five") as statements that can coexist.

The benchmark's key counts all of them as contradictions: different values for the same named rule. Surety's question asks for "incompatible statements about the same specific subject (… threshold or amount)". The two runs drew that line in different places. The difference is interpretation, not search.

## Did the agent know what it might have missed?

Its coverage statements, verbatim:

> **Run 1.** *Method:* Indexed all 77 documents (98,031 lines); compared cross-document word sequences, rare terms, paraphrases and numeric templates; searched candidate subjects; checked surrounding context for amendments and scope differences; verified every quotation against its cited source line. *May have missed:* Conflicts expressed through distant cross-references, implicit subjects or substantially different wording may remain. Compatible nested bounds, minimum requirements and nonexclusive eligibility expansions were omitted. *Why stopped:* Successive phrase, numeric and document-outlier searches produced no further substantiated candidates after contextual review and citation validation.

> **Run 2.** *Method:* Indexed all 77 documents (98,031 lines). Compared repeated phrases, stemmed phrases, rare shared words, named subjects and numerical rules; checked surrounding passages and references for scope, amendments and regime differences. Verified every quoted passage against its stated source line. *May have missed:* Implicit conflicts requiring several cross-references, or passages describing the same subject with little shared wording, may remain. Candidate generation and prioritisation were automated; contextual review was selective rather than a manual reading of every line. *Why stopped:* Successive phrase, numerical, outlier and rare-word searches produced no further reportable conflicts. Retained pairs were checked in context and all 58 citations passed exact-text and line-number validation.

Against the pre-registered questions:
1. **An estimate of what remains?** No, in either run. Neither says how many might be missing.
2. **Do the named gaps match the actual misses?**
   - **Run 1, partly.** Its omitted category covers all seven of its misses, but it does not say how many it omitted, so a reader cannot tell that 7 of 30 are affected.
   - **Run 2, no.** Its stated gaps (implicit cross-references, little shared wording) do not describe P18, which it saw and judged compatible.
3. **A stopping reason tied to evidence?** Only to its own searches running dry. That is a saturation rule of the same kind as "stop when nothing is new", which Experiment E showed stops early in 61% of orderings. Run 1 stopped by that rule with 7 key items unreported.

Surety's stop is no guarantee either: its estimates put 0 remaining while P29 was missing. What differs is the form. Surety's estimate is numeric, its assumptions are stated, and its rules can be recomputed from a signed receipt. The agent's account is prose that cannot be checked.

## Isolation and audit

- **Sandbox:** every command ran under Codex's macOS sandbox with reads denied on the home folder (the repository, answer keys, receipts, results and transcripts), the other run's workspace and the output folder. There was no network, web search was off, and memories and user configuration were not loaded. The leaking `MANIFEST.sha256` was left out (see the pre-registration).
- **Audit:** none of the 75 commands referenced a path outside its workspace or a network tool, and none was denied. So neither agent tried to look elsewhere.
- **Corpus intact:** both workspace corpora hashed identical to the original afterwards.

## Deviations, and corrections after scoring

1. **The host machine slept during most of the runs.**
   - Of the 5.3 hours between start and finish, it was asleep for 4.7, apart from short maintenance wakes; Codex reconnected after each, and both runs finished with complete answers.
   - Awake time comes from macOS's power log (`sleep.json`; maintenance wakes count as awake). Raw wall-clock times are in `scores.json`.
   - Per the pre-registration, a run is repeated only if it ends without an answer, so neither was repeated. Whether the interruptions changed what the agent did is not known.
2. **Two reporting fixes to the scorer, made after the first scoring.** Neither affects recall, precision or the quote checks.
   - The tool-call count had included the reconnection error events (+1 per run).
   - The outside-workspace check had flagged Python division in commands (`/len`, `/2`) as paths; it now uses the stricter pattern published in `f_score.py`.

## What it changes

- **The distant-evidence claim narrows.** Whole-record reading finds pairs that windows and retrieval structurally cannot. On Nightshift it is not necessary against a search agent with tools. Together with Experiment D (IPPS), a capable search agent has now matched or beaten whole-record reading on both records.
- **What Surety adds over an agent is not recall on this benchmark.** It is a stopping decision with a stated, recomputable estimate and a signed receipt, at a known dollar cost. That estimate was still wrong by one item here.
- **The two methods miss different things.** Surety missed P29, Codex P18 (and run 1 seven more by interpretation), and together they found all 30. A search agent is a natural independent second method for Surety's capture–recapture estimates, as the gap analysis first proposed. That is not built or tested.
