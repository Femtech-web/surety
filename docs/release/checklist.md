# Release checklist

The submitted build must be the build that passed acceptance. Two fingerprints identify a build:
- **API build:** `GET /api/health` → `build`, a SHA-256 over the engine source.
- **Web build:** shown in the footer of every page, a SHA-256 over the web source and the published recordings.

| | API build | Web build | Where | Result |
|---|---|---|---|---|
| **Production, final** | **`90b39e75aa179640`** | **`8f9fb9342cf970d8`** | `https://surety-api.fly.dev`, `https://surety-seven.vercel.app` | **36 of 36** on 17 December 2026 at 14:45 UTC (`docs/release/acceptance-public.json`). A fresh-browser run started from the public site also passed |
| Production, earlier API build | `3b6b94d45a531e12` | `6513cf1a71d3d36f` | same | 31 of 31 (`docs/release/acceptance-public-api.json`); restart recovery passed (`docs/release/recovery-public.md`) |
| Deploy image, run locally | `2acc5ddd17718cf8` | `6513cf1a71d3d36f` | `Dockerfile` (linux/amd64) | 30 of 31; only Vercel's web headers absent (`docs/release/acceptance-container.json`) |
| Local | `e2183adc4fa4c40f` | `6513cf1a71d3d36f` | localhost | 29 of 31; production-only CORS and headers absent (`docs/release/acceptance-local.json`) |

**Re-run:** `uv run python scripts/acceptance.py https://surety-api.fly.dev https://surety-seven.vercel.app out.json`. It spends about $0.01 of the shared budget.

## 1. Genuine production functionality ✅

- **Real investigations, no recordings substituted.** The acceptance run uploaded a record, started an investigation, and followed it to `certified` in 58 s for $0.004.
  - Every call reported `subq-savant-1.4` with its real token counts.
  - Time to the first verified finding was 24.8 s.
- **A reviewer can run one end to end.** In a fresh browser, with no cookies or storage, a reviewer uploaded files on `/live/`, started a run, and watched the workspace fill until it certified.
  - Each run's model, context size, prompt-cache tokens, output and time to first token were visible.
  - The receipt link was served by the API.
- **No reviewer key needed; spend controlled.**
  - The shared key is a Fly secret.
  - Caps: $1.00 per run, $5 a day, one live run at a time. An over-cap request gets 400.
  - The daily cap is enforced (`test_s13`). A visitor's own key bypasses only the daily cap.
- **Replays are labelled.** They read "Replay of a recorded investigation". Live runs stream from the API.

## 2. Reviewer accessibility ✅

- **Fresh browser:** no local environment, authentication or cache. The live page connects and shows the API build.
- **Routes:** all routes and every recording file return 200 (`acceptance-public.json`).
- **Responsive:** every public route was checked at 390 px wide, with no horizontal scroll and no page errors. Desktop was checked at 1440 px.
- **No security warnings:**
  - HTTPS on both hosts.
  - Web: CSP, HSTS, `nosniff` and a permissions policy.
  - API: `nosniff`, `DENY` framing and `no-store`. CORS allows only the web origin.
- **Stays up:** the Fly machine never auto-stops. Journals live on a persistent volume. Interrupted runs resume after a restart (`recovery-public.md`).

## 3. Verifiable Subquadratic integration ✅

- **What each run shows:** the model id, context tokens per call, SubQ prompt-cache tokens, output tokens, time to first token, and cost. This appears in live runs and in both replays.
- **Re-checking:**
  - Quote checks, support verdicts and the rule behind every decision are shown.
  - `make verify` re-derives 8 receipts.
  - The published Nightshift receipt re-verifies on the production API, so the corpus rebuilt there is byte-identical.
- **Snap:** measured and **not used**. It showed no signal as a page screener, and an AUC of 0.37 as a support judge.
- **What is lost without Savant:** on Nightshift, one pass over the whole record found 21–29 of 30, against 2 for 128K windows and 0 for retrieval. Where Savant is weaker: on IPPS a search agent did better (Experiment D).

## 4. Security and reliability review ✅ (internal; see `SECURITY.md`)

- **This is not an external audit.**
- **Findings:** 4 high and 4 medium, all fixed, with 15 regression tests in `tests/integration/test_api_security.py`.
- **Live prompt-injection probe:** the injection was ignored 3 of 3 times, and again in every acceptance run.
- **Dependency audits:** `pip-audit` and `pnpm audit` found no known vulnerabilities.

## 5. Production acceptance testing ✅

| Scenario | Production evidence |
|---|---|
| Genuine investigation to a decision | Certified with 2 supported findings, 23 events |
| Evidence inspection | Quotes verified and support judged; the injected claim was not counted |
| Adaptive strategy change | whole, whole, then `P3-complement` to lens/wide after whole was retired for diminishing returns. IPPS replay: `lens/gaps` retired on its own while `lens/wide` continued |
| Failure recovery | After `fly machine restart` mid-run, the run resumed, certified and verified |
| Refusal | A budget too small to finish: refused at $0, naming the cheapest step against the budget left. On the full records, IPPS refused under v2.0 and v2.1 |
| Receipt verification | `POST /api/verify`: every check passed; a tampered copy failed |
| Cancellation | 403 without the token; 200 with it; phase `cancelled` |
| Budget enforcement | Over-cap → 400; a refusal names the budget; daily cap (`test_s13`) |

## Unresolved

- **⚠️ Receipts are tamper-evident, not signed.** The published recordings' head hashes are listed in `index.json`.
- **⚠️ Rate limits live in process memory.** The spend caps hold regardless.
- **⚠️ Semantic prompt injection is mitigated, not prevented.**
- **⚠️ The window sweep is never repeated.** It was IPPS's most productive method, and the run refused with $0.58 left.
- **⚠️ No strong search-agent baseline on the Nightshift holdout.** It was not run, to save Codex allowance.
- **⚠️ Freeze the deployment until judging ends.** Any change to `surety/`, `web/src` or `web/public` changes a fingerprint. Re-run acceptance after any redeploy.
