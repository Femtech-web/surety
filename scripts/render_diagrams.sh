#!/usr/bin/env bash
# Capture each diagram in docs/diagrams/diagrams.html to docs/images/<name>.png with headless Chrome at 2x.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
render() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --virtual-time-budget=6000 \
  --window-size="$2,$3" --screenshot="docs/images/$1.png" "file://$PWD/docs/diagrams/diagrams.html?d=$1" >/dev/null 2>&1; echo "docs/images/$1.png"; }
render how-it-works 1400 700
render system-design 1400 900
render distant-evidence 1400 600
render trust-boundary 1400 760
