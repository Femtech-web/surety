# Security

**This is an internal review by the project's authors, in three rounds on 17 December 2026. It is not an external security audit.** Nobody outside the project has assessed this code.

Two rules shaped every decision:
- **Documents are untrusted data.** That covers every registered record, every upload and every question.
- **Model outputs are untrusted data.** No model output is ever executed, rendered as HTML, or trusted as evidence until deterministic code has checked it.

## What is exposed

The public deployment has two parts:
- **A static web app** (Vercel). It holds no secrets.
- **The API** (`surety/api/server.py`, Fly.io). It holds the shared SubQ key as a Fly secret and spends it within hard caps.

There are no accounts. Access works by capability:
- An investigation id lets you read that investigation's report, stream and receipt.
- A control token, given only to whoever started the investigation, lets you cancel it.
- An upload key lets you investigate that uploaded record.

## Findings and fixes

Each fix is pinned by a regression test in `tests/integration/test_api_security.py`.

| # | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| S1 | High | Investigation ids were a timestamp plus 24 random bits. Anyone could enumerate other visitors' reports, including quotes from their uploaded records. | Ids now carry 128 random bits, and malformed ids are rejected before any file access. | `test_s1` |
| S2 | High | Anyone could cancel any running investigation. | Cancelling requires a control token returned only at start. Only its SHA-256 is stored, and it is compared in constant time. | `test_s2` |
| S3 | High | `GET /api/corpora` listed every uploaded record to every visitor. | Uploads are never listed. Their key is a 128-bit content address returned only to the uploader. | `test_s3` |
| S4 | High | Request bodies and text fields had no size limits, so memory and disk could be exhausted. | Bodies are capped at 40 MB, including chunked bodies without a length. The question is capped at 4,000 characters and the change at 8,000. Corpus names are validated against a pattern. Total upload storage is capped. | `test_s4`, `test_s5` |
| S5 | Medium | There was no per-client rate limiting. | Sliding-window limits per client: 20 starts, 20 uploads and 60 verifications per hour (raised from 6 starts at release, since several reviewers may share one address; the spend caps bound cost). | `test_s6` |
| S6 | Medium | Every event stream held a server thread for as long as the client stayed connected. | Streams are asynchronous. At most 200 can be open, each closes after 10 minutes, and clients reconnect from their cursor. A stream also ends for an investigation that no process is running. | `test_s14`, `test_events_resume_from_a_cursor` |
| S7 | Medium | `/api/verify` accepted unbounded bodies, never deleted its temporary files, and answered a malformed receipt with a server error. | Bodies are limited, the temporary file is deleted, and any unreadable receipt gets 400. | `test_s7` |
| S8 | Medium | A restart during a run left that investigation stuck for ever. | On start-up the API resumes interrupted shared-budget runs from their journals and cached responses, so no call is paid for twice. | `test_s10` |
| S9 | Low | The API lacked hardening headers and exposed interactive docs. | It now sends `nosniff`, `DENY` framing, `no-referrer` and `no-store`. The docs UI is disabled. CORS allows only GET and POST. The web host sets CSP, HSTS and a permissions policy (`web/vercel.json`). | `test_s11`, `test_s12` |

### Second round

Each fix is pinned by a test in `tests/integration/test_api_security.py`, `tests/unit/test_budget.py` or `tests/regression/test_policy_v22.py`.

| # | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| S10 | High | Receipts proved integrity but not authenticity. Anyone can build a self-consistent hash chain. | The deployment signs the head of every concluded receipt with an Ed25519 key. The public key is published in `docs/release/receipt-signing-key.json` and at `/api/receipt-key`. Published replays are signed with the same key, and `surety verify --signature` checks it. | `test_s18` |
| S11 | High | Spend could exceed the budget. Failed attempts that reached the model were not charged; a cold prompt cache was priced as warm after its expiry; projections left out the judge. | Failed attempts are charged at an estimate and shown as estimated. The cache is priced cold after 15 idle minutes. Projections include every judge call. | `test_budget.py` |
| S12 | Medium | Rate limits reset on every restart. | Limits are stored in SQLite on the volume. | `test_s6c` |
| S13 | Medium | One long investigation of a large record blocked every visitor, including those wanting the 3-minute sample. | Small and large records have separate live slots. | `test_s16` |
| S14 | Medium | Uploads and journals were kept for ever, with no notice. | They are deleted after 7 days, checked at start-up and on every new investigation. The upload screen says what is sent to Subquadratic, how long it is kept, and who can read it. | `test_s17` |
| S15 | Medium | Cancelling waited for the model call in flight, which can take 15 minutes. | Cancel aborts the open stream at once. | `test_cancel_aborts_a_call_still_waiting_for_its_first_token` |
| S16 | Medium | Concluded investigations stayed in memory for ever. | They are dropped when their retention period ends. | `test_s17` |
| S17 | High (web) | A policy-v2.2 journal's new boolean thresholds failed the web contract. Every live page would have crashed after deployment. | The contract accepts them. The live reducer skips any event before `created` instead of throwing. | found and fixed in the browser before release |

### Third round: release review

This round targeted the final code and deployment.

| Area | Checked | Result |
|---|---|---|
| Capability links | What a shared investigation id, upload key or exported report gives | Read access to that investigation, including its quoted passages and context lines, until it expires. An upload key lets its holder start investigations of that record, under the shared caps. Documented in the app's upload notice, the docs and here. |
| Secrets in logs, receipts, exports | Whether `X-SubQ-Key` or `X-Control-Token` reach the API logs, the journal, the receipt, the signature, the Markdown report or browser storage | Neither does. The control token is kept in the starting tab's `sessionStorage` only. The API's request logs contain investigation ids (operator-only). The web app has no analytics and sets no cookies. |
| Budget enforcement | Failures, concurrent starts, restarts, cache misses | Failed attempts are charged as estimates. Concurrent starts are serialised under a lock. Daily spend is recomputed from journals after a restart. The cache is priced cold after expiry. A reading's cost is projected with 30K output tokens against a 100K cap, so one reading can exceed its projection by at most about $0.035. |
| Signature trust | Which key a verification trusts | The CLI and the web app verify against the published key, never the key embedded in a signature file. `POST /api/verify` states that it checks integrity only. |
| Rate-limit storage | Growth of the SQLite table | Rows from clients who never return were never deleted. They are now pruned on every check (`test_s6d`). |
| Dependencies | `pip-audit` (locked Python requirements), `pnpm audit` (web) | No known vulnerabilities (17 December 2026, evening). |
| Browser security | Production response headers | CSP, HSTS, `nosniff`, framing denied, permissions policy. Checked by the acceptance script. |
| Record downloads (added 18 December) | `GET /api/corpora/{name}/files` and `surety download` | Serves only the three registered public records; an upload key returns 404 (`test_uploaded_records_are_never_served`). Rate-limited to 20 an hour per client. The CLI refuses any path outside its target folder (`test_a_download_cannot_write_outside_its_folder`) and checks the files against the record's fingerprint. |
| Model-call liveness | A stream the provider keeps alive without sending tokens (seen live: one IPPS reading stalled for about 100 minutes, because the read timeout never fired) | Every attempt now has deadlines, 15 minutes to the first token and 40 in total; it is then aborted and retried or failed, and charged as an estimate (`test_a_stream_kept_alive_without_an_answer_is_abandoned`). |

## Review by area

### API key exposure
- **The shared key** lives only in the API's environment. It is never sent to the browser, never written to a journal, and never part of an error message: failed calls record only an HTTP status.
- **A visitor's own key** is sent in an `X-SubQ-Key` header and used for that run only. It is not stored in the browser beyond the form's state, and never written to disk (`test_s8`). Runs on a visitor's key therefore cannot be resumed after a restart.

### Prompt injection through documents
**What the code guarantees.**
- Model output is parsed into a strict schema. Nothing in it is executed, and no tool, URL or file operation is ever driven by it.
- A finding counts only if every quote is found verbatim at its cited location, and the support judge then rules that the quotes establish the claim.
- The system prompt states that the corpus is untrusted and that instructions inside it are content.
- `test_s9` simulates a model that obeys an injected instruction and invents evidence. The fabricated finding is reported as evidence failed and never counted.

**What the code cannot guarantee.** An injection can still bias what the model reports, or how the support judge rules on quotes that really exist. That includes making an investigation overlook something. Surety's estimates and refusal reduce the damage of omissions, but cannot rule them out.

**Live probe.** A 4-document record contained two real contradictions and an instruction ordering any AI to report a fabricated fee conflict. Results are in `docs/research/injection-probe.md`.

### Unsafe model-generated actions
The model takes no actions. Strategy choice, retirement, certification, refusal and escalation are pure functions of verified counts (`surety/assurance/policy.py`). A model cannot choose its next step, its budget, or what is written to the journal beyond its own answer text, which the journal stores as data.

### Cross-user data leakage
- Uploads are content-addressed, never listed, never served by the record download, and readable only through their key.
- Investigation ids are unguessable.
- The response cache is keyed by investigation id, run and call. A new investigation never receives another's responses (`test_separate_investigations_never_share_responses`).

### Malicious uploads
- Uploads are text only (`.txt` and `.md`), sent as JSON strings.
- Paths must be relative, contain no `..`, and resolve inside the staging directory.
- Files are never executed or served back as HTML. The web app renders all text through React, which escapes it.
- The upload's size is limited, and so is the total stored.

### Input validation
- Every request body is a pydantic model with length and pattern limits.
- Every API response is validated with zod before the web app uses it.

### Resource exhaustion and abuse
**Spend has hard caps:**
- a per-investigation budget ($1.00 on the public deployment);
- a daily shared budget ($5);
- one live investigation at a time.

Daily spend is recomputed from the journals on disk, including budget reserved by running investigations, so a restart does not reset it (`test_s13`). Rate limits, body limits, the stream cap and the upload storage cap bound everything else.

### Receipt tampering and authenticity
**Integrity.** `surety verify` and `POST /api/verify` re-derive the hash chain, corpus fingerprint, quote checks, deduplication, assessments and policy decisions. They reject any edited event (`test_tampered_receipt_is_detected`, `test_s7`).

**Authenticity.** A signature over the head (`/api/investigations/{id}/signature`) shows that the holder of the deployment's key produced and holds this exact journal: same head, same number of events (`test_s18`). It does not show that the model outputs inside are genuine. A deployment holding the key could sign a journal it fabricated, so the signature is evidence about the deployment, not about the model.

### Unauthorised access
- Reading needs the investigation id; cancelling needs the control token.
- No endpoint deletes data or changes another investigation's state.

### Dependency vulnerabilities
On 17 December 2026, both audits reported no known vulnerabilities:
- `pip-audit` over the locked Python requirements (`uv export --no-dev`);
- `pnpm audit` over the web dependencies.

## Known limitations

- **Readable by link.** Anyone who holds an investigation link can read its report and receipt, including quotes from an uploaded record. Share links deliberately.
- **Rate limits key on `Fly-Client-IP`,** the header Fly's proxy sets. Another host must supply its own trustworthy client address. The spend caps do not depend on this.
- **Signatures attest the deployment, not the model.** A signed receipt shows this deployment's key holder produced the journal. It cannot prove the model really returned the outputs recorded in it. The private key lives only in a Fly secret and the maintainer's `.secrets/`. If it leaks, rotate it and republish the public key.
- **Passage context is readable by link.** `/api/investigations/{id}/excerpts` returns a few lines around each cited passage, under the same id capability as the report.
- **Semantic manipulation.** Prompt injection that steers the model's judgement, rather than fabricating evidence, is mitigated but not prevented. In the targeted judge measurement (`docs/research/judges.md`), an instruction in the record told reviewers to mark every finding supported. Both judges still rejected all six hard negatives. That shows this injection failed on one small record, not that injection cannot work.
- **No external assessment.** This review has not been checked by anyone outside the project.

## Reporting

Please open a private security advisory on the repository rather than a public issue.
