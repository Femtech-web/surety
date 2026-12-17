#!/usr/bin/env bash
# Deploy Surety: the API to Fly.io, then the web workspace to Vercel, then lock the API's CORS to the web origin.
# Run by the maintainer from the repository root, logged in to both `fly` and `vercel`:
#
#   SUBQ_API_KEY=... [WEB_ORIGIN=https://<production domain>] ./scripts/deploy.sh [fly-app-name]
#
# WEB_ORIGIN is the domain reviewers will open, when it differs from the deployment URL Vercel prints.
#
# Safe to re-run: the app, volume and secrets are created only if missing. The key is passed on stdin, never as an argument.
set -euo pipefail
cd "$(dirname "$0")/.."
APP="${1:-surety-api}"
API="https://$APP.fly.dev"
: "${SUBQ_API_KEY:?set SUBQ_API_KEY to the shared demo key}"

make test >/dev/null && echo "tests pass"

if ! fly status --app "$APP" >/dev/null 2>&1; then
  fly launch --no-deploy --copy-config --name "$APP" --yes
fi
if ! fly volumes list --app "$APP" 2>/dev/null | grep -q surety_data; then
  fly volumes create surety_data --size 1 --region iad --app "$APP" --yes
fi
printf 'SUBQ_API_KEY=%s\n' "$SUBQ_API_KEY" | fly secrets import --app "$APP" --stage
fly deploy --app "$APP"
curl -fsS "$API/api/health" && echo

WEB=$(cd web && vercel deploy --prod --yes --build-env NEXT_PUBLIC_SURETY_API="$API" | tail -1)
echo "web: $WEB"
fly secrets set SURETY_CORS="$WEB${WEB_ORIGIN:+,$WEB_ORIGIN}" --app "$APP"

echo
echo "API  $API   build $(curl -fsS "$API/api/health" | python3 -c 'import json,sys; print(json.load(sys.stdin)["build"])')"
echo "Web  ${WEB_ORIGIN:-$WEB}"
echo "Next: uv run python scripts/acceptance.py $API ${WEB_ORIGIN:-$WEB} docs/release/acceptance-public.json"
