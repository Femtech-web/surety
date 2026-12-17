#!/usr/bin/env bash
# Rebuild the Nightshift holdout corpus from its public source at a pinned commit, using our clean-room
# reimplementation of its planting (eval/harness/holdout/h_bench.py). Their code is read, never executed.
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=ee8c52e5d6fc0954b60d1a407ccec73a60d7b845
SRC=var/sources/atropos-nightshift
if [ ! -d "$SRC/.git" ]; then git clone --quiet https://github.com/atroposhu/atropos-nightshift.git "$SRC"; fi
git -C "$SRC" checkout --quiet "$COMMIT"
python3 -I eval/harness/holdout/h_bench.py prepare "$SRC" corpora/nightshift-eu
mkdir -p eval/keys/nightshift-eu && mv corpora/nightshift-eu/placement.json eval/keys/nightshift-eu/placement.json
echo "nightshift-eu: $(ls corpora/nightshift-eu/corpus | wc -l | tr -d ' ') documents; planted key isolated in eval/keys/nightshift-eu/"
