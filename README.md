<div align="center">

<img src="docs/images/logo.svg" width="72" height="72" alt="Surety logo" />

# Surety

**Find what doesn't agree across millions of tokens. Know when to keep looking.**

SubQ Savant reads a whole document collection in one request. Surety turns its readings into an accountable investigation:<br>
every quote check, estimate and decision to stop or refuse is deterministic, signed, and re-derivable offline with no model.

[Demo video](https://youtu.be/3aaYwFuV_V8) · [Live app](https://surety-seven.vercel.app) · [Two-minute live sample](https://surety-seven.vercel.app/new/?sample=1) · [A 2.89M-token investigation](https://surety-seven.vercel.app/investigations/nightshift-eu/) · [Verify a receipt](https://surety-seven.vercel.app/verify/) · [Docs](https://surety-seven.vercel.app/docs/) · [API reference](https://surety-seven.vercel.app/docs/api/)

[![CI](https://github.com/Femtech-web/surety/actions/workflows/ci.yml/badge.svg)](https://github.com/Femtech-web/surety/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-3d5ccc)](LICENSE)
[![SubQ Savant](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fsurety-api.fly.dev%2Fapi%2Fhealth&query=%24.model&label=SubQ%20Savant&color=3d5ccc)](https://surety-api.fly.dev/api/health)
![Context](https://img.shields.io/badge/context-2.89M%20tokens%20per%20request-141517)
[![Receipts](https://img.shields.io/badge/receipts-re--derived%20in%20CI-18865a)](scripts/verify_recordings.py)
[![Signing key](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fsurety-api.fly.dev%2Fapi%2Fhealth&query=%24.signing_key_id&label=receipts%20signed%20by&color=18865a)](docs/release/receipt-signing-key.json)
[![Live API build](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fsurety-api.fly.dev%2Fapi%2Fhealth&query=%24.build&label=live%20API%20build&color=4a4e55)](docs/release/checklist.md)

<a href="https://youtu.be/3aaYwFuV_V8"><img src="docs/images/demo-thumbnail.png" width="760" alt="Every conflict Savant found across 2.89M tokens of EU law, at its real position. Watch the demo video." /></a>

<sub>▶ Watch the demo (2 min): a walkthrough of the live product.</sub>

</div>

Surety is investigation assurance for large document collections. It finds statements that conflict across documents, or every place a change affects, and checks every finding against the source. Then it answers what a list of findings cannot: is there enough evidence to stop?

Savant makes a new method practical. It reads millions of tokens in one request, and its prompt cache makes each further full reading cost cents. Surety therefore reads the same record several times and treats the readings as samples. Capture–recapture estimation turns their overlap into an estimate of what may still be missing, and fixed rules turn that estimate into a decision to stop, keep looking or refuse. A stop is a reasoned decision, never a claim of completeness.

## The problem

Contracts, regulations, rulebooks and case files run to millions of tokens. The costly errors hide in relationships between distant passages: a regulation that contradicts its own Act 2 million tokens later, or a correction that silently changes figures on 30 other pages.

An AI that reads such a collection returns a different subset of findings each time. A single read cannot tell you what it missed. A list of findings, however well quoted, does not tell you whether to keep looking.

## What Surety does

1. **Reads everything at once.** Savant reads the whole collection in one request, so passages that disagree from opposite ends of it are in view together.
2. **Checks every finding.**
   - Code confirms each quote is exactly where it is cited.
   - Savant judges whether the passages establish the claim.
   - You accept or reject each finding in the workspace.
3. **Reads again, differently.** Repeated and differently focused readings show what one pass missed. Statistical estimates say what may still be missing, with their assumptions stated.
4. **Decides whether to keep looking.** Fixed rules decide whether to continue, change method, stop or refuse, and every decision says why.
5. **Leaves a receipt.** Every step goes into a hash-chained journal, signed by the deployment, that anyone can re-check offline without a model.

![How Surety works](docs/images/how-it-works.png)

## What Surety demonstrates

![Savant reads and judges. Everything else can be re-derived.](docs/images/trust-boundary.png)

Surety splits an investigation along one line. **Savant does what needs a model**: reading millions of tokens at once, proposing findings with quoted passages, and judging whether the passages establish them. **Everything else is deterministic**: quote checks, merging, estimates, decisions and the signed receipt. All of it is recomputed from the receipt by anyone, offline, without a model. Three things follow from that split.

1. **Distant relations become visible.** A conflict is a relation between two places. Savant holds both in one request when they are millions of tokens apart, which windows and retrieval cannot (below).
2. **Repeated readings become a measure of what may be missing.**
   - Surety treats each cheap repeat reading as a sample and applies capture–recapture estimation, as ecologists use to count unseen species, to estimate what no reading has found.
   - It states the assumptions, and reports when they fail. In the final Nightshift run, all four readings missed the same item.
3. **Model output becomes an auditable decision.**
   - Code checks every quote word for word, and fixed rules decide whether to keep looking.
   - Every step is hash-chained and signed.
   - The [Verify page](https://surety-seven.vercel.app/verify/) lets anyone tamper with a real receipt and watch which checks catch it. It also shows the one thing no check can catch: whether a claim was true.

The reasoning behind each design choice, its evidence and its limits: [design decisions](https://surety-seven.vercel.app/docs/design/).

## How Surety uses Savant

Savant does the long-context work, and code does everything that can be checked exactly.

| Savant | Deterministic code |
|---|---|
| Reads the whole record (up to about 3.5M tokens) in one request, repeatedly. Its prompt cache makes each repeat cost about a tenth of the first. | Checks every quote against the cited lines, exactly. |
| Reads it again with different focus: unexplored areas, either half, exhaustive coverage, follow-ups from what is known. | Merges findings into items and estimates what remains (Chao2, jackknife, Chapman). |
| Sweeps it section by section, for questions that can be answered locally. | Applies the stopping policy, a pure function anyone can recompute. |
| Judges, with the whole record in view, whether each finding's passages establish it. | Writes the hash-chained receipt and its Ed25519 signature. |

**What whole-record reading adds.** On a benchmark of 30 contradictions planted across 2.89M tokens of EU law:
- one whole-record read found 21–29;
- the same model over 128K-token windows found 2;
- retrieval found 0.

The two halves of each pair are too far apart for any window or retrieved excerpt to hold both. In the published replay, 19 of the supported pairs lie farther apart than a 128K window, and the farthest is 2.57M tokens. A search agent with tools is not bound by a window: each pair names the same subject in both halves, and search finds it (comparison below).

**Snap** was measured twice, as a page screener and as a support judge. It showed no useful signal (AUC 0.37 as a judge), so it is not used.

## What the evidence shows

Every figure comes from receipts and scorers in this repository. Full results, including failures: [evaluation](https://surety-seven.vercel.app/docs/evaluation/), [`docs/evaluation.md`](docs/evaluation.md).

- **Whole-record reading finds distant conflicts that windows and retrieval cannot**: the 21–29 versus 2 versus 0 above.
- **Checked evidence, honest stopping.** The final Nightshift investigation (policy v2.2) found 29 of 30, none wrong, for $0.48.
  - Its four readings agreed, so every estimate said nothing remained, yet P29 was missed by all of them. An earlier investigation had found P29.
  - Surety reports this rather than claiming completeness: a stop is never a guarantee.
- **Precision and stopping, not more recall.** Merging repeated reads at the same cost found 30 of 30, but 16 of its 145 reports cited the wrong lines (a blinded reviewer checked all 16), which Surety's quote check rejects.
  - Merging with a "stop when nothing is new" rule stopped early in 61% (Nightshift) and 87% (Medicare) of orderings.
- **It is not always the right tool.** Tracing a real Medicare correction through an 884-page rule, a search agent found 19 of 21 consequences, and whole-record reading found 4–13.
  - Surety reads that kind of record in sections too, and says when the evidence is not enough. The final Medicare investigation found 19 of the 33 pages CMS corrected, then refused to sign off: its estimates said up to 83 more findings might remain.
- **A better judge did not materialise.** A structured adversarial judge (six separate checks and a sceptical second reading) was measured no better than the default, at 5–8 times the cost, so the default stays. See [`docs/research/judges.md`](docs/research/judges.md).

### Surety beside a strong search agent

[Experiment F](docs/research/RESULTS-F.md) ran an isolated Codex search agent (`gpt-6.1-sol`, no network, no access to the answer key, outputs frozen before scoring) on the same Nightshift record.

| Nightshift: 30 contradictions planted in 2.89M tokens | Surety v2.2 | Codex search agent, 2 runs | Could a search agent add it? |
|---|---|---|---|
| Contradictions found | 29 | 29 and 23 | It did |
| Findings outside the answer key | 0 | 0, every quote exact | It did |
| Estimate of what may remain | Chao2, jackknife and Chapman, with 95% intervals and stated assumptions | None; possible gaps described in prose | In principle, by repeating its whole search |
| Decision to stop | Fixed, published rules that can also refuse | When its searches stopped finding candidates | In principle, with rules written for it |
| Re-checkable offline, without a model | Every quote check, estimate and decision | Its quotes | Partly: its reasoning is a transcript, not recomputable state |
| Signed receipt | Hash-chained journal with an Ed25519 signature | None | If built |
| Cost | $0.48, as billed | 4.8M and 7.1M input tokens (90–93% cached), 24K and 30K output; roughly $1.6–3.1 and $2.0–3.8 at API list prices | — |
| Duration | 24 min | About 31 and 34 min, excluding time the host slept | — |

Codex ran `gpt-6.1-sol` at reasoning effort `xhigh` on a ChatGPT subscription, so its dollar figures are estimates.
- **Method:** its reported tokens are priced at that model's API list rates.
- **The range:** the low end assumes every request stayed under 272K input tokens; above that, OpenAI bills the whole request at higher rates.

Full method: [Experiment F](docs/research/RESULTS-F.md#cost-estimate).

**What the comparison establishes**
- **Surety matched the strongest search-agent result.** Both found 29 of 30 with nothing outside the answer key.
- **It adds what discovery alone does not provide:** a statistical estimate of what may remain, a deterministic stopping policy, and a signed receipt anyone can re-derive offline. The tested agent had none of these. An agent could be built to add them, as the last column notes.
- **Savant's repeated whole-record reasoning is what makes this affordable.** The estimate comes from how several full readings overlap. Savant makes each reading of 2.89M tokens after the first about $0.04, so four readings and two support judgements cost $0.48. For the agent tested here, an extra pass was a new run of about half an hour and roughly $1.60–$3.80 at API list prices; other agents and configurations will differ.
- **The approaches are complementary.** Surety's run did not find P29, and neither agent run found P18; together they found all 30. The agent's first run also set aside 7 pairs it read as compatible limits: acknowledging an alert within 4 hours also meets a 72-hour limit. An independent search agent is a natural second method for Surety's estimates.
- **Scope.** One benchmark, two agent runs and one agent configuration, and a stop remains a reasoned decision rather than a guarantee (above). The method, isolation audit and deviations are in [Experiment F](docs/research/RESULTS-F.md).

## Architecture

![System design](docs/images/system-design.png)

- **Engine** (`surety/`, Python 3.12):
  - an event-sourced investigation whose state is a fold over its journal;
  - the policy (`assurance/policy.py`, v2.2) and verifier are pure functions;
  - receipts from v2.1 still re-derive exactly.
- **API** (`surety/api`): FastAPI with Server-Sent Events, on Fly.io with a persistent volume.
- **Web** (`web/`): Next.js static export on Vercel. Replays and live runs share one workspace (Overview, Findings, Evidence map, Activity, Report).
- **Evaluation** (`eval/`): answer keys, scorers and experiments. Never imported by the engine.

Details: [architecture and policy](https://surety-seven.vercel.app/docs/architecture/), [`docs/architecture.md`](docs/architecture.md).

## Quickstart

```bash
# Live, against the hosted API (about two minutes, under a cent of the shared budget)
curl -s -X POST https://surety-api.fly.dev/api/investigations -H 'Content-Type: application/json' \
  -d '{"corpus": "sample-port-rules", "task": "contradictions", "budget_usd": 0.05}'
# then stream /api/investigations/<id>/events and read /api/investigations/<id>; full script: docs/examples/quickstart.sh

# Locally, on your own key
make setup && make test
export SUBQ_API_KEY=...
uv run surety investigate corpora/sample-port-rules --task contradictions --budget 0.1
```

Complete, tested examples in shell and Python are in [`docs/examples/`](docs/examples). The API reference is checked against the implemented routes in CI (`tests/integration/test_api_docs.py`).

## Verify anything

```bash
make corpora    # rebuild the Nightshift record from its pinned public source
make verify     # re-derive every kept receipt with no model, and check the replays' signatures
uv run surety verify web/public/recordings/nightshift-eu/events.jsonl corpora/nightshift-eu/corpus \
  --signature web/public/recordings/nightshift-eu/signature.json
uv run python scripts/build_results.py                   # regenerate every published figure
uv run python scripts/acceptance.py https://surety-api.fly.dev https://surety-seven.vercel.app out.json

# without cloning: fetch a published replay and its record, then check it offline against the published key
R=https://surety-seven.vercel.app/recordings/nightshift-eu
curl -sO $R/events.jsonl -sO $R/signature.json
uvx --from git+https://github.com/Femtech-web/surety surety download nightshift-eu        # the record's 77 documents, checked against their fingerprint
uvx --from git+https://github.com/Femtech-web/surety surety verify events.jsonl nightshift-eu --signature signature.json
```

**Integrity and authenticity are separate.**
- **Integrity:** the hash chain shows the journal was not edited.
- **Authenticity:** the signature (key `006fcc587e362b59`, [`docs/release/receipt-signing-key.json`](docs/release/receipt-signing-key.json)) shows this deployment produced it.

Neither proves the model's outputs were genuine.

## Security and limitations

[`SECURITY.md`](SECURITY.md) is an **internal** review in three rounds, not an external audit. The main limits:

- **Not a coverage guarantee.** Readings by one model can share a blind spot that no estimate sees.
- **Semantic support is judged by a model,** and the judge does not separate change-impact findings well.
- **Links are capabilities.** Anyone with an investigation id can read it until it expires (7 days).
- **The hosted service is a demonstration.** It is not for confidential documents.
- **Benchmark limits.** Nightshift's contradictions are planted, and the sample record was written for Surety.

## Research record

[`docs/research/`](docs/research) keeps every experiment, including failed ones:
- the pre-registrations;
- Experiments B to E;
- the failed open-ended discovery test;
- the policy flaws found in live runs and their fixes;
- the support-judge studies.

[`docs/evaluation.md`](docs/evaluation.md) lists every live investigation, including the discarded one.

## Credits and licences

Surety is MIT-licensed ([`LICENSE`](LICENSE)). Third-party material is listed in [`THIRD_PARTY.md`](THIRD_PARTY.md):
- the Nightshift benchmark (MIT, © 2026 Atropos), with EU legal texts reused under Commission Decision 2011/833/EU;
- the Federal Register's FY 2027 IPPS rule and correction (US government works);
- the Geist fonts (SIL Open Font License).
