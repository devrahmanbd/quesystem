#!/usr/bin/env bash
# Reusable smoke test. Boots dev server if not running, then runs Playwright.
set -euo pipefail

PORT="${PORT:-8080}"
BASE_URL="${BASE_URL:-http://localhost:$PORT}"

started_server=0
if ! curl -sf -o /dev/null "$BASE_URL"; then
  echo "[smoke] starting dev server on :$PORT"
  bun run dev >/tmp/smoke-dev.log 2>&1 &
  DEV_PID=$!
  started_server=1
  trap 'kill $DEV_PID 2>/dev/null || true' EXIT
  for i in {1..40}; do
    sleep 1
    if curl -sf -o /dev/null "$BASE_URL"; then echo "[smoke] dev server ready"; break; fi
  done
fi

echo "[smoke] running Playwright"
PORT="$PORT" BASE_URL="$BASE_URL" bunx playwright install --with-deps chromium >/dev/null 2>&1 || true
PORT="$PORT" BASE_URL="$BASE_URL" bunx playwright test "$@"
