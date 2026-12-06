#!/usr/bin/env bash
set -euo pipefail
for name in VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_SUPABASE_PROJECT_ID \
            SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY BASE_URL RUNNER_TEMP; do
  [[ -n "${!name:-}" ]] || { echo "::error::Missing required $name"; exit 1; }
done
[[ "$BASE_URL" == http://127.0.0.1:8080 && "$SUPABASE_URL" == http://127.0.0.1:54321 &&
   "$VITE_SUPABASE_URL" == "$BASE_URL" ]] || {
  echo "::error::QUE CI requires the disposable loopback services."
  exit 1
}
bun run build:node
PORT=8081 bun run start:node >"$RUNNER_TEMP/que-node.log" 2>&1 &
app_pid=$!
printf '%s\n' "$app_pid" >"$RUNNER_TEMP/que-node.pid"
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
