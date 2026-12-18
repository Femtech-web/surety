#!/bin/bash
# Experiment F: a Codex search agent on the Nightshift holdout. Pre-registration: docs/research/prereg/PREREG-F.md.
# Usage: f_codex_nightshift.sh <corpus dir> <out dir> <run ids...>
# Each run gets its own copy of the corpus as its working directory. The sandbox denies reads of the home folder (the
# repository, answer keys, receipts, transcripts), the other runs' workspaces and the output folder, and has no network.
set -u
CORPUS="$(cd "$1" && pwd)"; OUT="$2"; shift 2
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
cp "$HERE/f_prompt.md" "$HERE/f_schema.json" "$OUT/"
SALT=$(openssl rand -hex 4)
ws() { echo "/private/tmp/ns-arm-$1-$SALT"; }
for id in "$@"; do
  mkdir -p "$(ws "$id")" && cp "$CORPUS"/*.txt "$(ws "$id")/" && chmod 444 "$(ws "$id")"/*
done
for id in "$@"; do
  deny='"/Users/mac"="none","/private/tmp/claude-501"="none","'"$OUT"'"="none"'
  for other in "$@"; do [ "$other" != "$id" ] && deny="$deny,\"$(ws "$other")\"=\"none\""; done
  (
    t0=$(date +%s)
    cd /private/tmp && codex exec --ignore-user-config --ignore-rules --ephemeral --skip-git-repo-check --json \
      -m gpt-6.1-sol -c 'model_reasoning_effort="xhigh"' \
      -c 'permissions.arm.extends=":workspace"' -c "permissions.arm.filesystem={$deny}" -c 'default_permissions="arm"' \
      -c 'web_search="disabled"' -c 'memories.use_memories=false' -c 'memories.generate_memories=false' -c 'allow_login_shell=false' \
      --output-schema "$OUT/f_schema.json" -C "$(ws "$id")" -o "$OUT/codex-$id.json" - \
      < "$OUT/f_prompt.md" > "$OUT/codex-$id.events.jsonl" 2> "$OUT/codex-$id.stderr"
    rc=$?
    echo "{\"run\": \"$id\", \"workspace\": \"$(ws "$id")\", \"exit\": $rc, \"started\": $t0, \"ended\": $(date +%s)}" > "$OUT/codex-$id.run.json"
  ) &
done
wait
