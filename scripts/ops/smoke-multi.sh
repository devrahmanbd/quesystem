#!/usr/bin/env bash
# Multi-browser smoke: chromium always; firefox + webkit when
# SMOKE_ALL_BROWSERS=1 (requires OS deps installed — ops host / CI).
set -euo pipefail

PORT="${PORT:-8080}"
BASE_URL="${BASE_URL:-http://localhost:$PORT}"

if ! curl -sf -o /dev/null "$BASE_URL"; then
  echo "[smoke] starting dev server on :$PORT"
  bun run dev >/tmp/smoke-dev.log 2>&1 &
  PID=$!
  trap 'kill $PID 2>/dev/null || true' EXIT
  for _ in $(seq 1 60); do
    sleep 1
    curl -sf -o /dev/null "$BASE_URL" && { echo "[smoke] ready"; break; }
  done
fi

# Auto-detect a chromium binary if the pinned path is missing (sandbox uses nix).
if [[ -z "${PLAYWRIGHT_CHROMIUM_EXECUTABLE:-}" && ! -x /chromium-1194/chrome-linux/chrome ]]; then
  found="$(find /nix/store -maxdepth 5 -path '*chrome-linux/chrome' 2>/dev/null | head -1)"
  [[ -n "$found" ]] && export PLAYWRIGHT_CHROMIUM_EXECUTABLE="$found"
fi

if [[ "${SMOKE_ALL_BROWSERS:-0}" == "1" ]]; then
  echo "[smoke] installing firefox + webkit"
  bunx playwright install --with-deps chromium firefox webkit >/tmp/smoke-install.log 2>&1 || \
    echo "[smoke] browser install had errors; see /tmp/smoke-install.log"
fi

echo "[smoke] running against $BASE_URL"
BASE_URL="$BASE_URL" bunx playwright test --config playwright.smoke.config.ts "$@"
