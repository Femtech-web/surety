# Security

**This is an internal review by the project's authors, carried out on 17 December 2026. It is not an external security audit.** Nobody outside the project has assessed this code.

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
| S5 | Medium | There was no per-client rate limiting. | Sliding-window limits per client: 6 starts, 20 uploads and 60 verifications per hour. | `test_s6` |
| S6 | Medium | Every event stream held a server thread for as long as the client stayed connected. | Streams are asynchronous. At most 200 can be open, each closes after 10 minutes, and clients reconnect from their cursor. A stream also ends for an investigation that no process is running. | `test_s14`, `test_events_resume_from_a_cursor` |
| S7 | Medium | `/api/verify` accepted unbounded bodies, never deleted its temporary files, and answered a malformed receipt with a server error. | Bodies are limited, the temporary file is deleted, and any unreadable receipt gets 400. | `test_s7` |
| S8 | Medium | A restart during a run left that investigation stuck for ever. | On start-up the API resumes interrupted shared-budget runs from their journals and cached responses, so no call is paid for twice. | `test_s10` |
| S9 | Low | The API lacked hardening headers and exposed interactive docs. | It now sends `nosniff`, `DENY` framing, `no-referrer` and `no-store`. The docs UI is disabled. CORS allows only GET and POST. The web host sets CSP, HSTS and a permissions policy (`web/vercel.json`). | `test_s11`, `test_s12` |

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
- Uploads are content-addressed, never listed, and readable only through their key.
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

### Receipt tampering
`surety verify` and `POST /api/verify`:
- re-derive the hash chain, corpus fingerprint, quote checks, deduplication, assessments and policy decisions;
- reject any edited event (`test_tampered_receipt_is_detected`, `test_s7`).

### Unauthorised access
- Reading needs the investigation id; cancelling needs the control token.
- No endpoint deletes data or changes another investigation's state.

### Dependency vulnerabilities
On 17 December 2026, both audits reported no known vulnerabilities:
- `pip-audit` over the locked Python requirements (`uv export --no-dev`);
- `pnpm audit` over the web dependencies.

## Known limitations

- **Readable by link.** Anyone who holds an investigation link can read its report and receipt, including quotes from an uploaded record. Share links deliberately.
- **On a host without persistent disk** (Render's free plan), the daily shared-budget count and every live journal are lost when the service sleeps after 15 idle minutes. The per-run cap and the single-live-run limit still bound spend.
- **Rate limits reset on restart.** They are kept in memory per process and use the `Fly-Client-IP` header set by Fly's proxy. Another host must supply its own trustworthy client address. The spend caps do not depend on this.
- **Receipts are tamper-evident, not signed.** Verification proves a journal is internally consistent and that its quotes exist in the record. It does not prove who produced the journal. Someone could fabricate a self-consistent journal with model verdicts that were never issued. The published recordings can be checked against their head hashes in `web/public/recordings/index.json`.
- **Semantic manipulation.** Prompt injection that steers the model's judgement, rather than fabricating evidence, is mitigated but not prevented (see above).
- **No external assessment.** This review has not been checked by anyone outside the project.

## Reporting

Please open a private security advisory on the repository rather than a public issue.
