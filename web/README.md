# Surety web

The workspace for Surety investigations: replays of recorded investigations, live runs against the Surety API, and the
method page. Next.js (App Router, static export), TypeScript, Tailwind CSS. No UI kit, no chart library: the evidence
map and coverage chart are hand-written SVG.

## Run it

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # static export to out/
pnpm serve        # serve out/ on http://localhost:3000 (python3 http.server)
pnpm lint
pnpm typecheck
```

## Environment

| Variable | When | Meaning |
| --- | --- | --- |
| `NEXT_PUBLIC_SURETY_API` | build time | Base URL of the API in `surety/api/server.py`, for example `http://localhost:8000`. Unset: `/live` says no API is connected and links to the replays. It never simulates a run. |

## Pages

- `/` leads with the recorded verdict of the first case in `index.json`, then the four questions, the loop, the two
  outcomes and what we learned.
- `/investigations/<slug>/` replays a recorded journal: play, pause, speed, scrub, jump to the end.
- `/live/` starts an investigation of a registered corpus, or uploads the visitor's own `.txt`/`.md` files
  (`POST /api/corpora`) and starts one on them, then follows the journal over Server-Sent Events.
- `/method/` explains the lifecycle, roles, estimators, assumptions and policy rules. Numbers from the experiments are
  `TODO` slots in `src/app/method/page.tsx` (the `RECORD` table), to be filled from machine-readable results.

## Data contract

Every case is a folder in `public/recordings/<slug>/`, listed in `public/recordings/index.json` as
`{slug, title, summary, outcome}`. Pages are generated for every listed case; the first one leads the home page.

| File | Produced by | Used for |
| --- | --- | --- |
| `events.jsonl` | the engine's journal | Everything in the workspace. State is rebuilt by folding these events. Also the downloadable receipt. |
| `report.json` | `surety/engine/report.py` | Title, summary, assumptions, and the home page's summary figures. |
| `corpus-map.json` | `surety/engine/recording.py` | Drawing the record to scale (document widths in tokens). |
| `excerpts.json` | `surety/engine/recording.py` | Source lines around each cited passage, and exact token positions. |

All four are validated with zod at build time (`src/lib/contract.ts`). A malformed recording fails the build and names
the file and field. The build also folds each journal and warns if the result disagrees with `report.json` (phase,
event count, head hash, supported count, cost, input tokens, time to decision).

To add a recording: export it with `surety.engine.recording.export`, copy the folder into `public/recordings/`, add
its entry to `index.json`, and rebuild.

## How replay and live share one workspace

- `src/lib/investigation.ts` holds the reducer, `applyEvent(state, event)`, a port of `Investigation.fold()`, and the
  derived views that mirror `report.py` (items by status, what each run added, the certification conditions).
- Replay (`components/workspace/ReplayWorkspace.tsx`) folds the first *n* events of a recorded journal; the playback
  bar moves *n*. Playback is compressed; the times shown are the recorded times since the investigation began.
- Live (`components/live/LiveInvestigation.tsx`) feeds the same reducer from `GET /api/investigations/{id}/events`,
  reconnecting from the last event received with the `after` cursor. Live runs have no corpus map or excerpts, so
  positions are estimated from line counts and the page says so.
- Both render `components/workspace/Workspace.tsx`: verdict, evidence map, decision trail, coverage, findings with the
  evidence drawer, cost and time, receipt.

## Verify a receipt

Download `events.jsonl` from any replay, then, from the engine repository:

```sh
uv run surety verify events.jsonl <corpus-dir>
```
