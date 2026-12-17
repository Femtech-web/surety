# Recoverable intelligence: prior art, the open gap, and fit with Subquadratic

Date: 2026-12-16. Sources were read today unless marked otherwise.

## What Subquadratic says it is solving

These are primary sources. The report in point 2 is co-authored by two of the judges.

1. **Savant launch post.**
   - Training uses "graph-based synthetic data generators that produce long documents with programmatically verifiable answers", where tasks "require the model to combine evidence spread across the whole context".
   - Coding RL "trace[s] dependencies… between implementations, tests, and configuration" with rewards "determined by executing and evaluating the resulting changes".
   - Roadmap:
     - long-horizon planning, "connecting information, decisions, and dependencies across thousands of steps";
     - agentic workflows with "tighter integration between Savant and SubQ Snap";
     - context management and model orchestration, where "Savant can manage long-term context… allowing other models to focus on specialized reasoning and execution";
     - domain-specific versions for finance, technology, legal and healthcare.
2. **SubQ-1.1-Small technical report** (Saul Ramirez, Alex Whedon, Ashmal Vayani, Phong Vo).
   - "A legal agreement may define a term on page 2, qualify it on page 12, carve out an exception on page 46, and amend it again in a schedule."
   - On AutomationBench: "Errors compound across steps, and the agent must maintain coherent state throughout… Grading is binary end-state correctness."
   - Scores: SubQ-1.1-Small 13%, Opus 4.8 16%, GPT-5.5 18%, Sonnet 4.6 8%.
   - It calls Recursive Language Models "one of the most capable forms of long-context scaffolding".
3. **Snap.** A decision model with four roles: Routing, Tool Picking, **Checking** ("is it supported by its evidence, did the tests pass?") and Stopping. It returns probabilities over a fixed answer set and runs in under a second for 100K tokens.
4. **Richard Rabbat (CPO).** Leads product, "starting with SubQ Snap… and SubQ Savant". Priority: cost and efficiency ("forced to choose between intelligence and costs").
5. **LayerLens.** A model-level long-context evaluation partnership. It does not cover agent trajectories.

**Reading [judgment].** Subquadratic wants Savant to be the component that holds the complete state of a long-horizon process: its records, decisions and dependencies. Smaller or faster models (Snap) make bounded decisions and do the execution. Their own evidence of long-horizon end-state correctness is weak: 13%, and not ahead of frontier models.

## Prior art for "recover from a changed assumption"

| Line of work | Mechanism | Where the dependencies come from |
|---|---|---|
| Truth maintenance (Doyle 1979; de Kleer's ATMS 1986) | Justifications; retract beliefs when their support goes; dependency-directed backtracking | Declared by the reasoner |
| Build systems, incremental computation (Make, Bazel, Salsa, Adapton; Build Systems à la Carte) | Rebuild only what a changed input reaches | Declared or traced at run time |
| Data provenance and lineage (why- and how-provenance, provenance semirings, OpenLineage) | Trace outputs back to inputs | Captured by the system |
| Database recovery and sagas (ARIES; Garcia-Molina & Salem 1987) | Replay, undo, compensating transactions | Logged operations |
| **Dependency-guided rollback repair** (arXiv 2608.10502, 2026) | Typed memory-to-action graph; trace downstream of a diagnosed fault; keep items with independent support; replay only affected steps. Results: 85.3% recovery against 77.3% for an LLM judge, with benign memories kept | **Instrumented runtime provenance.** Quote: *"Inferring missing support or lifecycle edges from raw natural-language logs is outside the scope of this work."* It "presupposes an instrumented agent". It cannot undo external side effects. |
| **Rollback-induced reflection** (arXiv 2609.18304, 2026) | When, where and what to keep on rollback. ALFWorld, ScienceWorld and GAIA gains over Reflexion and LATS | No dependency graph; invalidation is LLM-judged; environment checkpoints |
| EditPropBench (2605.02083) | Whether edits propagate to dependent sentences | LLM editors fail on implicit dependencies |
| Requirements change-impact analysis (ProReFiCIA, DRILS, TraceLLM) | LLM-assisted impact sets | Requirement lists, pairwise prompts |
| Contest: Brian Seong, opencode-savant-memory | A shared append-only log for an agent team; Savant recall over the full log; hand-overs from full history; a write guard against stale overwrites. Reports the same score in 38% fewer steps on a seven-agent task | No dependency or invalidation model; a stale write is blocked by file timestamps, not meaning |

**Conclusion.**
- Invalidation, selective replay, compensation and provenance are not new.
- **The stated open gap is the input:** getting the dependency edges when nobody instrumented them, from complete natural-language records (rules, policies, logs, correspondence, tables), including what does not depend on the change.
- That is exactly what B1 and B2 measure, against a real authority's published consequences.

## Where this could go [judgment, conditional on the experiment]

If Savant's whole-record reading is more precise than a frontier search agent and a no-documents model at finding what a change does and does not affect, the product is not "Medicare intelligence". It is:

1. **Discover.** Read the complete record: documents, prior decisions, calculations, agent logs. Emit the dependency set of a proposed change, with evidence quotes, including explicit "unaffected because…" verdicts.
2. **Verify.** Deterministic checks: quotes exist, and formulas recompute (as with Table 1A and the IPF rates). Snap judges each local claim ("does this quote support this edge?").
3. **Repair.** Re-run only the affected calculations or steps. Keep unaffected work. Name what cannot be resolved without data.
4. **Plan.** Produce a reviewable change plan: for CMS, draft correction notices per affected rule; for agents, a selective replay plan.

**Proof.** Replay real changes whose consequences an independent authority published later. The CMS cascade (five rules, one data error) is the first such case.

**Use beyond the contest.**
- Teams maintaining interconnected rulebooks, policy sets and calculation packs.
- Long-running agent teams that need to recover from a wrong early assumption without starting over. The second is the Subquadratic roadmap item.

**Risks.**
- If the no-documents control or the search agent matches Savant, there is no long-context contribution.
- One real cascade is n = 1 root change (plus B1). It needs more independent cases.
- Agent-side recovery needs a real benchmark with independent ground truth, which the papers above lack (2608's affected-state labels may not be independent of its graph).
