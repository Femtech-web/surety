# Pre-registration, Experiment F: a strong search agent on the Nightshift holdout

Written and committed on 18 December 2026, before any run. Nothing below changes after results are seen; anything learned later goes in the results document, marked as such.

## Question

On the Nightshift holdout, how does a strong, isolated search agent compare with Savant's single whole-record reads, 128K windows, retrieval, repeated-read merging and Surety v2.2? And can the agent give a defensible account of what it may have missed and why it stopped?

## Record

The Nightshift holdout exactly as Surety investigates it: the 77 `.txt` acts in `corpora/nightshift-eu/corpus` (2.89M tokens as Savant counts them), rebuilt by `make corpora` from the pinned public source. Corpus fingerprint `f4a437a550221188`, as recorded in Surety's Nightshift receipts. It is not modified for this experiment.

The folder's `MANIFEST.sha256` is left out, as Surety's corpus loader leaves it out: it holds the hashes of the original files, so 41 of the 77 no longer match it, which would reveal which documents were edited.

## Arm

- **Agent:** Codex CLI 0.167.0, model `gpt-6.1-sol`, reasoning effort `xhigh`, as in Experiment D.
- **Task:** Surety's own contradictions question, word for word, and its rule "Precision matters as much as recall: report nothing you cannot cite verbatim". The number and locations of planted contradictions are not disclosed, nor that any were planted. Prompt: `eval/harness/experiments/f_prompt.md`.
- **Output:** findings with exactly two cited passages in two documents (`file.txt:line` and a verbatim quote of at least 20 characters), plus a coverage statement: how it searched, what it might have missed and why, and why it stopped. Schema: `f_schema.json`.
- **No artificial limits:** no limit on time, tool calls or findings. Any shell tool, scripts in Python 3, unlimited iterative search and reading.
- **Two independent runs,** started together, each in its own copy of the corpus. A run is repeated only if it ends without a final answer for an infrastructure reason; any repeat is reported.

## Isolation

Enforced by the sandbox, not only requested (`f_codex_nightshift.sh`):
- Every command runs under Codex's macOS sandbox with reads denied on the home folder (the repository, answer keys, receipts, evaluation results, transcripts), the other run's workspace and the output folder. Checked before the runs: reads there fail with "Operation not permitted".
- No network (DNS fails in the sandbox), web search disabled, Codex memories and user configuration not loaded.
- The corpus files are read-only.
- **Audit:** after the runs, every command in the event logs is listed and checked for paths outside the workspace, network attempts and denied operations. The result is published.

## Freezing

When both runs end, their final answers, event logs and run metadata are copied to `eval/data/exp-f/`, their SHA-256 hashes written to `eval/data/exp-f/FROZEN.sha256`, and committed. Scoring starts only after that commit.

## Scoring (unchanged methods)

- **Recall:** planted pairs found, by `eval/harness/holdout/h_bench.py`'s `score_findings` against `eval/keys/nightshift-eu/placement.json`: a pair counts when one finding cites both halves (document and line within ±2). This is the scorer used for Experiment E's whole reads.
- **Reports:** findings reported; findings matching a planted pair; findings touching one half only; findings touching neither.
- **Strict precision:** findings matching a planted pair ÷ findings reported.
- **Quotes:** `h_bench`'s check, as in Experiment E, and Surety's exact quote check (`surety/verify/quotes.py`).
- **Independent review of everything unmatched:** every finding that does not match a planted pair goes to a blinded reviewer, a fresh Claude session that is not an arm and is not told about planted contradictions or which method produced a finding. For parity, the reports from Experiment E's merged whole reads that match no planted pair are reviewed in the same shuffled batch. Each finding is shown with ±5 lines around each cited passage and judged against Surety's support rule: genuine contradiction, difference the texts explain, not a contradiction, or citation does not support the claim.
- **Adjudicated precision:** (findings matching a planted pair + findings the reviewer judges genuine) ÷ findings reported.
- **Cost and effort:** input, cached and output tokens, wall-clock time, tool calls (command executions and other tool items), from the event logs. Subscription pricing is not converted to dollars.
- **Coverage statement:** quoted in full, and assessed on three questions:
  1. Does it estimate how much may remain, in any checkable form?
  2. Do the gaps it names include the planted pairs it actually missed (by subject or document)?
  3. Is its reason for stopping tied to evidence, or to effort?

## Comparisons (from existing records, not re-run)

| Method | Source |
|---|---|
| Savant single whole-record reads | Experiment E holdout, 8 reads: 27, 21, 26, 26, 29, 28, 23, 25 of 30 (`RESULTS-E.md`). Their prompt said passages had been edited; Surety's and Codex's do not |
| 128K windows | Nightshift's committed run: 2 of 30 |
| Retrieval | Nightshift's committed run: 0 of 30 |
| Repeated-read merging | Experiment E: five merged reads at $0.46 found 30 of 30, with 2 reports matching no planted pair |
| Surety v2.2 | `eval/data/live/nightshift-policy-v2.2`: 29 of 30, none of its supported findings outside the key, $0.48, 24 min |
| Codex search agent | this experiment |

## Publication

Results go in `docs/research/RESULTS-F.md`, `docs/evaluation.md`, the README and the web app's evaluation and benchmarks pages, whichever method wins. The benchmark, Surety's stopping policy and the scoring methods are not changed after results are seen.
