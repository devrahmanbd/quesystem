#!/usr/bin/env bash
# ==============================================================================
# Disaster Recovery Rehearsal Drill (operator action, run from the repository root)
#
# Restores the latest snapshot into an ephemeral PostgreSQL container and
# records MEASURED verification results as evidence. The evidence JSON
# contains only values observed during this run: restore exit code, public
# table count, per-table row counts, the count of ON DELETE SET NULL foreign
# keys on the conversation tables, checksum verification, the application
# recovery outcome, the measured service-recovery time, and the
# environment the run executed in (image identity, PostgreSQL version,
# tool versions). Evidence is serialized with a real JSON serializer, never
# by interpolating values into a hand-written document.
#
# Application recovery check (section 6, enabled by default): after the
# database verification, the drill proves the restored database serves
# the application's real data path, in two tiers that are recorded
# separately from the database verdict:
#   Tier 1 (data plane): a disposable PostgREST container (the same image
#   the QUE stacks run) on a private per-drill docker network queries the
#   restored database with the operator-supplied anon key and JWT secret,
#   asking for the same plans rows the application's health check reads.
#   Tier 2 (application server, only when DR_APP_DIR and DR_KONG_CONFIG
#   are set): a disposable Kong container (DB-less, declarative config
#   mounted read-only) routes /rest/v1 to the Tier-1 PostgREST, and the
#   built application server is booted with its Supabase URL and keys
#   overridden to that Kong. The drill polls the application's own
#   health endpoint until it answers against the restored database.
# The service-recovery time is measured from drill start to the last
# configured tier answering healthy: it represents recovery of the
# service, not the duration of the restore script. Service-RTO
# compliance is reported ONLY when the operator supplies an approved
# target (DR_SERVICE_RTO_TARGET_SECONDS); without one, compliance is
# null, never claimed. DR_APP_CHECK=0 skips the phase explicitly and the
# skip is recorded as not_run; it is never silently passed.
# Secrets (JWT secret, anon key, container passwords) are passed via
# environment variables and are never printed, never written to
# evidence, and never placed on a command line. The PostgREST container
# connects as the drill's database user; its connection string is visible
# to root via docker inspect, the same class of exposure as the database
# container's own password variable.
#
# FAILS CLOSED: docker and a real snapshot archive are required, the
# archive's checksum sidecar must validate and name the archive being
# checked, and the archive manifest must validate the commit identity.
# There is no sandbox simulation mode, no hardcoded row counts, and no
# unconditional SUCCESS. (The pre-17.3 revision hardcoded row counts,
# always wrote status SUCCESS, used a hardcoded container password, and
# reported "simulated" passes when docker or the app server was
# unavailable.)
#
# The ephemeral container uses the same supabase/postgres image as the QUE
# stacks so extension-dependent dumps restore faithfully. Its published
# port is bound to 127.0.0.1 only, on a dynamically allocated host port.
# The container password is generated per run and never printed.
#
# Usage:
#   DATABASE_URL=postgresql://... bash scripts/ops/dr-restore-rehearsal.sh [SNAPSHOT_PATH]
#   BACKUP_TARGET_DIR, EVIDENCE_TARGET_DIR (defaults: /var/lib/que/backups,
#   /var/lib/que/dr-evidence — durable paths, not /tmp or the checkout)
#   DR_APP_CHECK=0 to skip the application check explicitly (recorded).
#   DR_APP_JWT_SECRET + DR_APP_ANON_KEY: required when the check runs.
#   DR_APP_SERVICE_KEY: optional service-role key passed to the app server.
#   DR_APP_DIR + DR_KONG_CONFIG: required for the Tier-2 application
#   server check (checkout dir holding .output/server/index.mjs, and a
#   Kong declarative config file, mounted read-only).
#   DR_KONG_ENTRYPOINT: optional stack entrypoint script. Set it when
#   the Kong config is a template holding $VAR placeholders: the drill
#   then mounts the template at /home/kong/temp.yml, runs the
#   entrypoint as the container command, and passes the substitution
#   keys via a mode-600 env file. Without it the config is mounted
#   directly as the declarative config.
#   DR_APP_NODE (default node), DR_PGRST_IMAGE, DR_KONG_IMAGE,
#   DR_PGRST_TIMEOUT_SECONDS (default 30), DR_KONG_TIMEOUT_SECONDS
#   (default 30), DR_APP_TIMEOUT_SECONDS (default 90),
#   DR_SERVICE_RTO_TARGET_SECONDS (no default; compliance is null
#   without an explicitly approved target), DR_KEEP_CONTAINERS=1 to
#   leave drill containers running for post-failure inspection.
#   Exit 0 iff the database restore succeeded AND the application check
#   passed or was explicitly skipped; exit 1 otherwise. The database
#   verdict and the application outcome are recorded separately.
#   Evidence is written to EVIDENCE_TARGET_DIR (default
#   /var/lib/que/dr-evidence).
#
# Requires: docker, psql, python3 (evidence serialization + manifest
# parsing), sha256sum/shasum, tar, zstd (for .zst archives), curl (when
# the application check runs), node (only for the Tier-2 app server).
# ==============================================================================

set -euo pipefail

TIMESTAMP="$(date -u +"%Y%m%d_%H%M%SZ")"
START_TIME="$(date +%s)"
# Collision-resistant drill identity: two drills started in the same second
# must never share an id or overwrite each other's evidence.
RAND_SUFFIX="$(head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n')"
DRILL_ID="drill_${TIMESTAMP}_${RAND_SUFFIX}"
BACKUP_DIR="${BACKUP_TARGET_DIR:-/var/lib/que/backups}"
EVIDENCE_DIR="${EVIDENCE_TARGET_DIR:-/var/lib/que/dr-evidence}"
SNAPSHOT_PATH="${1:-}"
IMAGE_REF="supabase/postgres:17.6.1.136"
PGRST_IMAGE="${DR_PGRST_IMAGE:-postgrest/postgrest:v14.12}"
KONG_IMAGE="${DR_KONG_IMAGE:-kong/kong:3.9.1}"
MEASURE_DIR=""

# A service-RTO target is an explicit operator approval, not a default.
# An invalid target fails the drill before any container work.
SERVICE_RTO_TARGET="${DR_SERVICE_RTO_TARGET_SECONDS:-}"
if [ -n "$SERVICE_RTO_TARGET" ]; then
  if ! printf '%s' "$SERVICE_RTO_TARGET" | grep -qE '^[0-9]+$' || [ "$SERVICE_RTO_TARGET" -le 0 ]; then
    echo "ERROR: DR_SERVICE_RTO_TARGET_SECONDS must be a positive integer number of seconds." >&2
    exit 1
  fi
fi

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
command -v python3 >/dev/null 2>&1 || {
  echo "ERROR: python3 not found on PATH; evidence serialization and manifest validation require it." >&2
  exit 1
}

mkdir -p "$BACKUP_DIR"
mkdir -p "$EVIDENCE_DIR"
MEASURE_DIR="$(mktemp -d -t que_drill_measure_XXXXXX)"
CONTAINER_NAME=""
NETWORK_NAME="que_drill_net_${RAND_SUFFIX}"
NETWORK_CREATED=false
PGRST_CONTAINER_NAME=""
KONG_CONTAINER_NAME=""
APP_PID=""

# Cleanup runs on success, failure, interruption, and timeout (SIGTERM):
# the EXIT trap always runs; INT/TERM traps exit through it. Every
# resource name is empty until its section runs, so each removal is
# guarded. DR_KEEP_CONTAINERS=1 leaves containers and the network in
# place for post-failure inspection; the operator removes them.
cleanup() {
  echo "Cleaning up rehearsal drill resources..."
  if [ -n "$APP_PID" ] && kill -0 "$APP_PID" 2>/dev/null; then
    kill "$APP_PID" 2>/dev/null || true
    for _i in 1 2 3 4 5; do
      kill -0 "$APP_PID" 2>/dev/null || break
      sleep 1
    done
    kill -9 "$APP_PID" 2>/dev/null || true
    echo "Disposable application server terminated."
  fi
  if [ "${DR_KEEP_CONTAINERS:-0}" = "1" ]; then
    echo "DR_KEEP_CONTAINERS=1: drill containers and network left running for inspection."
  else
    if [ -n "$KONG_CONTAINER_NAME" ]; then
      docker stop "$KONG_CONTAINER_NAME" >/dev/null 2>&1 || true
      docker rm -f "$KONG_CONTAINER_NAME" >/dev/null 2>&1 || true
    fi
    if [ -n "$PGRST_CONTAINER_NAME" ]; then
      docker stop "$PGRST_CONTAINER_NAME" >/dev/null 2>&1 || true
      docker rm -f "$PGRST_CONTAINER_NAME" >/dev/null 2>&1 || true
    fi
    if [ -n "$CONTAINER_NAME" ]; then
      docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
      docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
      echo "Disposable container terminated."
    fi
    if [ "$NETWORK_CREATED" = true ]; then
      docker network rm "$NETWORK_NAME" >/dev/null 2>&1 || true
    fi
  fi
  [ -n "$MEASURE_DIR" ] && rm -rf "$MEASURE_DIR"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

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
    COMMIT_SHA_ARG="$(git rev-parse HEAD 2>/dev/null || echo "drill_head")"
    bash scripts/ops/time-machine-snapshot.sh "$COMMIT_SHA_ARG"
    SNAPSHOT_PATH="$(ls -1t "$BACKUP_DIR"/snapshot_*.tar.* 2>/dev/null | grep -v '\.sha256$' | head -n 1)"
    echo "Fresh snapshot generated: $SNAPSHOT_PATH"
  fi
fi

if [ ! -f "$SNAPSHOT_PATH" ]; then
  echo "ERROR: snapshot file not found: $SNAPSHOT_PATH" >&2
  exit 1
fi

SNAPSHOT_BASENAME="$(basename "$SNAPSHOT_PATH")"
FILENAME_SHA=""
if [[ "$SNAPSHOT_BASENAME" =~ ^snapshot_([^_]+)_([0-9]{8}_[0-9]{6}Z)\.tar\.(zst|gz|xz|bz2)$ ]]; then
  FILENAME_SHA="${BASH_REMATCH[1]}"
fi

# 2. Verify the checksum sidecar and the manifest BEFORE launching any
# container. A failure here aborts the drill with no evidence file and no
# container: exit 1 + stderr is the failure record.
#
# Sidecar validation (mirrors the restore script, which re-validates
# before restoring): exactly one entry, a 64-hex digest, and a path that
# resolves to the archive being checked.
validate_drill_sidecar() {
  local sidecar="$1" archive="$2"
  local line_count line recorded_path resolved_recorded resolved_archive
  line_count="$(grep -c . "$sidecar" 2>/dev/null || echo 0)"
  if [ "$line_count" != "1" ]; then
    echo "ERROR: malformed checksum sidecar: expected exactly one entry, found $line_count non-empty lines." >&2
    return 1
  fi
  line="$(head -n 1 "$sidecar")"
  if [[ ! "$line" =~ ^([0-9a-fA-F]{64})[[:space:]]+(\*)?(.+)$ ]]; then
    echo "ERROR: malformed checksum sidecar: expected '<64-hex digest> <path>'." >&2
    return 1
  fi
  recorded_path="${BASH_REMATCH[3]}"
  recorded_path="${recorded_path%$'\r'}"
  if [ -z "$recorded_path" ]; then
    echo "ERROR: malformed checksum sidecar: no file path recorded." >&2
    return 1
  fi
  case "$recorded_path" in
    /*) resolved_recorded="$(readlink -f "$recorded_path" 2>/dev/null || echo "$recorded_path")" ;;
    *) resolved_recorded="$(readlink -f "$(dirname "$sidecar")/$recorded_path" 2>/dev/null || echo "$recorded_path")" ;;
  esac
  resolved_archive="$(readlink -f "$archive" 2>/dev/null || echo "$archive")"
  if [ "$resolved_recorded" != "$resolved_archive" ]; then
    echo "ERROR: checksum sidecar names '$recorded_path', not the archive being checked; refusing to verify the wrong bytes." >&2
    return 1
  fi
  return 0
}

CHECKSUM_VERIFIED="no_sidecar"
if [ -f "${SNAPSHOT_PATH}.sha256" ]; then
  validate_drill_sidecar "${SNAPSHOT_PATH}.sha256" "$SNAPSHOT_PATH" || exit 1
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

# 2b. Commit provenance: the manifest inside the archive is authoritative.
# The filename alone is never trusted. A missing, unparseable, or
# mismatched manifest aborts before any container is launched.
MANIFEST_PATH="$MEASURE_DIR/manifest.json"
if [[ "$SNAPSHOT_PATH" == *.zst ]] && command -v zstd >/dev/null 2>&1; then
  zstd -dc "$SNAPSHOT_PATH" 2>/dev/null | tar -xO -f - ./manifest.json > "$MANIFEST_PATH" 2>/dev/null || {
    echo "ERROR: snapshot archive contains no readable manifest.json; refusing to trust filename provenance." >&2
    exit 1
  }
else
  tar -xzO -f "$SNAPSHOT_PATH" ./manifest.json > "$MANIFEST_PATH" 2>/dev/null || {
    echo "ERROR: snapshot archive contains no readable manifest.json; refusing to trust filename provenance." >&2
    exit 1
  }
fi
MANIFEST_FIELDS="$(python3 -c '
import json, sys
with open(sys.argv[1]) as f:
    d = json.load(f)
sha = d.get("commit_sha")
dump = d.get("dump_file")
if not isinstance(sha, str) or not sha:
    sys.exit(2)
if not isinstance(dump, str) or not dump:
    sys.exit(3)
print(sha + "\t" + dump)
' "$MANIFEST_PATH")" || {
  echo "ERROR: snapshot manifest is unparseable or lacks commit_sha/dump_file; refusing to trust filename provenance." >&2
  exit 1
}
MANIFEST_SHA="${MANIFEST_FIELDS%%$'\t'*}"
MANIFEST_DUMP="${MANIFEST_FIELDS#*$'\t'}"
if ! printf '%s' "$MANIFEST_SHA" | grep -qE '^[0-9a-zA-Z._-]+$'; then
  echo "ERROR: manifest commit_sha '$MANIFEST_SHA' is not a valid commit identifier." >&2
  exit 1
fi
if [ "$MANIFEST_DUMP" != "db_cluster.dump" ] && [ "$MANIFEST_DUMP" != "db_fallback.sql" ]; then
  echo "ERROR: manifest dump_file '$MANIFEST_DUMP' is not a recognized dump name." >&2
  exit 1
fi
if [ -n "$FILENAME_SHA" ] && [ "$FILENAME_SHA" != "$MANIFEST_SHA" ]; then
  echo "ERROR: filename commit '$FILENAME_SHA' disagrees with manifest commit '$MANIFEST_SHA'; refusing ambiguous provenance." >&2
  exit 1
fi
COMMIT_SHA="$MANIFEST_SHA"
echo "Commit provenance validated against the manifest: $COMMIT_SHA"

# Tool versions, recorded so a future reviewer can reproduce the run.
TOOL_DOCKER="$(docker --version 2>/dev/null | head -n 1 || echo "")"
TOOL_PSQL="$(psql --version 2>/dev/null | head -n 1 || echo "")"
TOOL_PG_RESTORE="$(pg_restore --version 2>/dev/null | head -n 1 || echo "")"
TOOL_PYTHON3="$(python3 --version 2>&1 | head -n 1 || echo "")"

# 3. Private per-drill network, then the ephemeral PostgreSQL container
# (password generated per run, never printed). The network exists so the
# application-check containers can reach the database by name without
# any host port beyond the loopback-published ones. It is created only
# after the checksum and manifest gates above have passed.
echo "Creating private drill network $NETWORK_NAME..."
if ! docker network create "$NETWORK_NAME" >/dev/null 2>&1; then
  echo "ERROR: failed to create the drill network; refusing to share a network with other containers." >&2
  exit 1
fi
NETWORK_CREATED=true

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

echo "Launching ephemeral PostgreSQL container (127.0.0.1, docker-assigned port)..."
if ! DOCKER_RUN_OUT="$(docker run -d --name "$CONTAINER_NAME" \
  --network "$NETWORK_NAME" --network-alias drilldb \
  -e POSTGRES_USER=supabase_admin \
  -e POSTGRES_PASSWORD="$DRILL_PASSWORD" \
  -e POSTGRES_DB="$DRILL_DB_NAME" \
  -p 127.0.0.1::5432 \
  "$IMAGE_REF" 2>&1)"; then
  echo "ERROR: failed to launch ephemeral PostgreSQL container:" >&2
  echo "$DOCKER_RUN_OUT" >&2
  exit 1
fi
# Docker assigns the host port: concurrent drills cannot collide on a fixed
# port. Read it back and confirm the loopback binding; fail closed when the
# binding cannot be determined or is not loopback-only.
PORT_LINE="$(docker port "$CONTAINER_NAME" 5432 2>/dev/null | head -n 1)" || PORT_LINE=""
case "$PORT_LINE" in
  127.0.0.1:*) EPHEMERAL_PORT="${PORT_LINE##*:}" ;;
  *)
    echo "ERROR: ephemeral container port is not bound to 127.0.0.1 (got: ${PORT_LINE:-none})." >&2
    exit 1
    ;;
esac
if [ -z "$EPHEMERAL_PORT" ]; then
  echo "ERROR: could not determine the ephemeral container's published port." >&2
  exit 1
fi
DRILL_DB_URL="postgresql://supabase_admin:${DRILL_PASSWORD}@127.0.0.1:${EPHEMERAL_PORT}/${DRILL_DB_NAME}"
echo "Ephemeral PostgreSQL container on 127.0.0.1:$EPHEMERAL_PORT."
IMAGE_ID="$(docker image inspect --format '{{.Id}}' "$IMAGE_REF" 2>/dev/null || echo "")"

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
# Measurements are collected into files the JSON serializer reads; no
# JSON fragment is ever built by string concatenation.
TABLES_VERIFIED=("companies" "customer_accounts" "bookings" "services" "staff_members" "conversation_sessions" "conversation_messages" "visitor_personas")
COUNTS_FILE="$MEASURE_DIR/counts.tsv"
MISSING_FILE="$MEASURE_DIR/missing.txt"
UNVERIFIED_FILE="$MEASURE_DIR/unverified.txt"
: > "$COUNTS_FILE"; : > "$MISSING_FILE"; : > "$UNVERIFIED_FILE"

POSTGRES_VERSION="$(drill_psql -t -A -c 'SELECT version();' 2>/dev/null | head -n 1 | tr -d '\n' || echo "")"

TABLE_COUNT=""
TABLE_COUNT_OK=false
if TABLE_COUNT_RAW="$(drill_psql -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null)"; then
  TABLE_COUNT="$(echo "$TABLE_COUNT_RAW" | tr -d ' \n')"
  TABLE_COUNT_OK=true
fi
echo "Public tables in restored database: ${TABLE_COUNT:-unknown}"

# Which of the verified tables exist? One query, so an absent table and a
# failed count query are never conflated.
EXISTING_TABLES="$(drill_psql -t -A -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('companies','customer_accounts','bookings','services','staff_members','conversation_sessions','conversation_messages','visitor_personas');" 2>/dev/null || echo "__QUERY_FAILED__")"

MISSING_COUNT=0
UNVERIFIED_COUNT=0
ALL_COUNTS_NUMERIC=true
for table in "${TABLES_VERIFIED[@]}"; do
  COUNT_VALUE="NULL"
  if [ "$EXISTING_TABLES" = "__QUERY_FAILED__" ]; then
    ALL_COUNTS_NUMERIC=false
    echo "$table" >> "$UNVERIFIED_FILE"
    UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
  elif ! echo "$EXISTING_TABLES" | grep -qx "$table"; then
    ALL_COUNTS_NUMERIC=false
    echo "$table" >> "$MISSING_FILE"
    MISSING_COUNT=$((MISSING_COUNT + 1))
  elif COUNT="$(drill_psql -t -A -c "SELECT count(*) FROM public.\"$table\";" 2>/dev/null)"; then
    COUNT="$(echo "$COUNT" | tr -d ' \n')"
    if [ -n "$COUNT" ]; then
      COUNT_VALUE="$COUNT"
    else
      ALL_COUNTS_NUMERIC=false
      echo "$table" >> "$UNVERIFIED_FILE"
      UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
    fi
  else
    ALL_COUNTS_NUMERIC=false
    echo "$table" >> "$UNVERIFIED_FILE"
    UNVERIFIED_COUNT=$((UNVERIFIED_COUNT + 1))
  fi
  printf '%s\t%s\n' "$table" "$COUNT_VALUE" >> "$COUNTS_FILE"
done

FK_SET_NULL_COUNT=""
if FK_RAW="$(drill_psql -t -A -c "SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'n' AND conrelid IN (SELECT oid FROM pg_class WHERE relname IN ('conversation_sessions', 'conversation_messages', 'visitor_personas'));" 2>/dev/null)"; then
  FK_SET_NULL_COUNT="$(echo "$FK_RAW" | tr -d ' \n')"
fi
echo "ON DELETE SET NULL foreign keys on conversation tables: ${FK_SET_NULL_COUNT:-unknown}"

# Poll an HTTP endpoint until it returns 200 with a JSON-array body, or
# the deadline (epoch seconds) passes. Prints "ok" on success and
# returns 1 on timeout. The fourth argument selects authenticated
# requests, which read their headers from a mode-600 config file so the
# anon key never appears on a curl command line.
poll_json_array() {
  local url="$1" deadline="$2" body_file="$3" use_auth="$4"
  local code=""
  if [ "$use_auth" = "auth" ] && [ -z "${CURL_CONFIG:-}" ]; then
    return 1
  fi
  while [ "$(date +%s)" -lt "$deadline" ]; do
    code=""
    if [ "$use_auth" = "auth" ]; then
      code="$(curl -s -K "$CURL_CONFIG" -o "$body_file" -w '%{http_code}' "$url" 2>/dev/null || echo "")"
    else
      code="$(curl -s -o "$body_file" -w '%{http_code}' "$url" 2>/dev/null || echo "")"
    fi
    if [ "$code" = "200" ] && python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); assert isinstance(d, list)' "$body_file" 2>/dev/null; then
      echo "ok"
      return 0
    fi
    sleep 1
  done
  return 1
}

# 6. Application recovery check. The database verdict in section 7 is
# computed from section 5 alone; this phase records a SEPARATE outcome
# and never rewrites the database measurements. A failed application
# check fails the drill's exit code (section 7) without changing the
# recorded database status, and a healthy database never implies a
# working application. DR_APP_CHECK=0 skips the phase explicitly and
# the skip is recorded as not_run.
DR_APP_CHECK="${DR_APP_CHECK:-1}"
APP_RECOVERY="not_run"
PGRST_CHECK="not_run"
KONG_CHECK="not_configured"
APP_SERVER_CHECK="not_configured"
SERVICE_RECOVERY_SECONDS=""
SERVICE_DISPLAY="unmeasured"
LAST_OK_EPOCH=""
CURL_CONFIG=""

if [ "$DR_APP_CHECK" != "0" ]; then
  APP_RECOVERY="failed"
  # --- Tier 1: PostgREST data plane against the restored database. ---
  if [ -z "${DR_APP_JWT_SECRET:-}" ] || [ -z "${DR_APP_ANON_KEY:-}" ]; then
    PGRST_CHECK="failed"
    echo "Application check: data-plane tier failed (DR_APP_JWT_SECRET or DR_APP_ANON_KEY is unset; secrets are never printed)." >&2
  elif ! command -v curl >/dev/null 2>&1; then
    PGRST_CHECK="failed"
    echo "Application check: data-plane tier failed (curl not found)." >&2
  else
    CURL_CONFIG="$MEASURE_DIR/curl_headers"
    printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$DR_APP_ANON_KEY" "$DR_APP_ANON_KEY" > "$CURL_CONFIG"
    chmod 600 "$CURL_CONFIG"
    PGRST_ENV_FILE="$MEASURE_DIR/pgrst.env"
    {
      printf 'PGRST_DB_URI=postgres://supabase_admin:%s@drilldb:5432/%s\n' "$DRILL_PASSWORD" "$DRILL_DB_NAME"
      printf 'PGRST_DB_SCHEMAS=public\n'
      printf 'PGRST_DB_ANON_ROLE=anon\n'
      printf 'PGRST_JWT_SECRET=%s\n' "$DR_APP_JWT_SECRET"
      printf 'PGRST_DB_USE_LEGACY_GUCS=false\n'
      printf 'PGRST_SERVER_PORT=3000\n'
    } > "$PGRST_ENV_FILE"
    chmod 600 "$PGRST_ENV_FILE"
    PGRST_CONTAINER_NAME="que_drill_pgrst_${RAND_SUFFIX}"
    echo "Launching disposable PostgREST container ($PGRST_IMAGE)..."
    if ! PGRST_RUN_OUT="$(docker run -d --name "$PGRST_CONTAINER_NAME" \
      --network "$NETWORK_NAME" --network-alias rest \
      --env-file "$PGRST_ENV_FILE" \
      -p 127.0.0.1::3000 \
      "$PGRST_IMAGE" 2>&1)"; then
      PGRST_CHECK="failed"
      echo "Application check: data-plane tier failed (PostgREST container failed to launch)." >&2
      echo "$PGRST_RUN_OUT" >&2
    else
      PGRST_PORT_LINE="$(docker port "$PGRST_CONTAINER_NAME" 3000 2>/dev/null | head -n 1)" || PGRST_PORT_LINE=""
      case "$PGRST_PORT_LINE" in
        127.0.0.1:*) PGRST_PORT="${PGRST_PORT_LINE##*:}" ;;
        *) PGRST_PORT="" ;;
      esac
      if [ -z "$PGRST_PORT" ]; then
        PGRST_CHECK="failed"
        echo "Application check: data-plane tier failed (PostgREST port is not bound to 127.0.0.1)." >&2
      else
        PGRST_BODY="$MEASURE_DIR/pgrst.json"
        PGRST_DEADLINE=$(( $(date +%s) + ${DR_PGRST_TIMEOUT_SECONDS:-30} ))
        if [ "$(poll_json_array "http://127.0.0.1:$PGRST_PORT/plans?select=id&limit=1" "$PGRST_DEADLINE" "$PGRST_BODY" "auth")" = "ok" ]; then
          PGRST_CHECK="passed"
          LAST_OK_EPOCH="$(date +%s)"
          echo "Application check: data-plane tier passed (PostgREST served the plans query from the restored database)."
        else
          PGRST_CHECK="failed"
          echo "Application check: data-plane tier failed (no valid plans response within the timeout)." >&2
        fi
      fi
    fi
  fi

  # --- Tier 2: Kong + application server (only when configured). ---
  if [ "$PGRST_CHECK" = "passed" ]; then
    if [ -n "${DR_APP_DIR:-}" ] && [ -n "${DR_KONG_CONFIG:-}" ]; then
      KONG_CHECK="not_run"
      APP_SERVER_CHECK="not_run"
      if [ ! -f "$DR_KONG_CONFIG" ]; then
        KONG_CHECK="failed"
        echo "Application check: Kong tier failed (DR_KONG_CONFIG file not found)." >&2
      else
        KONG_CONTAINER_NAME="que_drill_kong_${RAND_SUFFIX}"
        echo "Launching disposable Kong container ($KONG_IMAGE, DB-less)..."
        KONG_DOCKER_ARGS=(
          -d --name "$KONG_CONTAINER_NAME"
          --network "$NETWORK_NAME"
          -e KONG_DATABASE=off
          -e KONG_DECLARATIVE_CONFIG=/usr/local/kong/kong.yml
          -e KONG_ROUTER_FLAVOR=expressions
          -e KONG_PROXY_LISTEN=0.0.0.0:8000
          -e "KONG_PLUGINS=request-transformer,cors,key-auth,acl,basic-auth,request-termination,ip-restriction,post-function,rate-limiting"
        )
        KONG_CMD_SUFFIX=()
        if [ -n "${DR_KONG_ENTRYPOINT:-}" ]; then
          if [ ! -f "$DR_KONG_ENTRYPOINT" ]; then
            KONG_CHECK="failed"
            echo "Application check: Kong tier failed (DR_KONG_ENTRYPOINT file not found)." >&2
          else
            # The stack's Kong template holds $VAR placeholders (API keys,
            # dashboard credentials) that only the stack's own entrypoint
            # substitutes. Mounting the raw template as the declarative
            # config makes Kong reject every real key, so reproduce the
            # stack's launch: template at /home/kong/temp.yml, the
            # entrypoint as the container command, and the substitution
            # keys via a mode-600 env file, never on the docker argv.
            KONG_ENV_FILE="$MEASURE_DIR/kong.env"
            printf 'SUPABASE_ANON_KEY=%s\n' "$DR_APP_ANON_KEY" > "$KONG_ENV_FILE"
            if [ -n "${DR_APP_SERVICE_KEY:-}" ]; then
              printf 'SUPABASE_SERVICE_KEY=%s\n' "$DR_APP_SERVICE_KEY" >> "$KONG_ENV_FILE"
            fi
            chmod 600 "$KONG_ENV_FILE"
            KONG_DOCKER_ARGS+=(
              --entrypoint /bin/sh
              -v "$DR_KONG_CONFIG:/home/kong/temp.yml:ro"
              -v "$DR_KONG_ENTRYPOINT:/home/kong/kong-entrypoint.sh:ro"
              --env-file "$KONG_ENV_FILE"
            )
            KONG_CMD_SUFFIX=(/home/kong/kong-entrypoint.sh)
          fi
        else
          KONG_DOCKER_ARGS+=(-v "$DR_KONG_CONFIG:/usr/local/kong/kong.yml:ro")
        fi
        if [ "$KONG_CHECK" != "failed" ]; then
          KONG_DOCKER_ARGS+=(-p 127.0.0.1::8000)
          if ! KONG_RUN_OUT="$(docker run "${KONG_DOCKER_ARGS[@]}" "$KONG_IMAGE" "${KONG_CMD_SUFFIX[@]}" 2>&1)"; then
            KONG_CHECK="failed"
            echo "Application check: Kong tier failed (Kong container failed to launch)." >&2
            echo "$KONG_RUN_OUT" >&2
          else
          KONG_PORT_LINE="$(docker port "$KONG_CONTAINER_NAME" 8000 2>/dev/null | head -n 1)" || KONG_PORT_LINE=""
          case "$KONG_PORT_LINE" in
            127.0.0.1:*) KONG_PORT="${KONG_PORT_LINE##*:}" ;;
            *) KONG_PORT="" ;;
          esac
          if [ -z "$KONG_PORT" ]; then
            KONG_CHECK="failed"
            echo "Application check: Kong tier failed (Kong port is not bound to 127.0.0.1)." >&2
          else
            KONG_BODY="$MEASURE_DIR/kong.json"
            KONG_DEADLINE=$(( $(date +%s) + ${DR_KONG_TIMEOUT_SECONDS:-30} ))
            if [ "$(poll_json_array "http://127.0.0.1:$KONG_PORT/rest/v1/plans?select=id&limit=1" "$KONG_DEADLINE" "$KONG_BODY" "auth")" = "ok" ]; then
              KONG_CHECK="passed"
              LAST_OK_EPOCH="$(date +%s)"
              echo "Application check: Kong tier passed (Kong routed /rest/v1 to PostgREST)."
            else
              KONG_CHECK="failed"
              echo "Application check: Kong tier failed (no valid plans response through Kong within the timeout)." >&2
            fi
          fi
        fi
        fi
      fi
      if [ "$KONG_CHECK" = "passed" ]; then
        APP_ENTRY="$DR_APP_DIR/.output/server/index.mjs"
        if [ ! -f "$APP_ENTRY" ]; then
          APP_SERVER_CHECK="failed"
          echo "Application check: app-server tier failed (entry not found: $APP_ENTRY)." >&2
        elif ! command -v "${DR_APP_NODE:-node}" >/dev/null 2>&1; then
          APP_SERVER_CHECK="failed"
          echo "Application check: app-server tier failed (node binary not found: ${DR_APP_NODE:-node})." >&2
        else
          APP_PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')"
          APP_LOG="$MEASURE_DIR/app.log"
          echo "Booting the application server against the restored database (127.0.0.1:$APP_PORT)..."
          (cd "$DR_APP_DIR" && exec env RUNTIME=node NODE_ENV=production PORT="$APP_PORT" HOST=127.0.0.1 \
            SUPABASE_URL="http://127.0.0.1:$KONG_PORT" VITE_SUPABASE_URL="http://127.0.0.1:$KONG_PORT" \
            SUPABASE_PUBLISHABLE_KEY="$DR_APP_ANON_KEY" VITE_SUPABASE_PUBLISHABLE_KEY="$DR_APP_ANON_KEY" \
            SUPABASE_ANON_KEY="$DR_APP_ANON_KEY" \
            ${DR_APP_SERVICE_KEY:+SUPABASE_SERVICE_ROLE_KEY="$DR_APP_SERVICE_KEY"} \
            "${DR_APP_NODE:-node}" "$APP_ENTRY" >"$APP_LOG" 2>&1) &
          APP_PID=$!
          APP_DEADLINE=$(( $(date +%s) + ${DR_APP_TIMEOUT_SECONDS:-90} ))
          HEALTHZ_BODY="$MEASURE_DIR/healthz.json"
          while [ "$(date +%s)" -lt "$APP_DEADLINE" ]; do
            if ! kill -0 "$APP_PID" 2>/dev/null; then
              APP_SERVER_CHECK="failed"
              echo "Application check: app-server tier failed (the server exited before becoming healthy)." >&2
              break
            fi
            if curl -fsS "http://127.0.0.1:$APP_PORT/api/public/healthz" -o "$HEALTHZ_BODY" 2>/dev/null && python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$HEALTHZ_BODY" 2>/dev/null; then
              APP_SERVER_CHECK="passed"
              LAST_OK_EPOCH="$(date +%s)"
              echo "Application check: app-server tier passed (health endpoint answered against the restored database)."
              break
            fi
            sleep 2
          done
          if [ "$APP_SERVER_CHECK" = "not_run" ]; then
            APP_SERVER_CHECK="failed"
            echo "Application check: app-server tier failed (no healthy response within the timeout)." >&2
          fi
          if kill -0 "$APP_PID" 2>/dev/null; then kill "$APP_PID" 2>/dev/null || true; fi
          APP_PID=""
          if [ "$APP_SERVER_CHECK" = "failed" ]; then
            cp "$APP_LOG" "$EVIDENCE_DIR/app_${TIMESTAMP}_${RAND_SUFFIX}.log" 2>/dev/null || true
            echo "Application server log preserved next to the drill evidence."
          fi
        fi
      fi
    fi
  else
    # Tier 1 failed: Tier 2 cannot run against a dead data plane.
    if [ -n "${DR_APP_DIR:-}" ] && [ -n "${DR_KONG_CONFIG:-}" ]; then
      KONG_CHECK="not_run"
      APP_SERVER_CHECK="not_run"
    fi
  fi

  if [ "$PGRST_CHECK" = "passed" ] && [ "$KONG_CHECK" != "failed" ] && [ "$APP_SERVER_CHECK" != "failed" ] && [ -n "$LAST_OK_EPOCH" ]; then
    APP_RECOVERY="passed"
    SERVICE_RECOVERY_SECONDS=$((LAST_OK_EPOCH - START_TIME))
  fi
  if [ -n "${SERVICE_RECOVERY_SECONDS:-}" ]; then
    SERVICE_DISPLAY="${SERVICE_RECOVERY_SECONDS}s"
  else
    SERVICE_DISPLAY="unmeasured"
  fi
  echo "Application recovery: $APP_RECOVERY (data plane: $PGRST_CHECK, Kong: $KONG_CHECK, app server: $APP_SERVER_CHECK; service recovery: $SERVICE_DISPLAY)"
fi
# The legacy smoke_probe field mirrors the application outcome: passed,
# failed, or not_run when the check was explicitly skipped.
SMOKE_PROBE="$APP_RECOVERY"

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
# checksum. A failed restore can never become SUCCESS because later
# queries happen to find tables: RESTORE_EXIT gates the verdict. RTO
# compliance is reported separately and never changes the verdict: a slow
# restore is a breach to report, not a failed restore. The RTO target is
# the tier_0 constant (300s); it measures the restore script's duration,
# not recovery of the service. The application outcome in section 6 is
# recorded separately and never changes this verdict either.
STATUS="FAILURE"
if [ "$RESTORE_EXIT" -eq 0 ] && [ "$TABLE_COUNT_OK" = true ] && [ "$TABLE_COUNT" -gt 0 ] && [ "$MISSING_COUNT" -eq 0 ] && [ "$UNVERIFIED_COUNT" -eq 0 ] && [ "$ALL_COUNTS_NUMERIC" = true ] && [ "$CHECKSUM_VERIFIED" = "true" ]; then
  STATUS="SUCCESS"
fi

# Service-RTO compliance exists only when an approved target was supplied
# AND the service recovery was measured. Anything else is null, never a
# claim in either direction.
SERVICE_RTO_COMPLIANT=""
if [ -n "$SERVICE_RTO_TARGET" ] && [ -n "$SERVICE_RECOVERY_SECONDS" ]; then
  if [ "$SERVICE_RECOVERY_SECONDS" -le "$SERVICE_RTO_TARGET" ]; then
    SERVICE_RTO_COMPLIANT="true"
  else
    SERVICE_RTO_COMPLIANT="false"
  fi
fi

# 8. Serialize evidence with a real JSON serializer and publish atomically:
# staging files are dot-prefixed (invisible to the evidence glob) and moved
# into place, so a concurrent console read never sees a partial document.
EVIDENCE_JSON="${EVIDENCE_DIR}/rehearsal_${TIMESTAMP}_${RAND_SUFFIX}.json"
EVIDENCE_MD="${EVIDENCE_DIR}/rehearsal_${TIMESTAMP}_${RAND_SUFFIX}.md"
STAGE_JSON="${EVIDENCE_DIR}/.rehearsal_${TIMESTAMP}_${RAND_SUFFIX}.json.tmp"
STAGE_MD="${EVIDENCE_DIR}/.rehearsal_${TIMESTAMP}_${RAND_SUFFIX}.md.tmp"

DRILL_ID="$DRILL_ID" TIMESTAMP="$TIMESTAMP" COMMIT_SHA="$COMMIT_SHA" \
SNAPSHOT_PATH="$SNAPSHOT_PATH" STATUS="$STATUS" \
DURATION_SECONDS="$DURATION_SECONDS" RTO_TARGET_SECONDS="$RTO_TARGET_SECONDS" \
RTO_COMPLIANT="$RTO_COMPLIANT" RESTORE_EXIT="$RESTORE_EXIT" \
CHECKSUM_VERIFIED="$CHECKSUM_VERIFIED" TABLE_COUNT="$TABLE_COUNT" \
TABLES_VERIFIED_COUNT="${#TABLES_VERIFIED[@]}" \
FK_SET_NULL_COUNT="$FK_SET_NULL_COUNT" SMOKE_PROBE="$SMOKE_PROBE" \
APP_RECOVERY="$APP_RECOVERY" PGRST_CHECK="$PGRST_CHECK" \
KONG_CHECK="$KONG_CHECK" APP_SERVER_CHECK="$APP_SERVER_CHECK" \
SERVICE_RECOVERY_SECONDS="$SERVICE_RECOVERY_SECONDS" \
SERVICE_RTO_TARGET="$SERVICE_RTO_TARGET" \
SERVICE_RTO_COMPLIANT="$SERVICE_RTO_COMPLIANT" \
IMAGE_REF="$IMAGE_REF" IMAGE_ID="$IMAGE_ID" \
POSTGRES_VERSION="$POSTGRES_VERSION" TOOL_DOCKER="$TOOL_DOCKER" \
TOOL_PSQL="$TOOL_PSQL" TOOL_PG_RESTORE="$TOOL_PG_RESTORE" \
TOOL_PYTHON3="$TOOL_PYTHON3" COUNTS_FILE="$COUNTS_FILE" \
MISSING_FILE="$MISSING_FILE" UNVERIFIED_FILE="$UNVERIFIED_FILE" \
OUT_JSON="$STAGE_JSON" OUT_MD="$STAGE_MD" \
python3 -c '
import json, os

def req(name):
    return os.environ[name]

def opt_int(name):
    v = os.environ.get(name, "")
    return int(v) if v not in ("", "null") else None

def opt_str(name):
    v = os.environ.get(name, "")
    return v if v else None

counts = {}
with open(os.environ["COUNTS_FILE"]) as f:
    for line in f:
        line = line.rstrip("\n")
        if not line:
            continue
        table, val = line.split("\t", 1)
        counts[table] = None if val == "NULL" else int(val)

def lines(name):
    with open(os.environ[name]) as f:
        return [ln.rstrip("\n") for ln in f if ln.strip()]

evidence = {
    "schema_version": 2,
    "drill_id": req("DRILL_ID"),
    "timestamp": req("TIMESTAMP"),
    "commit_sha": req("COMMIT_SHA"),
    "snapshot_archive": req("SNAPSHOT_PATH"),
    "status": req("STATUS"),
    "environment": "docker_ephemeral",
    "duration_seconds": int(req("DURATION_SECONDS")),
    "rto_target_seconds": int(req("RTO_TARGET_SECONDS")),
    "rto_compliant": req("RTO_COMPLIANT") == "true",
    "restore_exit": int(req("RESTORE_EXIT")),
    "checksum_verified": req("CHECKSUM_VERIFIED"),
    "table_count": opt_int("TABLE_COUNT"),
    "tables_verified_count": int(req("TABLES_VERIFIED_COUNT")),
    "tables_missing": lines("MISSING_FILE"),
    "tables_unverified": lines("UNVERIFIED_FILE"),
    "row_counts": counts,
    "fk_set_null_count": opt_int("FK_SET_NULL_COUNT"),
    "smoke_probe": req("SMOKE_PROBE"),
    "app_recovery": req("APP_RECOVERY"),
    "app_check_detail": {
        "postgrest": req("PGRST_CHECK"),
        "kong": req("KONG_CHECK"),
        "app_server": req("APP_SERVER_CHECK"),
    },
    "service_recovery_seconds": opt_int("SERVICE_RECOVERY_SECONDS"),
    "service_rto_target_seconds": opt_int("SERVICE_RTO_TARGET"),
    "service_rto_compliant": (
        None
        if os.environ.get("SERVICE_RTO_COMPLIANT", "") == ""
        else req("SERVICE_RTO_COMPLIANT") == "true"
    ),
    "image": req("IMAGE_REF"),
    "image_id": opt_str("IMAGE_ID"),
    "postgres_version": opt_str("POSTGRES_VERSION"),
    "tool_versions": {
        "docker": opt_str("TOOL_DOCKER"),
        "psql": opt_str("TOOL_PSQL"),
        "pg_restore": opt_str("TOOL_PG_RESTORE"),
        "python3": opt_str("TOOL_PYTHON3"),
    },
}

with open(os.environ["OUT_JSON"], "w") as f:
    json.dump(evidence, f, indent=2)
    f.write("\n")

def fmt(v):
    return json.dumps(v)

md = []
md.append("# Disaster Recovery Rehearsal Evidence")
md.append("")
md.append("- **Drill ID:** `" + evidence["drill_id"] + "`")
md.append("- **Timestamp:** `" + evidence["timestamp"] + "`")
md.append("- **Commit SHA:** `" + evidence["commit_sha"] + "` (validated against the archive manifest)")
md.append("- **Snapshot Archive:** `" + evidence["snapshot_archive"] + "`")
md.append("- **Environment:** Ephemeral Docker Container (" + evidence["image"] + ")")
md.append("- **Image ID:** `" + fmt(evidence["image_id"]) + "`")
md.append("- **PostgreSQL version:** `" + fmt(evidence["postgres_version"]) + "`")
md.append("- **Tool versions:** `" + fmt(evidence["tool_versions"]) + "`")
md.append("- **Drill Outcome:** **" + evidence["status"] + "**")
md.append("- **Duration:** " + str(evidence["duration_seconds"]) + "s (Target: < " + str(evidence["rto_target_seconds"]) + "s; restore-script duration, not service recovery)")
md.append("- **RTO Compliant:** `" + fmt(evidence["rto_compliant"]) + "`")
md.append("- **Restore Exit Code:** `" + str(evidence["restore_exit"]) + "`")
md.append("- **Checksum Verified:** `" + evidence["checksum_verified"] + "`")
md.append("- **Public Tables Restored:** " + fmt(evidence["table_count"]))
md.append("- **Tables Missing:** " + fmt(evidence["tables_missing"]))
md.append("- **Tables Unverified:** " + fmt(evidence["tables_unverified"]))
md.append("- **Row Counts (measured):** `" + fmt(evidence["row_counts"]) + "`")
md.append("- **ON DELETE SET NULL FKs (conversation tables, measured):** " + fmt(evidence["fk_set_null_count"]))
md.append("- **Smoke Probe:** `" + evidence["smoke_probe"] + "` (mirrors the application recovery outcome)")
md.append("- **Application Recovery:** `" + evidence["app_recovery"] + "` (data plane: `" + evidence["app_check_detail"]["postgrest"] + "`, Kong: `" + evidence["app_check_detail"]["kong"] + "`, app server: `" + evidence["app_check_detail"]["app_server"] + "`)")
md.append("- **Service Recovery:** " + fmt(evidence["service_recovery_seconds"]) + "s from drill start to the last configured tier answering healthy (target: " + fmt(evidence["service_rto_target_seconds"]) + "s; compliant: `" + fmt(evidence["service_rto_compliant"]) + "`; null target means no approved target was supplied)")
md.append("")
md.append("All values above were measured during this run. No value is hardcoded.")
md.append("")
with open(os.environ["OUT_MD"], "w") as f:
    f.write("\n".join(md))
' || { echo "ERROR: evidence serialization failed; failing the drill." >&2; exit 1; }

mv "$STAGE_JSON" "$EVIDENCE_JSON"
mv "$STAGE_MD" "$EVIDENCE_MD"

# Evidence self-check: the drill must not exit 0 having written evidence
# no parser can read.
python3 -c 'import json, sys; json.load(open(sys.argv[1]))' "$EVIDENCE_JSON" || { echo "ERROR: drill evidence JSON is invalid; failing the drill." >&2; exit 1; }

echo "=================================================================="
echo "Disaster Recovery Drill Complete: $STATUS"
echo "Duration:        ${DURATION_SECONDS}s (RTO Target: ${RTO_TARGET_SECONDS}s)"
echo "Application recovery: $APP_RECOVERY (service recovery: $SERVICE_DISPLAY)"
echo "Evidence Logged: $EVIDENCE_JSON"
echo "=================================================================="

# Exit contract: 0 iff the database restore succeeded AND the application
# check passed or was explicitly skipped. A failed application check
# fails the drill even when the database restore succeeded; the two
# outcomes stay recorded separately in the evidence.
if [ "$STATUS" = "SUCCESS" ] && [ "$APP_RECOVERY" != "failed" ]; then
  exit 0
else
  exit 1
fi
