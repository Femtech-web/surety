# Release checklist

The submitted build must be the build that passed acceptance. Two fingerprints identify a build:
- **API build:** `GET /api/health` → `build`, a SHA-256 over the engine source.
- **Web build:** shown in the footer of every page, a SHA-256 over the web source, `public/` (the published recordings) and the build configuration.

| | API build | Web build | Source | Result |
|---|---|---|---|---|
| **Production, final** | **`6726b0f88d90e539`** | **`c0436f5d5e5ab8d8`** | commit `d4b4930` · `https://surety-api.fly.dev`, `https://surety-seven.vercel.app` | **58 of 58** on 18 December 2026 at 08:52 UTC ([`acceptance.json`](acceptance.json)). First-time-judge walkthrough **50 of 50**, desktop and mobile, light and dark ([`judge-walkthrough.json`](judge-walkthrough.json)) |
| Clean checkout, same commit | `6726b0f88d90e539` | `c0436f5d5e5ab8d8` | `git clone` → `uv sync`, `make test`, `make corpora`, `make verify`, `pnpm build` | Both fingerprints equal production's. CI green on `d4b4930` |
| Demo film | `307daded1319d421` | `4c1caf923d23b82a` | commit `7d95cc0` · [youtu.be/3aaYwFuV_V8](https://youtu.be/3aaYwFuV_V8) | Recorded against production on 17 December, after its pre-flight confirmed both builds; that build passed 58 of 58 at 22:07 UTC ([`history/acceptance-web-4c1caf923d23b82a.json`](history/acceptance-web-4c1caf923d23b82a.json)). Changes since: the film's link on the home page, corrected and added text in the docs, one home-page evidence card reworded for Experiment F, the CLI's key handling, and the record download. None changes what the film shows |

Earlier acceptance runs, on earlier builds, are kept in [`history/`](history/).

**Release frozen on 18 December 2026 as tag `v1.0.0`.** It serves exactly the production builds above; commits after `d4b4930` changed documentation only. Tag `v1.0.1` adds the API-equivalent cost of the Codex baseline to the documentation.

**Freeze.** Any change to `surety/` changes the API build, and any change to `web/src`, `web/public` or the web configuration changes the web build. Documentation outside `web/` (this file, `README.md`, `docs/`) changes neither. After any redeploy, re-run:

```bash
uv run python scripts/acceptance.py https://surety-api.fly.dev https://surety-seven.vercel.app docs/release/acceptance.json
```

It starts real investigations and spends about $0.01 of the shared budget.

## 1. Genuine production functionality ✅

- **Real investigations, nothing substituted.**
  - The acceptance run uploads a record, starts investigations on the hosted API, and follows them over Server-Sent Events to their decisions.
  - Every call reports `subq-savant-1.4` and its real token counts.
- **A first-time judge can run one end to end.** In fresh browsers, two live sample investigations ran on Savant (desktop light and mobile dark):
  - both ended "Enough evidence to stop", in 142 s and 129 s;
  - each was reviewed (a finding accepted) and exported as Markdown;
  - each receipt re-derived on the API (6 PASS) and its signature verified in the browser.
- **The documented quickstart works against production.**
  - `docs/examples/quickstart.sh` certified the sample with 2 supported conflicts for $0.0061.
  - Its receipt re-derived offline with `surety verify --signature`, installed with `uvx` and run outside a clone, against the record fetched by `surety download`: 7 PASS.
- **Every published replay re-checks without the repository.** `surety download` fetched each record from production and `surety verify` passed the sample, Nightshift (232 quotes) and Medicare (296 quotes) replays and their signatures.
- **No reviewer key needed; spend controlled.**
  - The shared SubQ key is a Fly secret.
  - Caps: $1.00 per run, $5 a day; one large and three small live runs at a time.
  - Per-address limits: 20 starts, 20 uploads and 60 verifications an hour.
  - A visitor's own key bypasses only the daily cap.
- **Replays are labelled** "Replay, recorded …"; live runs say "Live on SubQ Savant".
- **Each replay is the signed receipt of a real investigation:**
  - Nightshift policy v2.2, certified;
  - IPPS policy v2.2, refused;
  - the sample, certified.

## 2. Reviewer accessibility ✅

- **The 8 first-time-judge tasks** pass in fresh browser contexts (no cookies or storage) on desktop (1440×900) and mobile (390×844, touch), in light and dark themes:
  1. understand the purpose;
  2. explore a recorded investigation;
  3. inspect distant evidence (2.57M tokens apart);
  4. understand a decision (the IPPS refusal);
  5. run a live investigation;
  6. review and export;
  7. verify the receipt, and break a tampered one;
  8. follow the docs.

  There was no horizontal overflow and no page errors.
- **Routes:** every public route and every recording file returns 200 ([`acceptance.json`](acceptance.json)).
- **No security warnings:**
  - HTTPS on both hosts.
  - Web: CSP, HSTS, `nosniff`, a permissions policy.
  - API: `nosniff`, `DENY` framing, `no-store`. CORS allows only the web origin.
- **Stays up:**
  - The Fly machine never auto-stops, and journals live on a persistent volume.
  - Interrupted runs resume after a restart ([`history/recovery-public.md`](history/recovery-public.md)).
  - Every model call has deadlines, so a stalled stream cannot hang a run.

## 3. Verifiable Subquadratic integration ✅

- **What each run shows:** the model id, context tokens per call, SubQ prompt-cache tokens, output tokens, time to first token and cost. This appears in live runs and in every replay (Activity → Model calls).
- **Re-checking without a model:**
  - `make verify`, also run in CI, re-derives 13 receipts: the 3 signed replays, the 9 kept live investigations (including the refused and the discarded runs) and the injection probe. Every one passes. Receipts made on the demo record before its correction re-derive against the preserved copy in `eval/data/sample-record-v1/`.
  - The Verify page re-runs the checks live, and lets anyone tamper with a signed receipt.
- **Savant does the long-context work:**
  - Every Nightshift reading sent the whole record, 2.89M tokens, in one request; so did the support judge.
  - Repeat readings hit the prompt cache: $0.04 against $0.29.
- **Snap** was measured and is **not used**. It showed no signal as a page screener, and an AUC of 0.37 as a support judge.
- **What is lost without Savant:** on Nightshift, one pass over the whole record found 21–29 of 30, against 2 for 128K windows and 0 for retrieval. A search agent is another matter: an isolated Codex agent found 29 and 23 of 30 (Experiment F).
- **Where Savant is weaker:** on IPPS a search agent found more (19 of 21 keyword-free consequences, against Surety's 13).

## 4. Security and reliability review ✅ (internal; see [`SECURITY.md`](../../SECURITY.md))

- **This is an internal review in three rounds, not an external audit.**
- **Rounds one and two:** 17 findings (7 high, 9 medium, 1 low), all fixed, each pinned by a regression test.
- **Round three:** a release review of capability links, secrets, budgets, signature trust, rate-limit storage, dependencies, browser headers and model-call liveness.
- **Live prompt-injection probe:** the injection was ignored 3 of 3 times, and in every acceptance run.
- **Dependency audits:** `pip-audit` and `pnpm audit` found no known vulnerabilities.

## 5. Production acceptance testing ✅

| Scenario | Production evidence |
|---|---|
| Genuine investigation to a decision | Live sample runs certified with 2 supported findings each; after the demo record's correction, 3 of 3 local live runs and both walkthrough runs certified ([`acceptance.json`](acceptance.json), [`judge-walkthrough.json`](judge-walkthrough.json)) |
| Evidence inspection | Quotes checked word for word, support judged, the planted instruction not counted |
| Adaptive strategy change | IPPS v2.2 replay: whole-record reads retired when their quotes failed (13 of 21); lenses retired for adding nothing; the section sweep repeated while still adding evidence (39 → 47 supported items) |
| Refusal | IPPS v2.2 refused with $0.32 of $1.50 left: every method tried or retired, and estimates still put up to 83 items unfound (Chao2: 42), against 6–9 allowed. In acceptance, a budget too small to finish refused at $0 and named its blocker |
| Failure recovery | After `fly machine restart` mid-run, the run resumed, certified and verified ([`history/recovery-public.md`](history/recovery-public.md)) |
| Receipt verification | API re-derivation and in-browser signature checks pass; each tampered copy on the Verify page fails exactly the checks its manifest records |
| Cancellation | 403 without the control token; 200 with it; phase `cancelled` |
| Budget enforcement | Over-cap → 400; daily cap enforced (`test_s13`); failed attempts charged as estimates |

## 6. Continuous integration ✅

- **Python job:** `uv sync --frozen`, 84 tests, `make corpora` (rebuilds the Nightshift record from its pinned public source), `make verify`.
- **Web job:** `pnpm install --frozen-lockfile`, lint, typecheck, build.
- **Green on `d4b4930`,** the commit deployed.

## Unresolved

- **⚠️ A stop is not a coverage guarantee.** On Nightshift, all four readings missed P29: a blind spot shared by readings of one model, which no estimate can see.
- **⚠️ The support judge is weak on change impact.** IPPS v2.2's 38 supported pages include 19 that CMS's notice does not list.
- **⚠️ A search agent matches Surety on Nightshift.** An isolated Codex agent found 29 and 23 of 30, nothing outside the key, every quote exact (`docs/research/RESULTS-F.md`). What Surety adds there is a checked, recomputable decision to stop, not recall. The host machine slept through most of those runs, so their times are estimated from the power log.
- **⚠️ Semantic prompt injection is mitigated, not prevented.**
- **⚠️ Live outcomes can vary.** A live run reads afresh each time. Before the demo record's correction, one sample run in about ten refused (see `docs/evaluation.md`).
- **⚠️ One stalled call's cost is unrecorded.** IPPS v2.2's fourth reading stalled for about 100 minutes before the deadline fix, and left no usage record.
