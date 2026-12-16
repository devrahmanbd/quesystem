#!/usr/bin/env bash
set -euo pipefail
# Build and start QUE against the disposable loopback Supabase stack.
# Release-gate defaults: proxy 8080, app 8081, Supabase API 54321.
# Local disposable runs override QUE_PROXY_PORT / QUE_APP_PORT /
# QUE_SUPABASE_PORT (and RUNNER_TEMP) when those ports are taken;
# every target must still be loopback — never staging or production.
RUNNER_TEMP="${RUNNER_TEMP:-$(mktemp -d)}"
export RUNNER_TEMP
for name in VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_SUPABASE_PROJECT_ID \
            SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY BASE_URL; do
  [[ -n "${!name:-}" ]] || { echo "::error::Missing required $name"; exit 1; }
done
PROXY_PORT="${QUE_PROXY_PORT:-8080}"
APP_PORT="${QUE_APP_PORT:-8081}"
SUPABASE_PORT="${QUE_SUPABASE_PORT:-54321}"
[[ "$BASE_URL" == "http://127.0.0.1:${PROXY_PORT}" &&
   "$SUPABASE_URL" == "http://127.0.0.1:${SUPABASE_PORT}" &&
   "$VITE_SUPABASE_URL" == "$BASE_URL" &&
   "$SUPABASE_PORT" != "8011" && "$SUPABASE_PORT" != "8013" ]] || {
  echo "::error::QUE disposable runs require loopback services (proxy ${PROXY_PORT}, app ${APP_PORT}, supabase ${SUPABASE_PORT})."
  exit 1
}
bun run build:node
PORT="$APP_PORT" HOST=127.0.0.1 bun run start:node >"$RUNNER_TEMP/que-node.log" 2>&1 &
app_pid=$!
printf '%s\n' "$app_pid" >"$RUNNER_TEMP/que-node.pid"
QUE_PROXY_PORT="$PROXY_PORT" QUE_APP_PORT="$APP_PORT" QUE_SUPABASE_PORT="$SUPABASE_PORT" \
  node scripts/ci/que-loopback-proxy.mjs >"$RUNNER_TEMP/que-proxy.log" 2>&1 &
proxy_pid=$!
printf '%s\n' "$proxy_pid" >"$RUNNER_TEMP/que-proxy.pid"
for ((attempt=0; attempt<90; attempt++)); do
  if ! kill -0 "$app_pid" "$proxy_pid" 2>/dev/null; then
    echo "::error::QUE production server exited before readiness."
    echo "----- que-node.log (last 200 lines) -----"
    if [[ -f "$RUNNER_TEMP/que-node.log" ]]; then tail -n 200 "$RUNNER_TEMP/que-node.log"; fi
    echo "----- que-proxy.log (last 200 lines) -----"
    if [[ -f "$RUNNER_TEMP/que-proxy.log" ]]; then tail -n 200 "$RUNNER_TEMP/que-proxy.log"; fi
    exit 1
  fi
  if curl --fail --silent --max-time 3 "$BASE_URL/api/public/healthz" |
      jq --exit-status '.status == "ok" and .db == "ok"' >/dev/null; then
    exit 0
  fi
  sleep 1
done
echo "::error::QUE production server did not become healthy."
echo "----- que-node.log (last 200 lines) -----"
if [[ -f "$RUNNER_TEMP/que-node.log" ]]; then tail -n 200 "$RUNNER_TEMP/que-node.log"; fi
echo "----- que-proxy.log (last 200 lines) -----"
if [[ -f "$RUNNER_TEMP/que-proxy.log" ]]; then tail -n 200 "$RUNNER_TEMP/que-proxy.log"; fi
exit 1
