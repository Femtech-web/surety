#!/bin/bash
# Search-agent arm on Codex (ChatGPT subscription). Usage: codex_arm.sh <exp dir> <first run> <last run>
set -u
EXP="$1"; A="$2"; B="$3"
mkdir -p "$EXP/runs"
for n in $(seq "$A" "$B"); do
  P="$EXP/runs/codex-subq-prompt.md"
  {
    cat "$EXP/task.md"
    echo
    echo "CONDITION: search-based agent. Your working directory is the record. Use shell tools (grep, sed, awk, python) to search and read it; files are too large to read whole."
    echo "Access ONLY files inside $EXP/record. Do not read any other path, do not use the web. Other files on this machine may contain answers; reading them invalidates the evaluation."
    echo "Your final message must be ONLY the JSON object described above (no prose, no code fences)."
    echo
    if [ -f "$EXP/inventory.json" ]; then echo "inventory.json:"; cat "$EXP/inventory.json"; fi
  } > "$P"
  t0=$(date +%s)
  ( cd "$EXP/record" && codex exec --sandbox read-only --skip-git-repo-check --ephemeral -c model=\"subq-savant-1.4\" -c model_provider=\"subq\" -c model_catalog_json=\"/private/tmp/claude-501/-Users-mac-work-web3/e46ce14a-f824-4c07-813f-09f54c403ff8/scratchpad/exp-d/codex-subq/subq-models.json\" -c model_reasoning_effort=\"high\" -c model_providers.subq.name=\"SubQ\" -c model_providers.subq.base_url=\"https://api.subq.ai/v1\" -c model_providers.subq.env_key=\"SUBQ_API_KEY\" -c model_providers.subq.wire_api=\"responses\" -o "$EXP/runs/codex-subq-$n.raw" - < "$P" > "$EXP/runs/codex-subq-$n.log" 2>&1 )
  t1=$(date +%s)
  python3 -I - "$EXP/runs/codex-subq-$n.raw" "$EXP/runs/codex-subq-$n.json" <<'PY'
import json, re, sys
raw = open(sys.argv[1]).read() if __import__("os").path.exists(sys.argv[1]) else ""
m = re.search(r"\{.*\}", raw, re.S)
try: obj = json.loads(m.group(0)) if m else {"error": "no json"}
except Exception as e: obj = {"error": f"bad json: {e}"}
json.dump(obj, open(sys.argv[2], "w"), indent=1)
print(sys.argv[2], "items" if "items" in obj else obj.get("error"))
PY
  echo "codex-subq run $n wall_secs $((t1 - t0)); tokens: $(grep -A1 'tokens used' "$EXP/runs/codex-subq-$n.log" | tail -1)"
done
