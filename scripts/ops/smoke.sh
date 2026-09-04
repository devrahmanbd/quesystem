#!/usr/bin/env bash
# Production smoke test. Builds the Node preset when necessary, starts the
# declared runtime, and runs Playwright against the resulting server.
set -euo pipefail

PORT="${PORT:-8080}"
BASE_URL="${BASE_URL:-http://localhost:$PORT}"
started_server=0

if ! curl -sf -o /dev/null "$BASE_URL"; then
  if [[ ! -f .output/server/index.mjs || "${SMOKE_FORCE_BUILD:-0}" == "1" ]]; then
    echo "[smoke] building Node production output"
    bun run build:node
  fi

  echo "[smoke] starting production server on :$PORT"
  PORT="$PORT" bun run start:node >/tmp/que-smoke-server.log 2>&1 &
  APP_PID=$!
  started_server=1
  trap 'if [[ "$started_server" == "1" ]]; then kill "$APP_PID" 2>/dev/null || true; fi' EXIT

  ready=0
  for _ in {1..40}; do
    sleep 1
    if curl -sf -o /dev/null "$BASE_URL/api/public/healthz"; then
      ready=1
      break
    fi
  done
  if [[ "$ready" != "1" ]]; then
    echo "[smoke] production server did not become healthy" >&2
    tail -100 /tmp/que-smoke-server.log >&2 || true
    exit 1
  fi
fi

echo "[smoke] running Playwright against $BASE_URL"
npx playwright install --with-deps chromium
PORT="$PORT" BASE_URL="$BASE_URL" npx playwright test "$@"
