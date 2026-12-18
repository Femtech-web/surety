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

| Status (engine) | Shown as | Meaning | Counts towards coverage? |
|---|---|---|---|
| `proposed` | Being checked | Reported by a reading, not yet checked | No |
| `evidence_failed` | Quote not found | A cited quote does not exist where cited | No |
| `evidence_verified` | Being judged | The quotes exist; support not yet judged | No |
| `supported` | Supported | The quotes exist **and** the judge found they establish the claim | **Yes** |
| `unsupported` | Rejected | The quotes exist but do not establish the claim | No, and they lower the support rate |
| `unresolved` | Needs review | Neither established nor refuted | No; too many block stopping |

## 4. The decision rules (policy v2.2)

| Rule | When | Effect |
|---|---|---|
| `P1-certify` | Every condition holds (README, "How it decides") | Stop. Shown as "Enough evidence to stop" with the explicit caveat that this is not a coverage guarantee |
| `P2-replicate` | Fewer than two whole-record readings | Another whole-record reading |
| `P3-complement` | A method unlike everything tried is available and affordable | That method |
| `P4-resample` | Whole-record readings, or a section sweep, still add supported items and are under their cap | Repeat that method |
| `P5-escalate` | Nothing affordable can close the gap, and escalation is enabled | Escalated, with the gap described |
| `P6-refuse` | Nothing affordable can close the gap | Shown as "Not enough evidence", naming the blocker and every unmet condition |

**Retiring a method.** A method is retired when any of these holds:
- it shows diminishing returns;
- its repeated runs disagree while the estimate keeps rising;
- its findings are mostly unsupported;
- its quotes mostly fail;
- it reaches its cap.

Each lens is retired on its own.

**v2.2 independence rule.** Methods that only confirm each other count as one, unless every item has been found at least twice.

## 5. The three records

- **The sample: `sample-port-rules`.** Five documents written for this demo.
  - **Contents:**
    - two genuine conflicts;
    - one difference the regulations explain;
    - an instruction planted to mislead AI investigators and reviewers.
  - **Run time:** about two minutes, live, for under a cent.
  - **Answer key:** `eval/keys/sample-port-rules`.
- **Distant evidence: `nightshift-eu`.** 77 EU acts, 2.89M tokens, with 30 contradictions planted by the Nightshift benchmark's authors.
  - **What it shows:** whole-record readings connect passages millions of tokens apart.
- **The honest limitation: `ipps-fy2027`.** A real Medicare rule with its web tables (1.85M tokens) and CMS's real data correction.
  - **What it shows:** whole-record readings are unstable on this locally decomposable task. The policy turns to section sweeps, and refuses when coverage cannot be shown.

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
| `GET /api/corpora/{name}/files` | A registered record's documents and fingerprint, for re-checking its receipts without the repository (`surety download`). Uploads are never served |
| `POST /api/corpora` | Upload a record: `{name, files: [{path, text}]}`, text files only, up to ~3.5M tokens. Returns its key, which only the uploader receives |
| `POST /api/investigations` | Start: `{corpus, task, question?, change?, budget_usd}`, with an optional `X-SubQ-Key` header. Returns `{id, control_token}` |
| `GET /api/investigations/{id}/events?after=N` | Server-Sent Events. Resumes from any sequence number; a stream closes after 10 minutes and the client reconnects from its cursor |
| `GET /api/investigations/{id}` | The report |
| `POST /api/investigations/{id}/cancel` | Cancel, with header `X-Control-Token`. Takes effect between steps |
| `GET /api/investigations/{id}/receipt` | Download the journal |
| `GET /api/investigations/{id}/excerpts` | The lines around every cited passage, for reading quotes in context |
| `GET /api/investigations/{id}/signature` | Ed25519 signature over the journal's head, once concluded (409 while it grows) |
| `GET /api/receipt-key` | The deployment's public signing key |
| `POST /api/verify?corpus=NAME` | Verify an uploaded receipt against a corpus |

The id is a read capability (128 random bits); the control token is the only way to cancel.

**Guardrails** (details and the internal security review: `SECURITY.md`):
- a per-run budget cap (`SURETY_MAX_BUDGET_USD`);
- a shared daily budget (`SURETY_DAILY_BUDGET_USD`), bypassed by sending your own key, and recomputed from the journals so a restart does not reset it;
- separate live slots: one investigation of a large record at a time (`SURETY_MAX_LIVE`), and three of small records such as the sample (`SURETY_MAX_LIVE_SMALL`), so a long run never blocks the sample;
- 7-day retention of uploads and journals (`SURETY_RETENTION_DAYS`);
- per-client rate limits: 20 starts, 20 uploads and 60 verifications per hour, kept in SQLite so a restart does not reset them;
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

Assessments and decisions are re-derived under the policy version the receipt records (v2.1 or v2.2). Older receipts report them as SKIP.

**Integrity and authenticity are separate.**
- **Integrity:** the hash chain shows the journal was not edited.
- **Authenticity:** the deployment's signature shows who produced it.

```bash
uv run surety verify events.jsonl <corpus> --signature signature.json     # trusts the published key, built into the CLI
```

## 8. The web app

**Design.**
- Geist and Geist Mono type, a graphite palette in light and dark themes, and one accent.
- Status colours mean evidence status only, and each status also carries a label and a stroke pattern.
- Every view works at 390 px.

### 8.1 Home (`/`)
- **The value:** "Know when an investigation is finished". The primary action runs the 3-minute sample, live.
- **A real result:** a card from the Nightshift replay, drawn from its receipt. It shows the outcome, a miniature evidence map, the supported count, what may remain, and the cost and time.
- **Further down:** the four steps (ask, investigate, verify, decide), the finished investigations, and key measured results, including where Surety falls short.

### 8.2 New investigation (`/new/`)
1. **Review type:** conflicting statements, or the impact of a change.
2. **Documents:** the sample (preselected from the home page), a registered record, or your own `.txt` and `.md` files.
   - The privacy notice says the files go to Subquadratic's API, are kept 7 days, and are readable by anyone with the link.
3. **Objective:** an optional question, or the change. A registered change-impact record fills in its own correction.
4. **Budget:** capped by the API. An optional own SubQ key goes behind a disclosure.
   - The start line shows the model and the API build fingerprint.

### 8.3 Investigations (`/investigations/`)
- **Started in this browser:** each with its current phase, fetched from the API. Expired runs can be removed.
- **Recorded investigations:** replays from signed receipts.

### 8.4 The workspace (`/investigations/<case>/` for replays, `/run/?id=` for live runs)
The workspace is the same for replays and live runs: every view is folded from the same journal.

- **Replays:** a playback bar (play, scrub, speed) shows the state at any point.
- **Live runs:**
  - a status line shows the stream state and elapsed time;
  - **Cancel investigation** appears only in the tab that started the run, and takes effect at once;
  - reconnection resumes from the last event.

| View | What it answers |
|---|---|
| **Overview** | The outcome and what it means. What to do next. Counts: supported, needs review, rejected, and what may remain unfound, with its allowance and "an estimate, not a guarantee". The unmet conditions in plain language. Cost, readings, largest context, time to the first supported finding and to the decision. |
| **Findings** | Filterable, searchable list. Selecting a finding shows:<br>- its claim and which readings found it;<br>- the passages side by side, in context with the cited lines highlighted, each with its quote check;<br>- how far apart the passages are;<br>- the judge's reasoning, and with the structured judge its six checks and the sceptical reading's outcome;<br>- **Your review** (accept, reject or follow up, with a note), saved in this browser and included in the export. |
| **Evidence map** | The record as one bar, one segment per document. Each finding sits at its true position: arcs for two-passage findings, marks for single locations. Shows the farthest supported pair, how many pairs no 128K window could hold, and an optional overlay of 128K window boundaries. Selecting an arc opens the finding. |
| **Activity** | Every decision with its rule and recorded reason. The reading it started, with findings, new supported items, cost and duration. Model calls (model id, context, cached and output tokens, time to first token, estimated cost of failed attempts) and the inputs to each decision (projected costs, budget left) sit behind disclosure. A sidebar lists every estimator with its interval exactly as recorded and any dependence flag, plus the policy thresholds. |
| **Report** | The actionable report:<br>- the outcome, scope and counts;<br>- why it did not stop with confidence;<br>- supported, needs-review and rejected findings with their quotes and your decisions;<br>- what the report does not establish;<br>- provenance.<br>Exports: Markdown, print or PDF, the receipt (`.jsonl`) and its signature (`.json`). |

### 8.5 How it works (`/method/`)
The method page covers:
- the readings;
- verification and the judge's checks;
- the stopping rules;
- every measured result with its source, including Snap's measured non-use;
- receipts (integrity and authenticity, with the signing key);
- the limits.

## 9. Deployment

There are two pieces, and they deploy independently.

**The API.**
- **Platform:** a container on Fly.io (`Dockerfile`, `fly.toml`), with a persistent volume for journals, uploads and rate limits.
- **Deploying:** `scripts/deploy.sh` does the first-time setup and every redeploy.

**The web app.**
- **Platform:** a static Next.js export on Vercel, deployed by Vercel's Git integration on every push to `main`. The project root is `web/`.

### 9.1 API (Fly.io)

```bash
SUBQ_API_KEY=... SURETY_SIGNING_KEY="$(cat .secrets/surety-signing.key)" WEB_ORIGIN=https://surety-seven.vercel.app ./scripts/deploy.sh
```

The script:
- runs the tests;
- creates the app and the volume if missing;
- stages the secrets from standard input, so they never appear as command arguments;
- deploys;
- prints the build fingerprint from `/api/health`.

| Setting | Value | Meaning |
|---|---|---|
| `SUBQ_API_KEY` (secret) | | The shared key for runs without a visitor key |
| `SURETY_SIGNING_KEY` (secret) | | Ed25519 private key; its public half is `docs/release/receipt-signing-key.json` |
| `SURETY_CORS` (secret) | the web origin | Allowed browser origins |
| `SURETY_MAX_BUDGET_USD` | 1.0 | Most one investigation may spend |
| `SURETY_DAILY_BUDGET_USD` | 5 | Shared daily budget; runs on a visitor's own key bypass it |
| `SURETY_MAX_LIVE` / `SURETY_MAX_LIVE_SMALL` | 1 / 3 | Live investigations of large and of small records |
| `SURETY_MAX_UPLOAD_STORE_BYTES` | 300000000 | Total stored uploads |
| `SURETY_RETENTION_DAYS` | 7 | Uploads, journals and cached responses are deleted after this |

The machine never auto-stops, so live runs are not interrupted. If it restarts, interrupted shared-budget runs resume from their journals.

### 9.2 Web app (Vercel)

| Setting | Value |
|---|---|
| Root directory | `web` |
| Install / build | `pnpm install --frozen-lockfile` / `pnpm build` (static export) |
| Environment | `NEXT_PUBLIC_SURETY_API=https://surety-api.fly.dev` |

The site's security headers come from `web/vercel.json`. The footer shows the web build fingerprint, a hash of the web source and published recordings.

### 9.3 Release acceptance

Run against the exact deployed builds:

```bash
uv run python scripts/acceptance.py https://surety-api.fly.dev https://surety-seven.vercel.app docs/release/acceptance.json
```

`docs/release/checklist.md` records the API and web build fingerprints that passed, and the evidence behind each requirement. The submitted builds must be the builds that passed.
