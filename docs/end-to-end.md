# End-to-end guide

This guide follows one investigation from the record to the receipt, then walks through every part of the workspace. It covers both demonstration scenarios, live investigations, bringing your own record, verifying a receipt, and deployment.

## 1. The flow at a glance

```
 record (folder of .txt/.md)                      web workspace  ◄── Server-Sent Events ──┐
        │                                                │                                 │
        ▼                                                ▼                                 │
 corpus manifest (SHA-256 per file + root)        POST /api/investigations ──► engine thread
        │                                                                                   │
        ▼                                                                                   │
 created ─► assessed ─► decided ─► run_started ─► run_progress ─► run_completed ─► evidence_checked
                 ▲                                                                       │
                 │                                                                       ▼
                 └──────────────── assessed ◄── support_judged ◄────────────────────────┘
                                       │
                                       ▼
                              concluded: certified | refused | escalated
                                       │
                                       ▼
                     receipt = events.jsonl  ──►  `surety verify` (no model)
```

## 2. Step by step

| Step | What happens | Where | Who does it |
|---|---|---|---|
| Ingest | Every `.txt` and `.md` file under the folder is loaded as lines; `[[Page N]]` markers give page numbers | `corpus/corpus.py` | Code |
| Manifest | SHA-256 for each file and for the whole corpus. A changed corpus is rejected later as stale | `Corpus.manifest()` | Code |
| Assess | Count supported items, run the estimators, list every unmet assurance condition | `assurance/policy.py: assess` | Code |
| Decide | Choose the next step by a named rule (P1–P6), recording the cost projections used | `assurance/policy.py: decide` | Code |
| Run | Execute one strategy: whole record, a lens, expansion, or a window sweep | `strategy/executors.py` | **Savant** |
| Progress | When the model has processed its whole input and begins writing, a `run_progress` event is journalled | `engine/investigation.py` | Code |
| Parse | The answer is validated against a strict schema; malformed findings are rejected and listed | `tasks/tasks.py` | Code |
| Verify quotes | Does each quote exist where it is cited (exact, normalised, elsewhere, missing)? | `verify/quotes.py` | Code |
| Deduplicate | Findings with matching anchors (the same page, or within a few lines) become one item | `findings/items.py` | Code |
| Judge support | Do the quotes establish the claim? Supported, unsupported or uncertain | `verify/support.py` | **Savant** (whole-record adjudication) |
| Conclude | Certify, refuse or escalate, with the deciding rule and every reason | `engine/investigation.py` | Code |
| Receipt | The hash-chained journal. Every event links to the previous event's hash | `engine/journal.py` | Code |
| Verify receipt | Re-derive quotes, items, assessments and decisions from the journal and the corpus | `engine/verify.py` | Code |

## 3. Statuses a finding can have

| Status | Meaning | Counts towards coverage? |
|---|---|---|
| `proposed` | Reported by a model, not yet checked | No |
| `evidence_failed` | A cited quote does not exist where cited | No |
| `evidence_verified` | The quotes exist; support not yet judged | No |
| `supported` | The quotes exist **and** establish the claim | **Yes** |
| `unsupported` | The quotes exist but do not establish the claim | No, and they lower the support rate |
| `unresolved` | Neither established nor refuted | No; too many block certification |

## 4. The decision rules

| Rule | When | Effect |
|---|---|---|
| `P1-certify` | Every condition holds (see the README) | Certified |
| `P2-replicate` | Fewer than two whole-record investigations | Another whole-record read |
| `P3-complement` | A method differing from everything tried is available and affordable | That method |
| `P4-resample` | Whole-record reads still add supported items and are under their cap | Another whole-record read |
| `P5-escalate` | Nothing affordable can close the gap, and escalation is enabled | Escalated, with the gap described |
| `P6-refuse` | Nothing affordable can close the gap | Refused, with every unmet condition listed |

A method is retired when it shows diminishing returns, when its repeated runs disagree while the estimate keeps rising, when its findings are mostly unsupported, when its quotes mostly fail, or when it reaches its cap.

## 5. The two demonstration scenarios

- **Certified (or honestly refused): distant evidence.** `nightshift-eu`
  - **Corpus:** 77 EU acts, 2.89M tokens, with 30 contradictions planted by the Nightshift benchmark's authors.
  - **What it shows:** whole-record reads connect passages millions of tokens apart, and complementary lenses target what repeated reads miss. The run concludes only when two methods agree.
- **Refused or escalated: the honest limitation.** `ipps-fy2027`
  - **Corpus:** a real 1.55M-token Medicare rule and CMS's real data correction.
  - **What it shows:** whole-record reads are unstable on this locally decomposable task. The policy leaves them after two reads for a window sweep, and if coverage still cannot be shown it refuses or escalates, listing exactly why.

## 6. Live investigations

```bash
export SUBQ_API_KEY=...
uv run uvicorn surety.api.server:app --port 8080          # API
cd web && NEXT_PUBLIC_SURETY_API=http://localhost:8080 pnpm dev
```

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Status, model id, build fingerprint (a hash of the engine source), per-run budget cap, remaining shared budget |
| `GET /api/corpora` | Registered corpora. Uploads are never listed |
| `POST /api/corpora` | Upload a record: `{name, files: [{path, text}]}`, text files only, up to ~3.5M tokens. Returns its key, which only the uploader receives |
| `POST /api/investigations` | Start: `{corpus, task, question?, change?, budget_usd}`, with an optional `X-SubQ-Key` header. Returns `{id, control_token}` |
| `GET /api/investigations/{id}/events?after=N` | Server-Sent Events. Resumes from any sequence number; a stream closes after 10 minutes and the client reconnects from its cursor |
| `GET /api/investigations/{id}` | The report |
| `POST /api/investigations/{id}/cancel` | Cancel, with header `X-Control-Token`. Takes effect between steps |
| `GET /api/investigations/{id}/receipt` | Download the journal |
| `POST /api/verify?corpus=NAME` | Verify an uploaded receipt against a corpus |

The id is a read capability (128 random bits); the control token is the only way to cancel.

**Guardrails** (details and the internal security review: `SECURITY.md`):
- a per-run budget cap (`SURETY_MAX_BUDGET_USD`);
- a shared daily budget (`SURETY_DAILY_BUDGET_USD`), bypassed by sending your own key, and recomputed from the journals so a restart does not reset it;
- a concurrency cap (`SURETY_MAX_LIVE`);
- per-client rate limits: 6 starts, 20 uploads and 60 verifications per hour;
- a 40 MB request limit and an upload storage cap;
- after a restart, interrupted shared-budget runs resume from their journals without paying twice.

## 7. Verifying a receipt

```bash
uv run surety verify path/to/events.jsonl path/to/corpus
```

The check re-derives everything below, using no model and no key:
- the hash chain;
- the corpus fingerprint;
- every quote check;
- every deduplication;
- every assessment;
- every decision.

## 8. The workspace

The web workspace (`web/`, Next.js) renders recorded investigations and live ones with the same components. One reducer (`web/src/lib/investigation.ts`) rebuilds state from journal events, mirroring the engine's `Investigation.fold`, so a replay and a live run cannot disagree about what happened.

### 8.1 Landing page (`/`)

| Region | What it shows | Where the data comes from |
|---|---|---|
| Hero | The promise in two lines, and what Surety does | Static copy |
| Latest verdict | The first published case: outcome and deciding rule, supported findings, how many may remain unfound (95% interval and estimator), cost, time to decision, a miniature evidence map, and the assumptions next to the estimate | `recordings/<case>/report.json` |
| Four questions | Each question, linked to the workspace region that answers it | Static |
| How an investigation works | The loop, and who does each step (Savant, deterministic code, statistics, policy) | Static |
| Two outcomes | Certified and refused side by side, each linked to its replay | `recordings/index.json` |
| What we learned | Six honest findings from the experiments | Static, sourced from `docs/research/` |

### 8.2 Investigation workspace (`/investigations/<case>/`)

**Header.** Labelled **"Replay of a recorded investigation"** with the recording time (the first journal event). It shows the task, the record (documents and tokens), the budget and the investigation id.

**Playback bar.** It stays visible while scrolling and announces each decision to screen readers.

| Control | Effect |
|---|---|
| Replay / Pause | Steps through the recorded events in compressed time |
| Jump to end | Shows the final state |
| 1×, 2×, 4×, 8× | Playback speed |
| Scrubber | Moves to any event; ticks mark decisions |
| Position text | Event *n* of *N*, the recorded time since the start, and what the event was |

**Verdict: "Is there enough evidence to stop?"**
- The outcome (certified, refused or escalated) with its rule and explanation, and the event at which it was decided.
- Four figures: supported findings, may remain unfound (95% upper bound), cost, time to decision.
- **Conditions for certification**, each shown as met or unmet with its numbers. On a refusal, the unmet conditions come first. The conditions are:
  - supported findings exist;
  - independent methods agree;
  - enough investigations to estimate;
  - few items likely remain;
  - quoted passages exist;
  - evidence establishes the claims;
  - little left unresolved.

**Evidence map: "What did the investigation discover?"**
- The whole record is drawn to scale: documents as segments, width proportional to measured tokens.
- Contradictions appear as arcs between their two passages. The farther apart the passages, the higher the arc.
- Dashed lines every 128K tokens, with a bracket labelled "one 128K-token context window", show which findings no bounded window could hold.
- Status is shown by colour **and** line style:

  | Status | Line |
  |---|---|
  | Supported | Solid |
  | Unsupported | Dashed |
  | Unresolved | Dotted |
  | Evidence failed | Faint |

- Change-impact findings appear as marks.
- Hover or keyboard focus highlights a finding; selecting it opens the evidence drawer.
- During a replay, arcs rise into place as they are discovered.

**Decision trail: "Why it continued, changed method, and stopped".** Every decision in order, showing:
- the rule (for example `P2-replicate`, `P3-complement`, `P1-certify`, `P6-refuse`);
- the reason recorded in the receipt;
- the conditions still open at that moment;
- which methods were retired and why;
- each run's cost, time, number of findings and new supported items.

While a run is in progress, it says whether the model is still reading its input or has read it (the recorded `run_progress` event) and is now writing.

**Coverage: "What might it have missed?"**
- Supported items as a solid bar.
- Each estimator's 95% interval as a hatched band, with the policy's limit marked, and unresolved items dotted.
- The assumptions behind every estimate sit in a disclosure next to the numbers.
- A coverage note says how many documents hold a supported finding and how many were never cited.

**Findings list.**
- Filter by status: supported, unsupported, unresolved, evidence failed.
- Each row opens the **evidence drawer**, which shows:
  - the claim;
  - each quoted passage in its source lines, with the cited lines highlighted, plus document, line and page;
  - the quote check (exact, normalised, elsewhere, missing);
  - the support verdict and its reason, judged as a separate question;
  - which methods found it.

**Cost and timing.** Total cost and tokens (input, cached, output), with time to first progress, first information, first supported finding and decision, exactly as recorded.

**Receipt.**
- The event count, head hash and policy version.
- A download link for `events.jsonl`.
- The verification command, with a copy button.

### 8.3 Live (`/live/`)

**Connecting.**
- Requires `NEXT_PUBLIC_SURETY_API` at build time.
- Without it, the page explains that no API is connected and links to the replays.

**Starting an investigation.**
- **What to investigate:** a registered record, or **your own record**. For your own record, choose `.txt`/`.md` files or a folder; they are read in the browser and uploaded with `POST /api/corpora`.
- **Task:** contradictions or change impact (change impact needs a change description).
- **Optional question:** for contradictions.
- **Budget:** the page shows the per-run cap, the shared budget left today, the model id and the API build fingerprint. The budget field never defaults above the cap.
- **Optional SubQ key:** sent once as `X-SubQ-Key` and never stored.

**While it runs.**
- The same workspace fills in as events arrive. The status line shows the stream state, the event count and the phase.
- **Cancel investigation** stops it between steps. It appears only in the browser tab that started the run, which holds the control token.
- Each run in the decision trail shows what the API reported for its model calls: model id, context size in tokens, how much came from SubQ's prompt cache, output tokens, time to first token, and any response replayed from Surety's own cache after a resume.
- If the connection drops, the page reconnects from the last event received, so nothing is lost or applied twice.
- A finished live run offers its receipt from the API.

### 8.4 Method (`/method/`)

- **How it works:** the lifecycle, who does what, quote and finding statuses, the methods, the estimators, the assumptions and the policy rules. The thresholds are read from the receipt.
- **What we can and cannot claim:** a results table generated by `scripts/build_results.py`, where every value carries its source file.
- **How to verify.**

## 9. Deployment (performed by the maintainer)

There are two pieces, and they deploy independently. `scripts/deploy.sh` does both in order: API, web, then the API's CORS. The manual steps follow.

**The web workspace.** A static Next.js export: Vercel, project root `web/`.

**The API.** A container: Fly.io, configured by `Dockerfile` and `fly.toml`. It needs a persistent volume for the investigation journals.

### 9.1 API (Fly.io)

```bash
cd surety
fly launch --no-deploy --copy-config --name surety-api          # uses fly.toml
fly volumes create surety_data --size 1 --region iad           # journals and uploaded records persist here
fly secrets set SUBQ_API_KEY=...                               # the shared demo key
fly secrets set SURETY_CORS=https://<your-web-domain>          # restrict browsers to the workspace's origin
fly deploy                                                     # builds the image; rebuilds the Nightshift corpus from its pinned commit
```

Spend and concurrency limits, set as `[env]` in `fly.toml`:

| Variable | Default | Meaning |
|---|---|---|
| `SURETY_MAX_BUDGET_USD` | 1.0 | Most a single investigation may spend |
| `SURETY_DAILY_BUDGET_USD` | 5 | Shared daily demo budget; requests carrying their own `X-SubQ-Key` bypass it |
| `SURETY_MAX_LIVE` | 1 | Live investigations at once (SubQ allows about 5M input tokens per minute per account) |
| `SURETY_MAX_UPLOAD_CHARS` | 13000000 | Upload limit, about 3.5M tokens |
| `SURETY_MAX_UPLOAD_STORE_BYTES` | 300000000 | Total stored uploads; further uploads get 507 |
| `SURETY_CORS` | `*` | Allowed browser origins; set it to the web domain |

Smoke test:

```bash
API=https://surety-api.fly.dev
curl -s $API/api/health                      # {"ok": true, "build": "<16 hex>", "model": "subq-savant-1.4", ... "shared_budget_left_usd": 5.0}
curl -s $API/api/corpora | head -c 300       # nightshift-eu, ipps-fy2027 (never uploads)
# a real, cheap end-to-end run (about $0.01, about 3 minutes):
curl -s -X POST $API/api/corpora -H 'content-type: application/json' \
  -d '{"name":"smoke","files":[{"path":"a.txt","text":"Claims must be filed within 30 days."},{"path":"b.txt","text":"Claims are accepted within 60 days."}]}'
curl -s -X POST $API/api/investigations -H 'content-type: application/json' -d '{"corpus":"upload-<from above>","task":"contradictions","budget_usd":0.1}'
curl -N $API/api/investigations/<id>/events  # streams until "event: end"
curl -s -X POST $API/api/investigations/<id>/cancel -H 'X-Control-Token: <control_token from the start response>'
```

### 9.1b API on Render (alternative)

`render.yaml` is a Blueprint: in Render, choose **New → Blueprint**, pick this repository, then set `SUBQ_API_KEY` and `SURETY_CORS` (the web origin) when asked.

Render's free plan behaves differently from Fly.io:
- **It sleeps after 15 minutes without requests.** While an investigation runs, the API requests its own public URL every 4 minutes (`RENDER_EXTERNAL_URL`), so a run is never cut off. Once idle, it sleeps, and the next visitor waits about a minute for it to wake.
- **Its disk resets when it sleeps.** Live investigations, their receipts and uploaded records last only until then. The live page says so when a link has expired. Replays are static files on the web host and never expire.
- **The daily shared-budget count resets with the disk.** The per-run cap and the single-live-run limit still hold.

### 9.2 Web workspace (Vercel)

| Setting | Value |
|---|---|
| Root directory | `web` |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` (static export to `web/out`) |
| Environment | `NEXT_PUBLIC_SURETY_API=https://surety-api.fly.dev` (enables `/live`; replays work without it) |

After deploying, check:
- `/` shows the latest verdict.
- `/investigations/nightshift-eu/` and `/investigations/ipps-fy2027/` replay to the end.
- `/live/` lists the corpora and shows the per-run cap.
- `/method/` shows the results table with sources.

### 9.3 Before pointing judges at it

- Run `make test` and `make verify` locally; both pass.
- Confirm the shared budget and per-run cap.
- Note the `build` value from `/api/health`. It must equal the build recorded in `RELEASE-CHECKLIST.md`, where the public deployment is acceptance-tested: the submitted build is the build that passed.
