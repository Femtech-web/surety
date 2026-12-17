#!/usr/bin/env bash
# Deploy the Surety API to Fly.io. The web app deploys separately, through Vercel's Git integration on every push.
#
#   SUBQ_API_KEY=... SURETY_SIGNING_KEY=... WEB_ORIGIN=https://<web domain> ./scripts/deploy.sh [fly-app-name]
#
# Safe to re-run: the app and volume are created only if missing. Secrets are passed on stdin, never as arguments.
set -euo pipefail
cd "$(dirname "$0")/.."
APP="${1:-surety-api}"
: "${SUBQ_API_KEY:?set SUBQ_API_KEY to the shared key}"
: "${SURETY_SIGNING_KEY:?set SURETY_SIGNING_KEY (base64 Ed25519 private key; its public half is docs/release/receipt-signing-key.json)}"
: "${WEB_ORIGIN:?set WEB_ORIGIN to the origin of the web app, for CORS}"

uv run pytest -q tests >/dev/null && echo "tests pass"
fly status --app "$APP" >/dev/null 2>&1 || fly launch --no-deploy --copy-config --name "$APP" --yes
fly volumes list --app "$APP" 2>/dev/null | grep -q surety_data || fly volumes create surety_data --size 1 --region iad --app "$APP" --yes
printf 'SUBQ_API_KEY=%s\nSURETY_SIGNING_KEY=%s\nSURETY_CORS=%s\n' "$SUBQ_API_KEY" "$SURETY_SIGNING_KEY" "$WEB_ORIGIN" | fly secrets import --app "$APP" --stage
fly deploy --app "$APP" --ha=false
echo "API build: $(curl -fsS "https://$APP.fly.dev/api/health" | python3 -c 'import json,sys; print(json.load(sys.stdin)["build"])')"
