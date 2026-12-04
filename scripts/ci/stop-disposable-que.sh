#!/usr/bin/env bash
set -euo pipefail
for process in que-proxy que-node; do
  path="$RUNNER_TEMP/$process.pid"
  if [[ -f "$path" ]]; then
    read -r pid < "$path"
    if kill -0 "$pid" 2>/dev/null; then kill "$pid"; fi
  fi
done
if command -v supabase >/dev/null; then supabase stop --no-backup; fi
