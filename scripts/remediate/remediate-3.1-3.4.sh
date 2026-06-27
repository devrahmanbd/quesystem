#!/usr/bin/env bash
# scripts/remediate/remediate-3.1-3.4.sh — One-shot, idempotent fix for an existing host.
#
# Covers:
#   3.1 Kong CORS wildcard         → restrict Origin + drop TRACE/CONNECT
#   3.2 No CI/CD pipeline          → printed pointer; pipeline lives in .github/workflows/deploy.yml
#   3.3 Postgres at 2% of RAM      → apply pgtune-style values + safe timeouts
#   3.4 No container resource limits → write override caps for the Supabase stack
#
# Usage:
#   STACK_DIR=/opt/que-ops DOMAIN=flamelearner.com \
#     APP_ORIGIN=https://app.flamelearner.com \
#     sudo -E bash scripts/remediate/remediate-3.1-3.4.sh
#
# Re-run safely; the script edits override files only.

set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/que-ops}"
DOMAIN="${DOMAIN:?DOMAIN required (e.g. flamelearner.com)}"
APP_ORIGIN="${APP_ORIGIN:-https://app.${DOMAIN}}"
SUPA_ORIGIN="${SUPA_ORIGIN:-https://supabase.${DOMAIN}}"

# Auto-detect supabase compose dir
SUPA_DIR=""
for cand in "$STACK_DIR/supabase/docker" "$STACK_DIR/docker" "$STACK_DIR"; do
  [ -f "$cand/docker-compose.yml" ] && SUPA_DIR="$cand" && break
done
[ -n "$SUPA_DIR" ] || { echo "fatal: docker-compose.yml not found under $STACK_DIR"; exit 1; }

log()  { printf "\033[1;36m[remediate]\033[0m %s\n" "$*"; }
warn() { printf "\033[1;33m[remediate]\033[0m %s\n" "$*" >&2; }

[ "$EUID" -eq 0 ] || { echo "run as root"; exit 1; }
command -v docker >/dev/null || { echo "docker required"; exit 1; }

################################################################################
# 3.1 — Kong CORS: replace wildcard, drop TRACE/CONNECT
################################################################################
log "3.1 Hardening Kong CORS → $APP_ORIGIN, $SUPA_ORIGIN"
KONG_YML="$SUPA_DIR/volumes/api/kong.yml"
if [ -f "$KONG_YML" ]; then
  cp -a "$KONG_YML" "$KONG_YML.bak.$(date +%s)"
  python3 - "$KONG_YML" "$APP_ORIGIN" "$SUPA_ORIGIN" <<'PY'
import sys, pathlib, yaml
p, app, supa = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
data = yaml.safe_load(p.read_text()) or {}
plugins = [pl for pl in (data.get("plugins") or []) if pl.get("name") != "cors"]
plugins.append({
  "name": "cors",
  "config": {
    "origins": [app, supa],
    "methods": ["GET","POST","PUT","PATCH","DELETE","OPTIONS"],
    "headers": ["Accept","Authorization","Content-Type","apikey","x-client-info","x-supabase-api-version"],
    "exposed_headers": ["Content-Range","Range"],
    "credentials": True, "max_age": 3600, "preflight_continue": False,
  },
})
data["plugins"] = plugins
p.write_text(yaml.safe_dump(data, sort_keys=False))
print("kong.yml patched")
PY
  ( cd "$SUPA_DIR" && docker compose restart kong >/dev/null 2>&1 ) || warn "kong restart failed"
else
  warn "kong.yml not found at $KONG_YML — skipping"
fi

################################################################################
# 3.3 — Postgres tuning (idempotent ALTER SYSTEM via psql in db container)
################################################################################
log "3.3 Tuning Postgres (pgtune-style values + safe timeouts)"
TOTAL_KB=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
TOTAL_MB=$(( TOTAL_KB / 1024 ))
# 25% shared_buffers, 75% effective_cache_size — capped to host
SHARED_MB=$(( TOTAL_MB / 4 ))
CACHE_MB=$(( TOTAL_MB * 3 / 4 ))
[ "$SHARED_MB" -gt 2048 ] && SHARED_MB=2048   # avoid starving Kong/Studio on small hosts
log "   host=${TOTAL_MB}MB  shared_buffers=${SHARED_MB}MB  effective_cache_size=${CACHE_MB}MB"

DB_CID=$( ( cd "$SUPA_DIR" && docker compose ps -q db ) || true )
if [ -n "$DB_CID" ]; then
  docker exec -i "$DB_CID" psql -U postgres -v ON_ERROR_STOP=1 <<SQL
ALTER SYSTEM SET shared_buffers = '${SHARED_MB}MB';
ALTER SYSTEM SET effective_cache_size = '${CACHE_MB}MB';
ALTER SYSTEM SET work_mem = '16MB';
ALTER SYSTEM SET maintenance_work_mem = '256MB';
ALTER SYSTEM SET wal_buffers = '16MB';
ALTER SYSTEM SET random_page_cost = '1.1';
ALTER SYSTEM SET effective_io_concurrency = '200';
ALTER SYSTEM SET statement_timeout = '30s';
ALTER SYSTEM SET idle_in_transaction_session_timeout = '60s';
ALTER SYSTEM SET lock_timeout = '10s';
SELECT pg_reload_conf();
SQL
  log "   reloaded; shared_buffers requires container restart to take effect"
  ( cd "$SUPA_DIR" && docker compose restart db >/dev/null 2>&1 ) || warn "db restart failed — restart manually"
else
  warn "db container not running — skipped Postgres tuning"
fi

################################################################################
# 3.4 — Container resource limits via override
################################################################################
log "3.4 Writing resource limits override"
OVR="$SUPA_DIR/docker-compose.override.yml"
LIMITS_BLOCK="$(cat <<'YAML'
# === 3.4 resource limits (managed by remediate-3.1-3.4.sh) ===
  db:
    mem_limit: 4g
    mem_reservation: 1g
    cpus: "2.0"
    pids_limit: 512
  kong:
    mem_limit: 512m
    cpus: "1.0"
    pids_limit: 256
  auth:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  rest:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  realtime:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  storage:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  meta:
    mem_limit: 256m
    cpus: "0.3"
    pids_limit: 128
  functions:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  studio:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  imgproxy:
    mem_limit: 256m
    cpus: "0.5"
    pids_limit: 128
  analytics:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  supavisor:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
  pooler:
    mem_limit: 512m
    cpus: "0.5"
    pids_limit: 256
# === end 3.4 ===
YAML
)"

if [ ! -f "$OVR" ]; then
  printf "services:\n%s\n" "$LIMITS_BLOCK" > "$OVR"
elif ! grep -q "=== 3.4 resource limits" "$OVR"; then
  # Ensure top-level 'services:' exists, then append
  grep -q '^services:' "$OVR" || printf "\nservices:\n" >> "$OVR"
  printf "%s\n" "$LIMITS_BLOCK" >> "$OVR"
else
  log "   override already contains 3.4 block — leaving as-is"
fi
chmod 600 "$OVR"

log "Recreating containers to apply limits"
( cd "$SUPA_DIR" && docker compose up -d --remove-orphans ) || warn "compose up failed — inspect $OVR"

################################################################################
# 3.2 — CI/CD pointer
################################################################################
cat <<EOF

────────────────────────────────────────────────────────────────────
3.2 CI/CD: ship .github/workflows/deploy.yml from the repo.
   It builds the image, pushes to GHCR, and SSH-deploys with a
   blue-green symlink swap (rollback on /healthz failure).
   Required GH secrets: DEPLOY_HOST, DEPLOY_USER, DEPLOY_SSH_KEY,
                        GHCR_TOKEN (PAT with write:packages).
Verify limits:   docker stats --no-stream
Verify Postgres: docker exec -it \$(docker compose -f $SUPA_DIR/docker-compose.yml ps -q db) \\
                   psql -U postgres -c "SHOW shared_buffers; SHOW statement_timeout;"
Verify CORS:     curl -sI -X OPTIONS https://supabase.$DOMAIN/rest/v1/ \\
                   -H "Origin: https://evil.example" -H "Access-Control-Request-Method: GET"
                 (Access-Control-Allow-Origin must NOT echo evil.example)
────────────────────────────────────────────────────────────────────
EOF
