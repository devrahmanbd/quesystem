#!/usr/bin/env bash
# ==============================================================================
# Time-Machine Snapshot Engine (operator action, run from the repository root)
#
# Creates a snapshot bundle: a PostgreSQL dump, the migration tree, essential
# config, and a manifest, tagged with Git commit SHA and timestamp.
#
# FAILS CLOSED: DATABASE_URL and pg_dump are required, and a checksum tool is
# required. There is no simulation mode. An archive without a database dump
# is not a snapshot and is never written. Publication is atomic: the archive
# is built under a dot-prefixed staging name and moved into place, so a
# partial archive is never visible to restore auto-select. (The previous revision wrote a
# placeholder file and reported success when no database was reachable;
# 35 such simulated archives were found in /tmp/que_backups in Nov 2026.)
#
# Usage:
#   DATABASE_URL=postgresql://... bash scripts/ops/time-machine-snapshot.sh [COMMIT_SHA]
#   BACKUP_TARGET_DIR=/path/to/backups (default /var/lib/que/backups)
#   OFFSITE_BACKUP_DIR=/path/to/offsite (optional replication target)
# ==============================================================================

set -euo pipefail

COMMIT_SHA="${1:-$(git rev-parse HEAD 2>/dev/null || echo "unknown")}"
if ! printf '%s' "$COMMIT_SHA" | grep -qE '^[0-9a-zA-Z._-]+$'; then
  echo "ERROR: invalid commit SHA '$COMMIT_SHA'; refusing to write a snapshot with an unsafe name." >&2
  exit 1
fi
TIMESTAMP="$(date -u +"%Y%m%d_%H%M%SZ")"
BACKUP_DIR="${BACKUP_TARGET_DIR:-/var/lib/que/backups}"
SNAPSHOT_NAME="snapshot_${COMMIT_SHA}_${TIMESTAMP}"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set; refusing to write a snapshot without a database dump." >&2
  exit 1
fi
command -v pg_dump >/dev/null 2>&1 || {
  echo "ERROR: pg_dump not found on PATH; refusing to write a snapshot without a database dump." >&2
  exit 1
}
if ! command -v sha256sum >/dev/null 2>&1 && ! command -v shasum >/dev/null 2>&1; then
  echo "ERROR: no SHA-256 tool (sha256sum/shasum) found; refusing to write an unverifiable snapshot." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
# Canonicalize: the checksum sidecar records the target path, and a
# relative path breaks `sha256sum -c` from any other working directory.
BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"

echo "=================================================================="
echo "Starting Time-Machine Snapshot"
echo "Commit:    $COMMIT_SHA"
echo "Timestamp: $TIMESTAMP"
echo "Target dir: $BACKUP_DIR"
echo "=================================================================="

WORK_DIR="$(mktemp -d -t que_tm_XXXXXX)"
trap 'rm -rf "$WORK_DIR"' EXIT

# 1. Capture migration tree (schema source of truth at this commit)
ACTIVE_MIGRATION_VERSION="none"
if [ -d "supabase/migrations" ]; then
  mkdir -p "${WORK_DIR}/migrations"
  cp -r supabase/migrations/*.sql "${WORK_DIR}/migrations/" 2>/dev/null || true
  ACTIVE_MIGRATION_VERSION="$(ls -1 supabase/migrations/*.sql 2>/dev/null | sort | tail -n 1 | xargs -n 1 basename 2>/dev/null || echo "none")"
fi

# 2. Capture essential config files (examples only; never live secrets)
mkdir -p "${WORK_DIR}/config"
if [ -f "package.json" ]; then
  cp package.json "${WORK_DIR}/config/" 2>/dev/null || true
fi
if [ -f ".env.example" ]; then
  cp .env.example "${WORK_DIR}/config/" 2>/dev/null || true
fi

# 3. Dump the database (real dump only; both formats failing aborts, no archive).
# pg_dump diagnostics are echoed on failure, sanitized so a URL-embedded
# credential can never leak into the log (the redirect order matters: stdout
# must be duplicated to stderr BEFORE stderr is silenced, or the diagnostic
# is discarded).
DUMP_FILE=""
if pg_dump "$DATABASE_URL" -F c -b -f "${WORK_DIR}/db_cluster.dump" 2>"${WORK_DIR}/pg_dump.err"; then
  DUMP_FILE="db_cluster.dump"
  echo "Database dumped (custom format)."
elif pg_dump "$DATABASE_URL" >"${WORK_DIR}/db_fallback.sql" 2>"${WORK_DIR}/pg_dump_fallback.err"; then
  DUMP_FILE="db_fallback.sql"
  echo "Database dumped (plain-text fallback; custom format failed):" >&2
  sed -E 's#://[^/@]+@#://***@#g' "${WORK_DIR}/pg_dump.err" >&2 || true
else
  echo "ERROR: pg_dump failed in both formats; no snapshot written." >&2
  sed -E 's#://[^/@]+@#://***@#g' "${WORK_DIR}/pg_dump.err" "${WORK_DIR}/pg_dump_fallback.err" >&2 || true
  exit 1
fi
DUMP_BYTES="$(wc -c <"${WORK_DIR}/${DUMP_FILE}" | tr -d ' ')"
if [ "$DUMP_BYTES" -eq 0 ]; then
  echo "ERROR: pg_dump produced an empty dump; no snapshot written." >&2
  exit 1
fi

# 4. Manifest (written after the dump, so it records the real dump file)
cat <<META >"${WORK_DIR}/manifest.json"
{
  "commit_sha": "${COMMIT_SHA}",
  "timestamp": "${TIMESTAMP}",
  "schema_version": "${ACTIVE_MIGRATION_VERSION}",
  "created_by": "time-machine-snapshot.sh",
  "dump_file": "${DUMP_FILE}",
  "dump_bytes": ${DUMP_BYTES},
  "disk_state": {
    "df_output": "$(df -h . 2>/dev/null | tail -n 1 | awk '{print $4 " avail of " $2}')"
  }
}
META

# The drill validates the manifest strictly before trusting provenance;
# validate at write time too, so a malformed manifest never becomes an
# archive. Without a JSON tool the write proceeds (the drill fails
# closed later) and the operator is told.
if command -v python3 >/dev/null 2>&1; then
  python3 -c 'import json, sys; json.load(open(sys.argv[1]))' "${WORK_DIR}/manifest.json" || {
    echo "ERROR: generated manifest.json is invalid JSON; no snapshot written." >&2
    exit 1
  }
elif command -v jq >/dev/null 2>&1; then
  jq -e . "${WORK_DIR}/manifest.json" >/dev/null || {
    echo "ERROR: generated manifest.json is invalid JSON; no snapshot written." >&2
    exit 1
  }
else
  echo "WARNING: no JSON tool available; manifest.json was not validated at write time." >&2
fi

# 5. Pack and compress. Build under a dot-prefixed staging name, then move
# atomically into place: a partial archive must never be visible to the
# restore auto-select glob, and a failed run leaves only a dot-prefixed
# .part file (invisible to the glob).
STAGING_FILE="${BACKUP_DIR}/.${SNAPSHOT_NAME}.tar.zst.part"
TARGET_FILE="${BACKUP_DIR}/${SNAPSHOT_NAME}.tar.zst"
if command -v zstd >/dev/null 2>&1; then
  tar -cf - -C "$WORK_DIR" . | zstd -T0 -19 -o "$STAGING_FILE"
else
  STAGING_FILE="${BACKUP_DIR}/.${SNAPSHOT_NAME}.tar.gz.part"
  TARGET_FILE="${BACKUP_DIR}/${SNAPSHOT_NAME}.tar.gz"
  tar -cf - -C "$WORK_DIR" . | gzip -9 > "$STAGING_FILE"
fi
mv "$STAGING_FILE" "$TARGET_FILE"

# 6. SHA-256 checksum sidecar (required; verified by the restore script).
# The sidecar records the absolute path so `sha256sum -c` verifies from any
# working directory.
CHECKSUM_FILE="${TARGET_FILE}.sha256"
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$TARGET_FILE" >"$CHECKSUM_FILE"
else
  shasum -a 256 "$TARGET_FILE" >"$CHECKSUM_FILE"
fi

# 7. Optional offsite replication
OFFSITE_DIR="${OFFSITE_BACKUP_DIR:-${SECONDARY_BACKUP_DIR:-}}"
if [ -n "$OFFSITE_DIR" ]; then
  echo "Replicating snapshot to offsite target: $OFFSITE_DIR"
  mkdir -p "$OFFSITE_DIR"
  cp "$TARGET_FILE" "$OFFSITE_DIR/"
  cp "$CHECKSUM_FILE" "$OFFSITE_DIR/"
  echo "Offsite replication done."
fi

echo "Snapshot created successfully: $TARGET_FILE"
echo "Dump: ${DUMP_FILE} (${DUMP_BYTES} bytes)"
echo "SHA-256: $(cat "${CHECKSUM_FILE}")"
