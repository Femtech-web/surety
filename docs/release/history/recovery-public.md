# Production recovery test (17 December 2026)

- **API:** `https://surety-api.fly.dev`, build `3b6b94d45a531e12`, one Fly machine with a persistent volume.
- **Investigation:** `20261217-121139-7555408c017a4b669a123bc9e4222a8b`, started on the shared budget, $0.05.

## Steps

1. Five seconds after the start, with no run finished, ran `fly machine restart 7811691eb49e28`.
2. After the restart, `/api/health` reported `live: 1`: the API had resumed the interrupted run from its journal on the volume.
3. Followed the event stream to its end.

## Result

- The investigation certified with 2 supported findings, for a total cost of $0.0025.
- The receipt verifies: every check passes, and the verdict is complete.
