#!/usr/bin/env bash
# ==============================================================================
# Disaster Recovery Rehearsal Drill (operator action, run from the repository root)
#
# Restores the latest snapshot into an ephemeral PostgreSQL container and
# records MEASURED verification results as evidence. The evidence JSON
# contains only values observed during this run: restore exit code, public
# table count, per-table row counts, the count of ON DELETE SET NULL foreign
# keys on the conversation tables, checksum verification, and the
# environment the run executed in (image identity, PostgreSQL version,
# tool versions). Evidence is serialized with a real JSON serializer, never
# by interpolating values into a hand-written document.
#
# No application check runs: nothing serves HTTP from the ephemeral
# database, so the evidence records smoke_probe as not_run rather than
# probing an unrelated endpoint. A not_run smoke check is not a pass.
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
#   BACKUP_TARGET_DIR, EVIDENCE_TARGET_DIR
#   Exit 0 iff the restore produced a measurable database; exit 1 otherwise.
#   Evidence is written to docs/evidence/dr-rehearsals/ (untracked by design
#   when the drill runs from a disposable checkout).
#
# Requires: docker, psql, python3 (evidence serialization + manifest
# parsing), sha256sum/shasum, tar, zstd (for .zst archives).
# ==============================================================================

set -euo pipefail

TIMESTAMP="$(date -u +"%Y%m%d_%H%M%SZ")"
START_TIME="$(date +%s)"
# Collision-resistant drill identity: two drills started in the same second
# must never share an id or overwrite each other's evidence.
RAND_SUFFIX="$(head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n')"
DRILL_ID="drill_${TIMESTAMP}_${RAND_SUFFIX}"
BACKUP_DIR="${BACKUP_TARGET_DIR:-/tmp/que_backups}"
EVIDENCE_DIR="${EVIDENCE_TARGET_DIR:-docs/evidence/dr-rehearsals}"
SNAPSHOT_PATH="${1:-}"
IMAGE_REF="supabase/postgres:17.6.1.136"
MEASURE_DIR=""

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

# Cleanup runs on success, failure, interruption, and timeout (SIGTERM):
# the EXIT trap always runs; INT/TERM traps exit through it. The container
# name is empty until section 3, so the docker calls are guarded.
cleanup() {
  echo "Cleaning up rehearsal drill resources..."
  if [ -n "$CONTAINER_NAME" ]; then
    docker stop "$CONTAINER_NAME" >/dev/null 2>&1 || true
    docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
    echo "Disposable container terminated."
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

echo "Launching ephemeral PostgreSQL container (127.0.0.1, docker-assigned port)..."
if ! DOCKER_RUN_OUT="$(docker run -d --name "$CONTAINER_NAME" \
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
PORT_LINE="$(docker port "$CONTAINER_NAME" 5432 2>/dev/null | head -n 1)"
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

# 6. No application check was performed: nothing serves HTTP from the
# ephemeral database, and probing an unrelated endpoint would not prove
# the restored database works. The evidence records not_run; the
# verification queries in section 5 ARE the database probe.
SMOKE_PROBE="not_run"
echo "Smoke probe: $SMOKE_PROBE (no application check against the restored database)"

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
# not recovery of the service.
STATUS="FAILURE"
if [ "$RESTORE_EXIT" -eq 0 ] && [ "$TABLE_COUNT_OK" = true ] && [ "$TABLE_COUNT" -gt 0 ] && [ "$MISSING_COUNT" -eq 0 ] && [ "$UNVERIFIED_COUNT" -eq 0 ] && [ "$ALL_COUNTS_NUMERIC" = true ] && [ "$CHECKSUM_VERIFIED" = "true" ]; then
  STATUS="SUCCESS"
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
    "schema_version": 1,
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
md.append("- **Smoke Probe:** `" + evidence["smoke_probe"] + "` (no application check was performed)")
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
echo "Evidence Logged: $EVIDENCE_JSON"
echo "=================================================================="

if [ "$STATUS" = "SUCCESS" ]; then
  exit 0
else
  exit 1
fi
