# Release checklist

The submitted build must be the build that passed acceptance. Two fingerprints identify a build:
- **API build:** `GET /api/health` → `build`, a SHA-256 over the engine source.
- **Web build:** shown in the footer of every page, a SHA-256 over the web source and published recordings.

| | API build | Web build | Where | Result |
|---|---|---|---|---|
| Local acceptance | `e2183adc4fa4c40f` | `6513cf1a71d3d36f` | localhost (API on 8765, static export on 3334) | 29 of 31; the 2 failures are production-only settings, see below |
| Deploy image | `2acc5ddd17718cf8` | `6513cf1a71d3d36f` | the Fly image (`Dockerfile`, linux/amd64) run locally, with CORS set to the web origin | 30 of 31; only the Vercel-supplied web headers are absent (`docs/release/acceptance-container.json`) |
| Public API, pre-final web | `3b6b94d45a531e12` | `6513cf1a71d3d36f` (web not yet connected to the API) | `https://surety-api.fly.dev`, `https://surety-seven.vercel.app` | 31 of 31 (`docs/release/acceptance-public-api.json`); restart recovery passed (`docs/release/recovery-public.md`) |
| **Public acceptance, final** | _pending_ | _pending web redeploy_ | same | _pending_ |

The acceptance script runs real investigations against a deployment and writes its evidence:
- `uv run python scripts/acceptance.py <api-url> <web-url> docs/release/acceptance-public.json`
- Local evidence: `docs/release/acceptance-local.json`.
- Deploy-image evidence: `docs/release/acceptance-container.json`. Inside the image, the published Nightshift receipt verifies against the rebuilt corpus, so that corpus is byte-identical.

Status key: ✅ verified · ⏳ pending the public deployment · ⚠️ open.

## 1. Genuine production functionality

| Requirement | Evidence | Status |
|---|---|---|
| Live runs are real SubQ investigations, never recordings | The acceptance run uploads a record, starts an investigation, follows the stream, and checks that every call reports `subq-savant-*` with its real token counts | ✅ local · ⏳ public |
| A reviewer can start, follow, inspect and get the result | `/live/` in a browser: upload → start → workspace fills → certified in 101 s for $0.003; the decision trail shows every call | ✅ local · ⏳ public |
| No reviewer key needed; spend controlled | Shared key held server-side. Caps: per run $1.00, per day $5, one live run at a time. Over-cap → 400; day exhausted → 429; a visitor's own key bypasses only the daily cap (`test_s13`) | ✅ local · ⏳ public |
| Replays labelled as replays | `/investigations/<case>/` pages say they replay recorded journals; the live page says what is live | ✅ |

## 2. Reviewer accessibility

| Requirement | Evidence | Status |
|---|---|---|
| Fresh browser, no local env, auth or cache | To be done after deployment in a fresh agent-browser session (no cookies or storage) | ⏳ |
| No broken routes; all links work | The acceptance script fetches every route and every recording file. A browser crawl of the deployed site follows | ✅ local · ⏳ public |
| Responsive, desktop and mobile | 1440 px and 390 px: no horizontal scroll on `/live/` or the workspace; call evidence wraps | ✅ local · ⏳ public |
| No security warnings | HTTPS on Vercel and Fly (`force_https`); CSP checked against the static export with no violations (replay hydrates under the policy) | ✅ CSP · ⏳ TLS |
| Stays up through judging | Fly: `auto_stop_machines = "off"`, `min_machines_running = 1`. An interrupted run resumes after a restart | ✅ config · ⏳ public |

## 3. Verifiable Subquadratic integration

| Requirement | Evidence | Status |
|---|---|---|
| Model ids, context sizes, token usage, costs, stages | Every run in the decision trail shows the model id, context tokens, prompt-cache tokens, output tokens, time to first token and cost. `/live/` shows the model and API build | ✅ |
| Evidence verification and strategy decisions | Quote checks, support verdicts and each decision's rule are shown and re-derivable (`make verify`: 6 receipts) | ✅ |
| Snap's role and measured value | Measured twice and **not used**: no signal as a page screener; AUC 0.37 as a support judge (`docs/research/scores/support-judges-ipps.json`). Stated on `/method/` and in the README | ✅ |
| What is less effective without Savant | Nightshift, one pass: whole record 21–29 of 30; 128K windows 2; retrieval 0. Also where Savant is not better: a search agent beat it on IPPS (Experiment D) | ✅ |

## 4. Security and reliability review

`SECURITY.md` is an internal review, **not an external audit**. It found 4 high and 4 medium findings, all fixed, each with a regression test (`tests/integration/test_api_security.py`, 14 tests). Dependency audits: `pip-audit` and `pnpm audit` found no known vulnerabilities (17 December 2026).

| Area | Evidence | Status |
|---|---|---|
| API key exposure | Key never sent to the browser, journalled, or written to disk (`test_s8`); error messages carry status codes only | ✅ |
| Prompt injection | Strict schema, no model-driven actions, deterministic quote checks (`test_s9`); live probe ignored the injection 3 of 3 times (`docs/research/injection-probe.md`) | ✅ (limits documented) |
| Cross-user leakage, unauthorised access | 128-bit ids (`test_s1`); cancel needs a control token (`test_s2`); uploads unlisted (`test_s3`); per-investigation response cache | ✅ |
| Malicious uploads, input validation | Text only, path checks, size limits, pydantic and zod validation (`test_s4`, `test_s5`) | ✅ |
| Abuse, exhaustion, rate limits | Per-client limits (`test_s6`), body limit, stream cap, upload store cap, spend caps (`test_s13`), uvicorn concurrency limit | ✅ |
| Receipt tampering | Hash chain plus re-derivation; tampered receipt rejected locally and in the acceptance run (`test_s7`) | ✅ local · ⏳ public |

## 5. Production acceptance testing

| Scenario | Local evidence | Public |
|---|---|---|
| Genuine investigation to a decision | Certified, 2 supported, 23 events | ⏳ |
| Evidence inspection | Quotes verified and support judged; injected claim not counted | ⏳ |
| Adaptive strategy change | Same run: whole, whole, then `P3-complement` to lens/wide after whole was retired for diminishing returns | ⏳ |
| Failure recovery | API killed (`kill -9`) mid-run and restarted; the deploy image restarted (`docker restart`) mid-run. Both times the run resumed and certified, and its receipt verifies | ⏳ (needs a machine restart during a run) |
| Refusal | A budget too small to finish: refused at $0, naming the cheapest step against the budget left. On the full records, IPPS refused under policy v2.0 (`docs/evaluation.md`) | ⏳ |
| Receipt verification | `POST /api/verify`: every check passes; a tampered copy fails | ⏳ |
| Cancellation | 403 without token; 200 with it; phase `cancelled` after the step in flight | ⏳ |
| Budget enforcement | Over-cap 400; daily cap 429; a refusal names the budget | ⏳ |

**Local failures, both expected:**
- The API allows any origin locally; production sets `SURETY_CORS` to the web domain.
- Python's static server sends no headers; production headers come from `web/vercel.json`.

## Unresolved

- **⏳ Public deployment.** Fill in the public row after the maintainer deploys, and re-run section 5 against it.
- **⏳ IPPS v2.1 live run.** Still running at the time of writing; to be published as the second replay once finished.
- **⚠️ Receipts are tamper-evident, not signed** (`SECURITY.md`).
- **⚠️ Rate limits are in memory, per process.** The spend caps hold regardless.
- **⚠️ Semantic prompt injection is mitigated, not prevented.**
- **⚠️ The strong search-agent baseline on the Nightshift holdout was not run.** The Codex allowance was kept for independent review.
