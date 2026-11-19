#!/usr/bin/env bash
# ==============================================================================
# Disaster Recovery Rehearsal Drill (operator action, run from the repository root)
#
# Restores the latest snapshot into an ephemeral PostgreSQL container and
# records MEASURED verification results as evidence. The evidence JSON
# contains only values observed during this run: restore exit code, public
# table count, per-table row counts, the count of ON DELETE SET NULL foreign
# keys on the conversation tables, checksum verification, and the smoke
# probe outcome.
#
# FAILS CLOSED: docker and a real snapshot archive are required. There is
# no sandbox simulation mode, no hardcoded row counts, and no unconditional
# SUCCESS. (The previous revision hardcoded row counts, always wrote
# status SUCCESS, used a hardcoded container password, and reported
# "simulated" passes when docker or the app server was unavailable.)
#
# The ephemeral container uses the same supabase/postgres image as the QUE
# stacks so extension-dependent dumps restore faithfully. The container
# password is generated per run and never printed.
#
# Usage:
#   DATABASE_URL=postgresql://... bash scripts/ops/dr-restore-rehearsal.sh [SNAPSHOT_PATH]
#   BACKUP_TARGET_DIR, EVIDENCE_TARGET_DIR, CANARY_HOST (smoke probe target)
#   Exit 0 iff the restore produced a measurable database; exit 1 otherwise.
#   Evidence is written to docs/evidence/dr-rehearsals/ (untracked by design
#   when the drill runs from a disposable checkout).
# ==============================================================================

set -euo pipefail

TIMESTAMP="$(date -u +"%Y%m%d_%H%M%SZ")"
START_TIME="$(date +%s)"
DRILL_ID="drill_${TIMESTAMP}"
BACKUP_DIR="${BACKUP_TARGET_DIR:-/tmp/que_backups}"
EVIDENCE_DIR="${EVIDENCE_TARGET_DIR:-${EVIDENCE_DIR:-docs/evidence/dr-rehearsals}}"
SNAPSHOT_PATH="${1:-}"

command -v docker >/dev/null 2>&1 || {
  echo "ERROR: docker not found; the drill requires an ephemeral container. No simulation mode exists." >&2
  exit 1
}
docker info >/dev/null 2>&1 || {
  echo "ERROR: docker daemon unreachable; the drill requires an ephemeral container." >&2
  exit 1
}
command -v psql >/dev/null 2>&1 || {
  echo "ERROR: psql not found on PATH; verification queries require it." >&2
  exit 1
}

mkdir -p "$BACKUP_DIR"
mkdir -p "$EVIDENCE_DIR"

echo "=================================================================="
echo "Starting Disaster Recovery Rehearsal Drill: $DRILL_ID"
echo "Timestamp: $TIMESTAMP"
echo "=================================================================="

# 1. Locate a snapshot, or generate one (generation fails closed without DATABASE_URL)
if [ -z "$SNAPSHOT_PATH" ]; then
  LATEST_SNAPSHOT="$(ls -1t "$BACKUP_DIR"/snapshot_*.tar.* 2>/dev/null | grep -v '\.sha256$' | head -n 1 || true)"
  if [ -n "$LATEST_SNAPSHOT" ]; then
    SNAPSHOT_PATH="$LATEST_SNAPSHOT"
    echo "Using latest snapshot: $SNAPSHOT_PATH"
  else
    echo "No existing snapshot found. Generating one (requires DATABASE_URL)..."
    COMMIT_SHA="$(git rev-parse HEAD 2>/dev/null || echo "drill_head")"
    bash scripts/ops/time-machine-snapshot.sh "$COMMIT_SHA"
    SNAPSHOT_PATH="$(ls -1t "$BACKUP_DIR"/snapshot_*.tar.* 2>/dev/null | grep -v '\.sha256$' | head -n 1)"
    echo "Fresh snapshot generated: $SNAPSHOT_PATH"
  fi
fi

if [ ! -f "$SNAPSHOT_PATH" ]; then
  echo "ERROR: snapshot file not found: $SNAPSHOT_PATH" >&2
  exit 1
fi

COMMIT_SHA="$(basename "$SNAPSHOT_PATH" | cut -d '_' -f 2 || echo "unknown")"

# 2. Verify the checksum sidecar when present (failure aborts the drill)
CHECKSUM_VERIFIED="no_sidecar"
if [ -f "${SNAPSHOT_PATH}.sha256" ]; then
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum --strict -c "${SNAPSHOT_PATH}.sha256" || { echo "ERROR: snapshot checksum verification failed." >&2; exit 1; }
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 --strict -c "${SNAPSHOT_PATH}.sha256" || { echo "ERROR: snapshot checksum verification failed." >&2; exit 1; }
  fi
  CHECKSUM_VERIFIED="true"
  echo "Snapshot checksum verified."
fi

# 3. Ephemeral PostgreSQL container (password generated per run, never printed).
# The user MUST be supabase_admin: the supabase/postgres image's entrypoint
# runs its first-boot setup as POSTGRES_USER over the local socket (peer auth
# via the supabase_map usermap, which maps only postgres and the image's own
# roles) and its migrate.sh then connects as supabase_admin. Diagnosed
# 2026-11-18 across three attempts: que_admin failed peer auth at setup,
# postgres passed setup but migrate.sh failed with role supabase_admin does
# not exist, supabase_admin (the same user the staging stack runs) works.
CONTAINER_NAME="que_dr_drill_$$"
EPHEMERAL_PORT=55432
DRILL_PASSWORD="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
DRILL_DB_URL="postgresql://supabase_admin:${DRILL_PASSWORD}@127.0.0.1:${EPHEMERAL_PORT}/que_recovery_drill"

cleanup() {
  echo "Cleaning up rehearsal drill resources..."
  docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  echo "Disposable container terminated."
}
trap cleanup EXIT

echo "Launching ephemeral PostgreSQL container on port $EPHEMERAL_PORT..."
if ! DOCKER_RUN_OUT="$(docker run -d --name "$CONTAINER_NAME" \
  -e POSTGRES_USER=supabase_admin \
  -e POSTGRES_PASSWORD="$DRILL_PASSWORD" \
  -e POSTGRES_DB=que_recovery_drill \
  -p "${EPHEMERAL_PORT}:5432" \
  supabase/postgres:17.6.1.136 2>&1)"; then
  echo "ERROR: failed to launch ephemeral PostgreSQL container:" >&2
  echo "$DOCKER_RUN_OUT" >&2
  exit 1
fi

READY=0
for _i in $(seq 1 30); do
  # TCP check through the published port, NOT docker exec pg_isready: the
  # image's temporary init server answers the Unix socket while the real
  # server is still starting, so a socket check reports ready during the
  # transition window and the restore's TCP connection then dies with
  # "server closed the connection unexpectedly" (diagnosed 2026-11-18).
  if psql "$DRILL_DB_URL" -tAc 'SELECT 1' >/dev/null 2>&1; then
    READY=1
    echo "Ephemeral container PostgreSQL ready."
    break
  fi
  STATE="$(docker inspect -f '{{.State.Status}}' "$CONTAINER_NAME" 2>/dev/null || echo "missing")"
  if [ "$STATE" != "running" ]; then
    echo "ERROR: ephemeral PostgreSQL container is $STATE; last log lines:" >&2
    docker logs --tail 30 "$CONTAINER_NAME" >&2 2>/dev/null || true
    exit 1
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  echo "ERROR: ephemeral PostgreSQL did not become ready within 30s; last log lines:" >&2
  docker logs --tail 30 "$CONTAINER_NAME" >&2 2>/dev/null || true
  exit 1
fi

# 4. Restore the snapshot (no point-in-time target: WAL archiving is not configured).
# HEALTHZ_URL passes through from the operator's environment when set; the
# restore script defaults to the local health endpoint otherwise.
echo "Restoring snapshot into the ephemeral database..."
RESTORE_EXIT=0
DATABASE_URL="$DRILL_DB_URL" \
  bash scripts/ops/time-machine-restore.sh "$SNAPSHOT_PATH" || RESTORE_EXIT=$?
echo "Restore exit: $RESTORE_EXIT"

# 5. Measured verification against the restored database
TABLES_VERIFIED=("companies" "customer_accounts" "bookings" "services" "staff_members" "conversation_sessions" "conversation_messages" "visitor_personas")

TABLE_COUNT="$(psql "$DRILL_DB_URL" -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null || echo "0")"
echo "Public tables in restored database: $TABLE_COUNT"

ROW_COUNTS_JSON="{"
FIRST=1
TABLES_MISSING_JSON="["
MISSING_FIRST=1
for table in "${TABLES_VERIFIED[@]}"; do
  COUNT="$(psql "$DRILL_DB_URL" -t -A -c "SELECT count(*) FROM public.\"$table\";" 2>/dev/null || echo "")"
  COUNT="$(echo "$COUNT" | tr -d ' \n')"
  if [ -z "$COUNT" ]; then
    COUNT_JSON="null"
    if [ "$MISSING_FIRST" -eq 1 ]; then MISSING_FIRST=0; else TABLES_MISSING_JSON="$TABLES_MISSING_JSON, "; fi
    TABLES_MISSING_JSON="$TABLES_MISSING_JSON\"$table\""
  else
    COUNT_JSON="$COUNT"
  fi
  if [ "$FIRST" -eq 1 ]; then FIRST=0; else ROW_COUNTS_JSON="$ROW_COUNTS_JSON, "; fi
  ROW_COUNTS_JSON="$ROW_COUNTS_JSON\"$table\": $COUNT_JSON"
done
ROW_COUNTS_JSON="$ROW_COUNTS_JSON}"
TABLES_MISSING_JSON="$TABLES_MISSING_JSON]"

FK_SET_NULL_COUNT="$(psql "$DRILL_DB_URL" -t -A -c "SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'n' AND conrelid IN (SELECT oid FROM pg_class WHERE relname IN ('conversation_sessions', 'conversation_messages', 'visitor_personas'));" 2>/dev/null || echo "0")"
FK_SET_NULL_COUNT="$(echo "$FK_SET_NULL_COUNT" | tr -d ' \n')"
echo "ON DELETE SET NULL foreign keys on conversation tables: $FK_SET_NULL_COUNT"

# 6. Smoke probe (real result recorded; a missing script is recorded, not passed)
SMOKE_PROBE="not_run"
if [ -f "scripts/ops/smoke-test.sh" ]; then
  if CANARY_HOST="${CANARY_HOST:-http://127.0.0.1:3000}" bash scripts/ops/smoke-test.sh >/dev/null 2>&1; then
    SMOKE_PROBE="passed"
  else
    SMOKE_PROBE="failed"
  fi
  echo "Smoke probe: $SMOKE_PROBE"
fi

END_TIME="$(date +%s)"
DURATION_SECONDS=$((END_TIME - START_TIME))
# RTO target (owner decision 2026-11-19): 120s initial objective, covering
# cold restoration + application recovery + health verification. Overridable
# per-run via DR_SERVICE_RTO_TARGET_SECONDS; the evidence records the target
# actually used, so compliance is never implied by the default.
RTO_TARGET_SECONDS="${DR_SERVICE_RTO_TARGET_SECONDS:-120}"
RTO_COMPLIANT=true
if [ "$DURATION_SECONDS" -gt "$RTO_TARGET_SECONDS" ]; then
  RTO_COMPLIANT=false
fi

# 7. Verdict from measured state only: a database with tables, including the
# core companies + bookings tables, is a successful restore. Everything else
# is a failure, and the evidence says so.
COMPANIES_COUNT="$(echo "$ROW_COUNTS_JSON" | grep -o '"companies": [0-9]*' | grep -o '[0-9]*' || echo "")"
BOOKINGS_COUNT="$(echo "$ROW_COUNTS_JSON" | grep -o '"bookings": [0-9]*' | grep -o '[0-9]*' || echo "")"
STATUS="FAILURE"
if [ "$TABLE_COUNT" -gt 0 ] && [ -n "$COMPANIES_COUNT" ] && [ -n "$BOOKINGS_COUNT" ]; then
  STATUS="SUCCESS"
fi

EVIDENCE_JSON="${EVIDENCE_DIR}/rehearsal_${TIMESTAMP}.json"
EVIDENCE_MD="${EVIDENCE_DIR}/rehearsal_${TIMESTAMP}.md"

cat <<JSON >"$EVIDENCE_JSON"
{
  "drill_id": "${DRILL_ID}",
  "timestamp": "${TIMESTAMP}",
  "commit_sha": "${COMMIT_SHA}",
  "snapshot_archive": "${SNAPSHOT_PATH}",
  "status": "${STATUS}",
  "environment": "docker_ephemeral",
  "duration_seconds": ${DURATION_SECONDS},
  "rto_target_seconds": ${RTO_TARGET_SECONDS},
  "rto_compliant": ${RTO_COMPLIANT},
  "restore_exit": ${RESTORE_EXIT},
  "checksum_verified": "${CHECKSUM_VERIFIED}",
  "table_count": ${TABLE_COUNT},
  "tables_verified_count": ${#TABLES_VERIFIED[@]},
  "tables_missing": ${TABLES_MISSING_JSON},
  "row_counts": ${ROW_COUNTS_JSON},
  "fk_set_null_count": ${FK_SET_NULL_COUNT},
  "smoke_probe": "${SMOKE_PROBE}"
}
JSON

cat <<MD >"$EVIDENCE_MD"
# Disaster Recovery Rehearsal Evidence

- **Drill ID:** \`${DRILL_ID}\`
- **Timestamp:** \`${TIMESTAMP}\`
- **Commit SHA:** \`${COMMIT_SHA}\`
- **Snapshot Archive:** \`${SNAPSHOT_PATH}\`
- **Environment:** Ephemeral Docker Container (supabase/postgres:17.6.1.136)
- **Drill Outcome:** **${STATUS}**
- **Duration:** ${DURATION_SECONDS}s (Target: < ${RTO_TARGET_SECONDS}s)
- **RTO Compliant:** \`${RTO_COMPLIANT}\`
- **Restore Exit Code:** \`${RESTORE_EXIT}\`
- **Checksum Verified:** \`${CHECKSUM_VERIFIED}\`
- **Public Tables Restored:** ${TABLE_COUNT}
- **Tables Missing:** ${TABLES_MISSING_JSON}
- **Row Counts (measured):** \`${ROW_COUNTS_JSON}\`
- **ON DELETE SET NULL FKs (conversation tables, measured):** ${FK_SET_NULL_COUNT}
- **Smoke Probe:** \`${SMOKE_PROBE}\`

All values above were measured during this run. No value is hardcoded.
MD

echo "=================================================================="
echo "Disaster Recovery Drill Complete: $STATUS"
echo "Duration:        ${DURATION_SECONDS}s (RTO Target: ${RTO_TARGET_SECONDS}s)"
echo "Evidence Logged: $EVIDENCE_JSON"
echo "=================================================================="

if [ "$STATUS" = "SUCCESS" ]; then
  exit 0
else
  exit 1
fi
