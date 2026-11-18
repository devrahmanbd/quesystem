#!/usr/bin/env bash
# ==============================================================================
# Disaster Recovery Rehearsal Drill (operator action, run from the repository root)
#
# Restores the latest snapshot into an ephemeral PostgreSQL container and
# records MEASURED verification results as evidence. The evidence JSON
# contains only values observed during this run: restore exit code, public
# table count, per-table row counts, the count of ON DELETE SET NULL foreign
# keys on the conversation tables, and checksum verification. No HTTP smoke
# probe runs: nothing serves HTTP from the ephemeral database, so the
# evidence records smoke_probe as not_applicable rather than probing an
# unrelated endpoint.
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
#   BACKUP_TARGET_DIR, EVIDENCE_TARGET_DIR
#   Exit 0 iff the restore produced a measurable database; exit 1 otherwise.
#   Evidence is written to docs/evidence/dr-rehearsals/ (untracked by design
#   when the drill runs from a disposable checkout).
# ==============================================================================

set -euo pipefail

TIMESTAMP="$(date -u +"%Y%m%d_%H%M%SZ")"
START_TIME="$(date +%s)"
DRILL_ID="drill_${TIMESTAMP}"
BACKUP_DIR="${BACKUP_TARGET_DIR:-/tmp/que_backups}"
EVIDENCE_DIR="${EVIDENCE_TARGET_DIR:-docs/evidence/dr-rehearsals}"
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

SNAPSHOT_BASENAME="$(basename "$SNAPSHOT_PATH")"
if [[ "$SNAPSHOT_BASENAME" =~ ^snapshot_([^_]+)_([0-9]{8}_[0-9]{6}Z)\.tar\.(zst|gz|xz|bz2)$ ]]; then
  COMMIT_SHA="${BASH_REMATCH[1]}"
else
  COMMIT_SHA="unknown"
fi

# 2. Verify the checksum sidecar when present (failure aborts the drill)
CHECKSUM_VERIFIED="no_sidecar"
if [ -f "${SNAPSHOT_PATH}.sha256" ]; then
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum --strict -c "${SNAPSHOT_PATH}.sha256" || { echo "ERROR: snapshot checksum verification failed." >&2; exit 1; }
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 --strict -c "${SNAPSHOT_PATH}.sha256" || { echo "ERROR: snapshot checksum verification failed." >&2; exit 1; }
  else
    echo "ERROR: no SHA-256 tool (sha256sum/shasum) found; refusing to claim a verified checksum." >&2
    exit 1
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
DRILL_DB_NAME="que_recovery_drill"
DRILL_PASSWORD="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"

cleanup() {
  echo "Cleaning up rehearsal drill resources..."
  docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  echo "Disposable container terminated."
}
trap cleanup EXIT

echo "Launching ephemeral PostgreSQL container (docker-assigned port)..."
if ! DOCKER_RUN_OUT="$(docker run -d --name "$CONTAINER_NAME" \
  -e POSTGRES_USER=supabase_admin \
  -e POSTGRES_PASSWORD="$DRILL_PASSWORD" \
  -e POSTGRES_DB="$DRILL_DB_NAME" \
  -P \
  supabase/postgres:17.6.1.136 2>&1)"; then
  echo "ERROR: failed to launch ephemeral PostgreSQL container:" >&2
  echo "$DOCKER_RUN_OUT" >&2
  exit 1
fi
# Docker assigns the host port (-P): concurrent drills cannot collide on
# a fixed port. Read it back; fail closed when it cannot be determined.
EPHEMERAL_PORT="$(docker port "$CONTAINER_NAME" 5432 2>/dev/null | sed 's/.*://' | head -n 1)"
if [ -z "$EPHEMERAL_PORT" ]; then
  echo "ERROR: could not determine the ephemeral container's published port." >&2
  exit 1
fi
DRILL_DB_URL="postgresql://supabase_admin:${DRILL_PASSWORD}@127.0.0.1:${EPHEMERAL_PORT}/${DRILL_DB_NAME}"
echo "Ephemeral PostgreSQL container on port $EPHEMERAL_PORT."

# Query helper: password via PGPASSWORD (command-scoped), never on argv.
drill_psql() {
  PGPASSWORD="$DRILL_PASSWORD" psql -h 127.0.0.1 -p "$EPHEMERAL_PORT" -U supabase_admin -d "$DRILL_DB_NAME" "$@"
}

READY=0
for _i in $(seq 1 30); do
  # TCP check through the published port, NOT docker exec pg_isready: the
  # image's temporary init server answers the Unix socket while the real
  # server is still starting, so a socket check reports ready during the
  # transition window and the restore's TCP connection then dies with
  # "server closed the connection unexpectedly" (diagnosed 2026-11-18).
  if drill_psql -tAc 'SELECT 1' >/dev/null 2>&1; then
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
# RESTORE_CONFIRM_TARGET names the ephemeral database: the restore script
# refuses destructive restores without an explicit target confirmation.
# HEALTHZ_URL passes through from the operator's environment when set; the
# restore script probes nothing by default.
echo "Restoring snapshot into the ephemeral database..."
RESTORE_EXIT=0
DATABASE_URL="$DRILL_DB_URL" RESTORE_CONFIRM_TARGET="$DRILL_DB_NAME" \
  bash scripts/ops/time-machine-restore.sh "$SNAPSHOT_PATH" || RESTORE_EXIT=$?
echo "Restore exit: $RESTORE_EXIT"

# 5. Measured verification against the restored database. Query failures
# are recorded as null, never as 0: a failed read is not an empty table.
# Absent tables and unverifiable tables are recorded separately.
TABLES_VERIFIED=("companies" "customer_accounts" "bookings" "services" "staff_members" "conversation_sessions" "conversation_messages" "visitor_personas")

if TABLE_COUNT_RAW="$(drill_psql -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null)"; then
  TABLE_COUNT="$(echo "$TABLE_COUNT_RAW" | tr -d ' \n')"
  TABLE_COUNT_JSON="$TABLE_COUNT"
  TABLE_COUNT_OK=true
else
  TABLE_COUNT="unknown"
  TABLE_COUNT_JSON="null"
  TABLE_COUNT_OK=false
fi
echo "Public tables in restored database: $TABLE_COUNT"

# Which of the verified tables exist? One query, so an absent table and a
# failed count query are never conflated.
EXISTING_TABLES="$(drill_psql -t -A -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('companies','customer_accounts','bookings','services','staff_members','conversation_sessions','conversation_messages','visitor_personas');" 2>/dev/null || echo "__QUERY_FAILED__")"

ROW_COUNTS_JSON="{"
FIRST=1
TABLES_MISSING_JSON="["
MISSING_FIRST=1
MISSING_COUNT=0
TABLES_UNVERIFIED_JSON="["
UNVERIFIED_FIRST=1
UNVERIFIED_COUNT=0
ALL_COUNTS_NUMERIC=true
for table in "${TABLES_VERIFIED[@]}"; do
  COUNT_JSON="null"
  if [ "$EXISTING_TABLES" = "__QUERY_FAILED__" ]; then
    ALL_COUNTS_NUMERIC=false
    if [ "$UNVERIFIED_FIRST" -eq 1 ]; then UNVERIFIED_FIRST=0; else TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON, "; fi
    TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON\"$table\""
    UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
  elif ! echo "$EXISTING_TABLES" | grep -qx "$table"; then
    ALL_COUNTS_NUMERIC=false
    if [ "$MISSING_FIRST" -eq 1 ]; then MISSING_FIRST=0; else TABLES_MISSING_JSON="$TABLES_MISSING_JSON, "; fi
    TABLES_MISSING_JSON="$TABLES_MISSING_JSON\"$table\""
    MISSING_COUNT=$((MISSING_COUNT + 1))
  elif COUNT="$(drill_psql -t -A -c "SELECT count(*) FROM public.\"$table\";" 2>/dev/null)"; then
    COUNT="$(echo "$COUNT" | tr -d ' \n')"
    if [ -n "$COUNT" ]; then
      COUNT_JSON="$COUNT"
    else
      ALL_COUNTS_NUMERIC=false
      if [ "$UNVERIFIED_FIRST" -eq 1 ]; then UNVERIFIED_FIRST=0; else TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON, "; fi
      TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON\"$table\""
      UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
    fi
  else
    ALL_COUNTS_NUMERIC=false
    if [ "$UNVERIFIED_FIRST" -eq 1 ]; then UNVERIFIED_FIRST=0; else TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON, "; fi
    TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON\"$table\""
    UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
  fi
  if [ "$FIRST" -eq 1 ]; then FIRST=0; else ROW_COUNTS_JSON="$ROW_COUNTS_JSON, "; fi
  ROW_COUNTS_JSON="$ROW_COUNTS_JSON\"$table\": $COUNT_JSON"
done
ROW_COUNTS_JSON="$ROW_COUNTS_JSON}"
TABLES_MISSING_JSON="$TABLES_MISSING_JSON]"
TABLES_UNVERIFIED_JSON="$TABLES_UNVERIFIED_JSON]"

if FK_RAW="$(drill_psql -t -A -c "SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'n' AND conrelid IN (SELECT oid FROM pg_class WHERE relname IN ('conversation_sessions', 'conversation_messages', 'visitor_personas'));" 2>/dev/null)"; then
  FK_SET_NULL_COUNT="$(echo "$FK_RAW" | tr -d ' \n')"
  FK_SET_NULL_COUNT_JSON="$FK_SET_NULL_COUNT"
else
  FK_SET_NULL_COUNT="unknown"
  FK_SET_NULL_COUNT_JSON="null"
fi
echo "ON DELETE SET NULL foreign keys on conversation tables: $FK_SET_NULL_COUNT"

# 6. No HTTP smoke probe: nothing serves HTTP from the ephemeral database,
# so probing CANARY_HOST would test an unrelated endpoint (or nothing).
# The verification queries in section 5 ARE the database probe. The
# evidence records this honestly instead of a meaningless pass/fail.
SMOKE_PROBE="not_applicable"
echo "Smoke probe: $SMOKE_PROBE (no app serves from the ephemeral database)"

END_TIME="$(date +%s)"
DURATION_SECONDS=$((END_TIME - START_TIME))
RTO_TARGET_SECONDS=300
RTO_COMPLIANT=true
if [ "$DURATION_SECONDS" -gt "$RTO_TARGET_SECONDS" ]; then
  RTO_COMPLIANT=false
fi

# 7. Verdict from measured state only. SUCCESS requires the restore command
# to have exited 0, a measured table count above 0, every verified table
# present with a numeric row count, no unverifiable table, and a verified
# checksum. RTO compliance is reported separately and never changes the
# verdict: a slow restore is a breach to report, not a failed restore.
STATUS="FAILURE"
if [ "$RESTORE_EXIT" -eq 0 ] && [ "$TABLE_COUNT_OK" = true ] && [ "$TABLE_COUNT" -gt 0 ] && [ "$MISSING_COUNT" -eq 0 ] && [ "$UNVERIFIED_COUNT" -eq 0 ] && [ "$ALL_COUNTS_NUMERIC" = true ] && [ "$CHECKSUM_VERIFIED" = "true" ]; then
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
  "table_count": ${TABLE_COUNT_JSON},
  "tables_verified_count": ${#TABLES_VERIFIED[@]},
  "tables_missing": ${TABLES_MISSING_JSON},
  "tables_unverified": ${TABLES_UNVERIFIED_JSON},
  "row_counts": ${ROW_COUNTS_JSON},
  "fk_set_null_count": ${FK_SET_NULL_COUNT_JSON},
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
- **Tables Unverified:** ${TABLES_UNVERIFIED_JSON}
- **Row Counts (measured):** \`${ROW_COUNTS_JSON}\`
- **ON DELETE SET NULL FKs (conversation tables, measured):** ${FK_SET_NULL_COUNT}
- **Smoke Probe:** \`${SMOKE_PROBE}\`

All values above were measured during this run. No value is hardcoded.
MD

# Evidence self-check: the drill must not exit 0 having written evidence
# no parser can read. Validate when a JSON tool is available.
if command -v python3 >/dev/null 2>&1; then
  python3 -m json.tool "$EVIDENCE_JSON" >/dev/null || { echo "ERROR: drill evidence JSON is invalid; failing the drill." >&2; exit 1; }
elif command -v jq >/dev/null 2>&1; then
  jq -e . "$EVIDENCE_JSON" >/dev/null || { echo "ERROR: drill evidence JSON is invalid; failing the drill." >&2; exit 1; }
fi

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
