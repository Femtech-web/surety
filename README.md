# Surety

**Know when an AI investigation is finished.**

Surety reads a whole record with SubQ Savant. It verifies every finding against the source, estimates what the investigation may have missed, and then decides, by named rules, whether to continue with a different method, escalate, refuse, or certify. Every step goes into a hash-chained receipt that anyone can re-check without a model or an API key.

`#BuiltWithSavant` · built for the Subquadratic Contextmaxxing Competition

<!-- RESULTS:START -->
<!-- RESULTS:END -->

## The problem

Many projects show what a long-context model can find in a huge record. Before acting on a long investigation, an organisation needs to know something else: whether it was thorough enough to support the decision.

A single whole-record read silently returns a different subset each time. In our runs, two reads of the same 1.55M-token rule overlapped by only about 20%. Checking that quotes exist proves the findings are real. It says nothing about what was missed.

Surety answers four questions for every investigation:
1. **What did it discover?**
2. **What evidence supports each finding?** Every quote is checked against the source, and whether the quotes establish the claim is judged separately.
3. **What might it have missed?** Estimates come from at least two independent methods, with their assumptions stated.
4. **Is there enough to stop?** If not, Surety continues with a method that differs from what it has tried, escalates, or refuses with reasons.

![How Surety works](docs/images/how-it-works.png)

## Where Savant makes this possible

Surety's claims come from blinded, pre-registered experiments, including the ones that failed (see `docs/research/`).

- **Distant evidence.** When a finding needs two passages that are millions of tokens apart, only a whole-record read can hold both. On the independently authored Nightshift benchmark (30 contradictions planted in 2.89M tokens of EU law):
  - one Savant whole-record read found 21–29 of 30;
  - the same model over 128K windows found 2;
  - retrieval found 0.
  - Windows and retrieval are capped by construction: the two halves never share a context.
- **Affordable repetition.** Assurance needs several independent investigations. A cached whole-record read of 2.89M tokens costs about $0.04, which makes repeated and complementary reads economically practical.
- **Inventory checking.** Ruling on many candidate findings against the full record in one call is where Savant matched frontier search agents in our experiments (B1, B2, C). Surety uses it to judge whether evidence supports each claim.

![Why distant evidence needs the whole record](docs/images/distant-evidence.png)

**What Savant does not do, and what Surety does instead.**
- On tasks that break down into local checks, a strong search agent beat Savant whole-record reading clearly: in Experiment D, Codex found 19 of 21 hidden consequences of a real Medicare correction, against Savant's 4–13. Savant over bounded windows also did better than over the whole record.
- So for local tasks Surety's policy prefers a window sweep as the complementary method, and escalates to a search agent rather than pretending.
- When repeated reads share a blind spot, Surety refuses to certify.

## How it decides

The assurance policy is a pure function of the recorded evidence (`surety/assurance/policy.py`, version 2):

| Rule | What it does |
|---|---|
| `P1-certify` | Only when **every** condition holds: at least two methods contributed supported findings; every estimator's upper bound on unfound items is within 10%; at least 90% of quotes exist; at least 60% of findings are semantically supported; few remain unresolved |
| `P2-replicate` | Two independent whole-record investigations before anything is estimated |
| `P3-complement` | Next, a method that differs from everything tried (lenses, expansion, or a window sweep for local tasks) |
| `P4-resample` | Another whole-record read, only while that method keeps adding supported findings |
| `P5-escalate` / `P6-refuse` | When nothing affordable can close the gap, every unmet condition is listed |

**Retirement.** A method is retired when any of these holds:
- it shows diminishing returns;
- its repeated runs disagree while the estimate keeps rising;
- its findings are mostly unsupported;
- it reaches its cap.

This fixes a flaw we recorded in our own first policy, which repeated whole-record reads indefinitely on a Medicare rule (`tests/regression/test_ipps_policy_failure.py`).

**Only supported findings count towards coverage.** A quote that exists but does not establish the claim is reported as unsupported and never inflates an estimate.

## Architecture

![System design](docs/images/system-design.png)

- **Engine:** `surety/`, typed, layered, and tested with scripted models. Details are in `docs/architecture.md`.
- **Interfaces:** a CLI, a Python API, and an HTTP API with Server-Sent Events.
- **Web workspace:** `web/`, which shows replays of recorded investigations and runs live ones.

| Operation | Done by |
|---|---|
| Hashing, quote existence, deduplication, estimators, policy | Deterministic code |
| Discovering relationships across the record; judging support | Savant |
| Exhaustive local search | An external search agent, on escalation |
| Snap | Evaluated for bounded support decisions and used only where measurement supports it (`docs/research/scores/`) |

## Run it

```bash
make setup && make test                 # engine tests: unit, integration, regression, end to end (no API key)
make corpora                            # rebuild the Nightshift holdout from its pinned public source
make verify                             # re-derive every recorded investigation from its receipt (no model)

export SUBQ_API_KEY=...                 # live investigations
uv run surety investigate corpora/nightshift-eu/corpus --task contradictions --budget 1.0
uv run surety investigate corpora/ipps-fy2027/record --task change_impact --change-file corpora/ipps-fy2027/change.md
uv run surety verify var/investigations/<id>/events.jsonl corpora/nightshift-eu/corpus
```

## Honest limits

- **Not a guarantee.** Estimates cover what the methods used can detect. A repeated failure to find something does not prove it is absent. Every estimate is shown with its assumptions.
- **Benchmark provenance.** The Nightshift benchmark's contradictions are planted by its authors. The Medicare case uses a real rule and CMS's real correction notice.
- **Independent judging.** Semantic support is judged by a model. Its agreement with ground truth is measured and published, not assumed.
- **Speed.** Long-context calls take minutes. Investigations run in the background, stream progress, and resume after interruption.
