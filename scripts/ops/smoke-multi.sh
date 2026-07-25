#!/usr/bin/env bash
# Multi-browser smoke: chromium + firefox + webkit against BASE_URL.
set -euo pipefail

PORT="${PORT:-8080}"
BASE_URL="${BASE_URL:-http://localhost:$PORT}"

started=0
if ! curl -sf -o /dev/null "$BASE_URL"; then
  echo "[smoke] starting dev server on :$PORT"
  bun run dev >/tmp/smoke-dev.log 2>&1 &
  PID=$!
  started=1
  trap 'kill $PID 2>/dev/null || true' EXIT
  for i in {1..60}; do
    sleep 1
    curl -sf -o /dev/null "$BASE_URL" && { echo "[smoke] ready"; break; }
  done
fi

echo "[smoke] installing browsers (idempotent)"
bunx playwright install --with-deps chromium firefox webkit >/tmp/smoke-install.log 2>&1 || \
  { echo "[smoke] browser install failed; see /tmp/smoke-install.log"; }

echo "[smoke] running multi-browser smoke against $BASE_URL"
BASE_URL="$BASE_URL" bunx playwright test --config playwright.smoke.config.ts "$@"
