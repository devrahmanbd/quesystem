#!/usr/bin/env bash
set -euo pipefail
# Stop the disposable QUE app/proxy and Supabase stack. RUNNER_TEMP is
# the release gate's temp dir in CI; locally it defaults to the Phase
# 01 stack directory when present. QUE_SUPABASE_WORKDIR points the CLI
# at a generated disposable config (Phase 01 runner); without it the
# repository config is used, exactly as in CI.
if [[ -z "${RUNNER_TEMP:-}" && -d "tests/.artifacts/phase01-stack" ]]; then
  RUNNER_TEMP="tests/.artifacts/phase01-stack"
fi
for process in que-proxy que-node; do
  path="${RUNNER_TEMP:-}/$process.pid"
  if [[ -n "${RUNNER_TEMP:-}" && -f "$path" ]]; then
    read -r pid < "$path"
    if kill -0 "$pid" 2>/dev/null; then kill "$pid"; fi
  fi
done
if command -v supabase >/dev/null; then
  if [[ -n "${QUE_SUPABASE_WORKDIR:-}" ]]; then
    supabase stop --workdir "$QUE_SUPABASE_WORKDIR" --no-backup
  else
    supabase stop --no-backup
  fi
fi
