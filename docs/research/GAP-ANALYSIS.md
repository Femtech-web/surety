# Contextmaxxing gap analysis: what the field establishes, what it leaves open, and our alternative

Date: 2026-12-17. Method: the Landfall reasoning. Ask what the host most needs, what the field already proves, and what still stands between the host's technology and organisations relying on it.

## 1. What the field collectively establishes

About 190 public entries. I read about 40 closely, including SiliconSmith, TieOut, BlastRadius, NegSpace, Agent Autopsy, Deal Proof and Elide, plus the memory and orchestration projects.

| Capability | Status | Examples |
|---|---|---|
| One cached request over a whole corpus, returning structured JSON | **Commodity.** Shown in every domain: code, firmware manuals, finance, data rooms, law, science, agent histories and incidents. | BlastRadius 834K, NegSpace 2.85M, SiliconSmith 1.36M, Elide 2.31M, Deal Proof 2.07M, agent-autopsy multi-million |
| Deterministic gates on model output (quotes, line spans, numbers, certificates) | **Standard in the strong entries** | contextmax-evidence-gate, Warrant certificates, TieOut's golden-blind verifier, agent-autopsy, sg-evidence |
| Executable closure | **Shown in code and firmware** | Tests going RED → GREEN (BlastRadius, NegSpace, patchcite); compile, held-out SVD and emulator boot (SiliconSmith); amounts that tie (TieOut) |
| Prefix-cache economics for iterative loops | **Well understood:** 99%+ reuse and about $0.03 per pass at 2–3M tokens | NegSpace lenses, Blackbox branches, Elide follow-ups |
| Snap as a cheap typed gate | **Emerging** | SiliconSmith invariants, NegSpace and Remand triage, Blackbox entailment |
| Whole-history memory for agents | **Crowded** | context-fidelity recall MCP, opencode-savant-memory, CORTEX harness, Nightshift, uncompact |

## 2. What the field leaves incomplete

1. **The proof is self-constructed.**
   - Nearly every headline result uses items the author planted (NegSpace 12, Deal Proof 24 chains, Nightshift 30, agent-autopsy 8, Blackbox and TieOut synthetic corpora).
   - The comparisons are against weak baselines: BM25 top-k, or a 15-turn grep agent at 128K.
   - Almost nobody tests against a strong frontier agent on natural ground truth.
   - We did: on a real 1.55M-token federal rule, a Codex agent found 19 of 21 hidden consequences against Savant's 4–13.
   - **The field's evidence does not tell an organisation whether Savant will work on its own task.**
2. **Nobody reports what was missed.**
   - Every entry reports what it found. None estimates what it did not find.
   - A single Savant read silently returns a different ~20% subset each time: Jaccard 0.19–0.23 between repeated reads, in our runs.
   - On planted benchmarks this is invisible, because recall is computed against the author's few items. In production there is no key at all, so a reviewer cannot tell 10 findings out of 12 from 10 out of 40.
   - Deal Proof merges repeated reads, which is the right instinct, but it does not estimate what remains.
3. **Snapshots rather than lifecycles.** Entries audit a frozen corpus once. The consequential loop is almost absent: a change arrives, find what it touches, fix it, prove the rest unchanged, re-certify. BlastRadius (code) and TieOut (human-approved ledger) are partial exceptions.
4. **Everyone rebuilds the same plumbing**, with no shared contract: corpus packers, cache keys, quote gates, cost receipts, token-rate lease limiters, stall retries.
5. **Nobody routes by evidence.** No entry assigns each step to deterministic code, Snap, Savant or an agent based on measured performance. Subquadratic's own roadmap describes exactly this division of labour ("Savant can manage long-term context… allowing other models to focus on specialized reasoning and execution"; Savant–Snap integration).

## 3. What stops organisations benefiting fully from Savant today

- **Fit is unknown.** Gap 1. Our own data shows the answer can flip from "use Savant" to "use an agent".
- **Completeness is unknowable.** Gap 2. In diligence, compliance and release review, what matters is the cost of a miss, and a confident single read with silent omissions is the worst failure mode.
- **Operational friction:**
  - 4–9 minutes per pass;
  - occasional 15-minute stream stalls;
  - 429s under a cap of about 5M tokens per minute;
  - the cache expires after roughly 20 minutes idle;
  - any edit inside the packed prefix invalidates the cache from that point on.
- **Measured model limits:** open-ended enumeration (our Experiment D); weaker agentic tool use (our B1, 0.719 vs 0.849; SubQ's own AutomationBench numbers).

## 4. The underlying unmet need

- Subquadratic's top need is organisations moving consequential, recurring work onto Savant and Snap.
- The barrier is not capability demos; there are about 190 of those. It is **assurance**: "did the read cover everything that matters, and how do I know when I'm done?"
- The field answers with quote gates, which prove that what was found is real. Nobody answers the harder question of how much was not found.

That points to a genuinely different opportunity. It is not a combination of competitor features.

### Recommended alternative: completeness assurance for whole-record review

**Turn Savant's economics and its run-to-run variance into a measurement of what a review has missed.**

- **The measurement.** Capture–recapture estimation, used for population counts, the census post-enumeration survey and software-inspection defect counts, works out how many items exist from the overlap between independent samples.
  - Repeated cached Savant reads cost about $0.03 each and vary from run to run, so they can serve as independent samples.
  - An agent's search can serve as an independent second method ("dual-system estimation").
- **The loop:**
  1. read;
  2. cluster findings by location, deterministically;
  3. verify every quote deterministically;
  4. estimate the total and the number remaining, with an interval;
  5. decide whether to read again, escalate to an agent on the under-covered areas, or certify;
  6. record it all in a receipt.
- **The output.** A completeness certificate: "found 21; estimated 23 (interval 21–27); 2 likely remaining, concentrated in X; cost $Y".

**Why only Savant makes this practical.**
- The estimator needs several independent passes over the whole record.
- With frontier agents at about 250K tokens and 14 minutes each, that is prohibitive.
- With cached Savant reads it costs cents, and the variance that hurts a single read becomes the signal.

**Snap's role.** Typed same-item decisions (deduplicating findings across reads with a choice question) and stop/continue/escalate routing. This is the work Snap is built for: cheap, fast, structured.

**The Crux principles:**
- deterministic code for clustering, quote checks, estimators and receipts;
- specialised models for reading (Savant), typed decisions (Snap) and targeted search (an agent, only when the estimate says coverage is short);
- composable stages with JSON in and out;
- strict structured outputs;
- measured cost and latency per pass and per certificate.

**Fit to the prizes:**
- **Document Intelligence:** whole-record review with quantified completeness.
- **Agent Workflow:** an autonomous read–estimate–escalate–certify loop.
- **Grand Prize:** it addresses the main obstacle to enterprise adoption, and serves the host's own goal.
- **Infrastructure:** it wraps any Savant application. Cascade, Deal Proof-style data rooms and code audits can all call it.

**Preliminary evidence from data we already have**, with ground truth of 24 groups:

| Samples | Found | Estimated total | Note |
|---|---|---|---|
| Original record: Savant read 1 (7) × read 2 (10), overlap 3 | 14 | Lincoln–Petersen 23.3, Chapman 21.0 | Correctly warns that about 10 are missing |
| Renamed record: Savant read 1 (15) × read 2 (5), overlap 5 | 15 | 15.0 | Underestimate: the reads are not independent, because some items are much harder to find |
| Original: Codex (21) × Savant union (14), overlap 13 | 22 | 22.6 | Close to the truth |
| Renamed: Codex (22) × Savant union (15), overlap 15 | 22 | 22.0 | Close to the truth |

**The honest risk.** Items that are hard to find, or reads that are correlated, bias the estimate downward (the renamed case). The standard remedies are more reads with heterogeneity-robust estimators (Chao's) and a second, independent method (the agent).

**Decisive test before committing.** About $1–2 and about 1 hour of SubQ:
- 8 cached Savant reads per record, original and renamed.
- Estimators: Chao1 and Chao-Mth against the 24-group truth; dual-system with Codex.
- **Pass if:**
  - the 95% interval covers the truth on both records;
  - the point estimate is within ±20%;
  - the stopping rule never certifies "complete" while 25% or more of the items are still missing.

### Other directions considered

- **Correction integrity** (audit whether official corrections reached every restatement). There is one real instance: CMS's IPPS notice missed p. 50393.
  - A deterministic sweep of 2026 Federal Register correction notices found no further confirmed misses: 13 of 81 notices could be parsed, and both hits were parser false positives.
  - Savant's part beyond the deterministic sweep is unproven.
  - **Not ready.**
- **Division-of-labour release integrity:** an agent discovers, Savant re-verifies the full inventory cheaply, Snap routes. It is supported by B1, B2 and C, where Savant matched frontier agents at about 1–2% of the cost, but its value is mainly economic.
- **Generic evaluation or qualification harnesses.** Adjacent to Raven-1, subq-bench and subq-savant-check. Rejected as unoriginal.
- **More memory or orchestration.** Crowded (section 1).
