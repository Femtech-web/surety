#!/usr/bin/env bash
# Start a live investigation of the demo record, follow it to its decision, and keep its receipt.
set -euo pipefail
API=${SURETY_API:-https://surety-api.fly.dev}

curl -s "$API/api/health"; echo

started=$(curl -s -X POST "$API/api/investigations" -H 'Content-Type: application/json' \
  -d '{"corpus": "sample-port-rules", "task": "contradictions", "budget_usd": 0.05}')
id=$(printf '%s' "$started" | python3 -c 'import json, sys; print(json.load(sys.stdin)["id"])')
echo "investigation $id"

# Server-Sent Events, until "event: end" (reconnect with ?after=<last seq> if the connection drops)
curl -sN "$API/api/investigations/$id/events" | grep --line-buffered '^event:' | while read -r _ kind; do
  echo "  $kind"
  [ "$kind" = end ] && break
done

curl -s "$API/api/investigations/$id" | python3 -c '
import json, sys
r = json.load(sys.stdin)
print(r["phase"], r["counts"], "$%.4f" % r["usage"]["cost_usd"])
for f in r["findings"].get("supported", []):
    print("  -", f["claim"])'

curl -s "$API/api/investigations/$id/receipt" -o events.jsonl
curl -s "$API/api/investigations/$id/signature" -o signature.json
echo "receipt: events.jsonl, signature: signature.json"
