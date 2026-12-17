# Pivot census: dependency-aware agent recovery and evidence independence

Date: 2026-12-17. Everything below was measured or read here, from the released data or the papers. No model calls were made.

## 1. What each resource actually contains

| Resource | Unique context per item (measured or stated) | Independent ground truth | Baselines | Executable | Availability |
|---|---|---|---|---|---|
| **Traverse / Scout** (arXiv 2609.17930) | Median 23–34 steps; range up to 200 steps. Scout was trained with a fixed window that fits whole trajectories. | Human per-step labels and first mistake (benchmark split: SWE 600, Terminal 721, BixBench 102 trajectories). | Six frontier judges find the first mistake in under a third of runs. Scout (trained) is far better. | Best-of-N on SWE-bench and Terminal-Bench tests. | No dataset found on HF or GitHub |
| **AgentRx** (microsoft/AgentRx) | 5.2 MB in total (tau-retail, Magentic) | Critical-step labels | n/a | tau-retail | Public |
| **Exgentic agent-llm-traces-v2** | 10,056 runs in 231 MB of parquet. Its `total_tokens` field is **cumulative** consumption, not unique context. | Outcome only (success, score) | n/a | Replay | Public |
| **AMA-Bench** (AMA-bench/AMA-bench) | Unique trajectory text: median about 19K tokens, 90th percentile about 100K, max about 950K. The cumulative `total_tokens` field reads higher (median 24K, max 1.03M). | 2,496 open QA (recall, causal, state updating, abstraction), judged by an LLM | Leaderboard | No | Public |
| **LongMemEval-V2** | **25M tokens per small haystack** (100 trajectories); medium up to 115M | 451 curated questions with evidence labels | No retrieval 1.3%; RAG 42.8%; RAG + notes 51.0%; AgentRunbook-R 58.6% (27 s); Codex 69.9% (177 s); AgentRunbook-C 74.9% (108 s) | No | Public |
| **StateMemBench** (arXiv 2608.19652) | **3K tokens** (set_a, 190 probes) and **7–15K tokens** (set_b, 132 probes) | Closed-pool gold and drift options | Full context: 0.15–0.39 (Qwen 9B/35B, GPT-5.4-Nano, DeepSeek-V4-Flash). BM25: 0.12. StateMem: 0.363. Frontier answerers untested. | No | Public (emmatliu/StateMemBench) |
| **memory-rollback** (arXiv 2608.10502) | 2.7 MB repository: a controlled benchmark plus an adapted LongMemEval-V2 subset | Node-level affected-state annotations | No repair, full reset, delete-retrieved, LLM-judge repair, MemAudit-style, AgentTrace-style | Simulated domain tools | Public. Provenance is **instrumented**; inferring natural-language edges is declared out of scope. |
| **AutomationBench** (zapier, used in Subquadratic's own SubQ 1.1 report) | 30 public tasks over 47 simulated SaaS tools; each seeded world is roughly 10–40K tokens | Assertion-graded end state | Official private set: SubQ 1.1 Small 13%, Opus 4.8 16%, GPT-5.5 18% | Yes; accepts any OpenAI-compatible `--base-url` | Public set only |

## 2. Findings

1. **No public agent-recovery dataset sits in Savant's window (about 1–3.5M unique tokens).**
   - The datasets with dependency or step labels are short: Traverse, AgentRx, StateMemBench, memory-rollback and AutomationBench.
   - The one long dataset, LongMemEval-V2, is 7–30 times larger than the window. Its questions are UI-detail recall: filter labels, default sort fields, false-premise abstentions. That is a memory benchmark, not dependency recovery.
   - Cumulative-token fields overstate size. AMA-Bench's cumulative `total_tokens` field reaches 1.03M, but its median episode is about 19K unique tokens.
2. **Where agent recovery is naturally hard, the bottleneck is reasoning, not context length.**
   - Traverse: frontier judges fail to find the first mistake in most runs of 200 steps or fewer.
   - StateMemBench: full-transcript baselines score 0.15–0.39 at 3–15K tokens, and "drift persists under perfect retrieval". StateMem's gain comes from explicit supersession structure (+15–32 points in a length- and cost-matched control), not from more context.
   - AutomationBench: SubQ trails Opus and GPT on end-state correctness, according to Subquadratic's own report.
   - A larger window does not address any of these failure modes, and Savant's agentic reasoning is below frontier.
3. **Agent work reaches Savant scale only as multi-run fleets or memory haystacks.** Both fall in categories the brief excludes:
   - evaluation and observability (Raven-1, LangChain, Dec 16);
   - generic memory (LongMemEval-V2).
4. **The space is already occupied in the competition:**
   - BlastRadius: whole-repo blast radius, then repair until tests go RED → GREEN;
   - agent-autopsy: forensic audit of multi-day, multi-agent campaigns in one request;
   - sg-evidence: why a conclusion changed across revisions;
   - recollect: auditing agent memory against its trace;
   - context-fidelity: recall over compacted sessions.
5. **Our own B1, B2 and C results fit this pattern.**
   - In long natural records with explicit structure, a frontier search agent matches Savant's accuracy.
   - Savant adds nothing when it assists that agent (C, A3).
   - In every run the task was a fixed inventory or a decision grid, so each item became a point lookup.

## 3. Evidence independence (the alternative)

- **In principle it suits Savant.** Shared origin shows up as diffuse, pair-specific cues: copied errors, reused figures, paraphrased passages. No query can name these in advance.
- **In practice there is no fast natural ground truth at Savant scale:**
  - Cochrane study–report linkage (several reports of one trial) is expert-labelled, but access is limited.
  - Registry-linked trial publications carry IDs and acronyms that make the task trivial, unless they are masked, which makes it constructed.
  - Wire-copy corpora (METER) are small, and n-gram methods already solve verbatim reuse.
- **The natural formulation, study linking, decomposes into per-document fingerprints** (N, sites, dates, arms) followed by matching. A short-context extract-then-match pipeline is a strong specialised baseline, so long context is unlikely to be binding.
- **Adjacent entries already exist:** cross-examine (contradiction and duplicate graph), contra, and retraction-reader.
- **Assessment:** not a better bet than the direction we are leaving.

## 4. The one regime nothing has tested

External results point to a single place where reading the whole context has beaten retrieval:
- Iluvatar Labs: keyword-free inference over novels;
- the Reg Z test: set, absence and "newest" questions, 6–2 for the full read.

All of our runs supplied an inventory or grid. None of them tested:
- **open-ended** discovery (no inventory),
- of **keyword-free** dependencies,
- in an **unfamiliar** record,
- with **many candidate locations**,
- scored at the **location level**, which a no-documents model cannot guess.

Any dependency-recovery product, for agents or for documents, needs Savant to win exactly there. The only natural, Savant-scale, keyword-free ground truth we hold is the FY2027 IPPS correction:
- 26 downstream groups across about 1.27M tokens;
- 21 of them never mention the root terms.

### Proposed decisive probe (not run; needs approval because it reuses the Medicare record as a test bed)

**Record.** The frozen IPPS record, made **prior-free** by systematically renaming programmes, terms and table names.

**Task.** "This input changed. List every location (page and quote) that must change." No inventory is given.

**Arms:**
- Savant, full context, 2 runs;
- Codex search agent, 2 runs;
- the **same model, chunked**: Savant extracts dependency edges per chunk, then propagates them (the 2608.10502 approach with inferred edges);
- deterministic lexical reach over the renamed terms.

**Metrics.** Location recall (overall and on the 21 keyword-free groups), precision, repeatability and cost.

**Go criterion.** In both runs, Savant full context beats both the Codex agent and the chunked method by at least 15 points of keyword-free recall, at equal or better precision.

**Cost.** About $1–2 of SubQ, two Codex runs, and about 3–4 hours.
