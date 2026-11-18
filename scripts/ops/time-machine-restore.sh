#!/usr/bin/env bash
# ==============================================================================
# Time-Machine Snapshot Restore (operator action, run from the repository root)
#
# Restores a snapshot archive into the database named by DATABASE_URL and
# reports the measured outcome. This is a FULL snapshot restore, not
# point-in-time recovery: WAL archiving is not configured on any QUE stack,
# so PITR targets are refused rather than pretended.
#
# FAILS CLOSED: a missing archive, a failed checksum, a malformed sidecar
# or a sidecar naming a different archive, an archive whose members could
# escape the extraction directory, a missing database URL, missing
# pg_restore/psql, or an archive with no database dump all abort with a
# non-zero exit. There is no simulation mode and no mock archive.
# (The previous revision created an empty tar when no snapshot
# existed, ran meaningless ALTER SYSTEM recovery-target statements against
# a live database, and reported success regardless.)
#
# Usage:
#   DATABASE_URL=postgresql://... RESTORE_CONFIRM_TARGET=<dbname> bash scripts/ops/time-machine-restore.sh [ARCHIVE]
#   BACKUP_TARGET_DIR=/path/to/backups (default /var/lib/que/backups)
#   HEALTHZ_URL=https://... (optional post-restore probe; reported, never faked)
#   RESTORE_ALLOW_UNVERIFIED=1 (explicit override when no checksum sidecar exists)
#
# SAFETY: this script drops and recreates objects in the target database
# (pg_restore --clean). It refuses to run unless RESTORE_CONFIRM_TARGET
# names the target database parsed from DATABASE_URL, so a stray
# environment variable can never destroy an unintended database.
# ==============================================================================

set -euo pipefail

SNAPSHOT_ARCHIVE="${1:-}"
PITR_TARGET="${2:-}"
RESTORE_DB_URL="${DATABASE_URL:-}"
HEALTHZ_URL="${HEALTHZ_URL:-}"

if [ -n "$PITR_TARGET" ]; then
  echo "ERROR: point-in-time target '$PITR_TARGET' refused: WAL archiving is not configured; only full snapshot restores are supported." >&2
  exit 1
fi

if [ -z "$SNAPSHOT_ARCHIVE" ]; then
  BACKUP_DIR="${BACKUP_TARGET_DIR:-/var/lib/que/backups}"
  LATEST_FILE="$(ls -1t "$BACKUP_DIR"/snapshot_*.tar.* 2>/dev/null | grep -v '\.sha256$' | head -n 1 || true)"
  if [ -n "$LATEST_FILE" ]; then
    SNAPSHOT_ARCHIVE="$LATEST_FILE"
    echo "Auto-selected latest snapshot: $SNAPSHOT_ARCHIVE"
  else
    echo "ERROR: no snapshot archive found in $BACKUP_DIR; nothing to restore." >&2
    exit 1
  fi
fi

if [ ! -f "$SNAPSHOT_ARCHIVE" ]; then
  echo "ERROR: snapshot file not found: $SNAPSHOT_ARCHIVE" >&2
  exit 1
fi

echo "=================================================================="
echo "Starting Snapshot Restore"
echo "Archive:   $SNAPSHOT_ARCHIVE"
echo "=================================================================="

# 1. Verify checksum integrity when a sidecar exists (failure aborts, before
# any database is touched). A missing sidecar aborts too: restoring an
# unverified archive is allowed only with an explicit override.
#
# The sidecar itself is validated before it is trusted: it must contain
# exactly one entry, a 64-hex digest, and a path that resolves to the
# archive being restored. A sidecar naming a different file (or a
# malformed sidecar) must never make sha256sum -c pass for the wrong bytes.
validate_checksum_sidecar() {
  local sidecar="$1" archive="$2"
  local line_count line digest recorded_path resolved_recorded resolved_archive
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
  digest="${BASH_REMATCH[1]}"
  recorded_path="${BASH_REMATCH[3]}"
  recorded_path="${recorded_path%$'\r'}"
  if [ -z "$recorded_path" ]; then
    echo "ERROR: malformed checksum sidecar: no file path recorded." >&2
    return 1
  fi
  # Resolve the recorded path the way sha256sum -c would see it: relative
  # names resolve against the sidecar's directory.
  case "$recorded_path" in
    /*) resolved_recorded="$(readlink -f "$recorded_path" 2>/dev/null || echo "$recorded_path")" ;;
    *) resolved_recorded="$(readlink -f "$(dirname "$sidecar")/$recorded_path" 2>/dev/null || echo "$recorded_path")" ;;
  esac
  resolved_archive="$(readlink -f "$archive" 2>/dev/null || echo "$archive")"
  if [ "$resolved_recorded" != "$resolved_archive" ]; then
    echo "ERROR: checksum sidecar names '$recorded_path', not the archive being restored; refusing to verify the wrong bytes." >&2
    return 1
  fi
  return 0
}

CHECKSUM_FILE="${SNAPSHOT_ARCHIVE}.sha256"
if [ -f "$CHECKSUM_FILE" ]; then
  echo "Verifying SHA-256 integrity checksum..."
  validate_checksum_sidecar "$CHECKSUM_FILE" "$SNAPSHOT_ARCHIVE" || exit 1
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum --strict -c "$CHECKSUM_FILE" || { echo "ERROR: checksum verification failed." >&2; exit 1; }
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 --strict -c "$CHECKSUM_FILE" || { echo "ERROR: checksum verification failed." >&2; exit 1; }
  else
    echo "ERROR: no SHA-256 tool (sha256sum/shasum) found; refusing to claim a verified checksum." >&2
    exit 1
  fi
  echo "Checksum verified!"
elif [ "${RESTORE_ALLOW_UNVERIFIED:-}" != "1" ]; then
  echo "ERROR: no checksum sidecar found for this archive; refusing to restore an unverified archive. Set RESTORE_ALLOW_UNVERIFIED=1 to override explicitly." >&2
  exit 1
else
  echo "WARNING: no checksum sidecar found for this archive; integrity is unverified (explicit override RESTORE_ALLOW_UNVERIFIED=1)."
fi

if [ -z "$RESTORE_DB_URL" ]; then
  echo "ERROR: DATABASE_URL is not set; refusing to run a simulated restore." >&2
  exit 1
fi

# 1b. Target confirmation (safe by default): parse the database name and
# host from DATABASE_URL and require the operator to name the target.
RESTORE_TARGET_DB="$(printf '%s' "$RESTORE_DB_URL" | sed -E 's#^[a-zA-Z][a-zA-Z0-9+.-]*://[^/]*/([^?]*).*#\1#')"
RESTORE_TARGET_HOST="$(printf '%s' "$RESTORE_DB_URL" | sed -E 's#^[a-zA-Z][a-zA-Z0-9+.-]*://([^/@]+@)?([^/:?]+).*#\2#')"
if [ -z "$RESTORE_TARGET_DB" ]; then
  echo "ERROR: could not parse a database name from DATABASE_URL; refusing to restore to an unknown target." >&2
  exit 1
fi
if [ "${RESTORE_CONFIRM_TARGET:-}" != "$RESTORE_TARGET_DB" ]; then
  echo "ERROR: refusing destructive restore: set RESTORE_CONFIRM_TARGET=$RESTORE_TARGET_DB to confirm the target database (host: ${RESTORE_TARGET_HOST:-unknown})." >&2
  exit 1
fi
command -v pg_restore >/dev/null 2>&1 || {
  echo "ERROR: pg_restore not found on PATH; refusing to run a simulated restore." >&2
  exit 1
}
command -v psql >/dev/null 2>&1 || {
  echo "ERROR: psql not found on PATH; post-restore verification requires it." >&2
  exit 1
}

# 2. Extract archive to an ephemeral workspace (failure aborts).
# Before extracting, validate every member: absolute paths, parent-
# directory (..) components, and symlink/hardlink members can escape
# the workspace (a link planted inside the archive would let a later
# member write outside it). Rejection happens before any byte is
# written. The listing uses the same decompression path as extraction.
validate_archive_members() {
  local archive="$1"
  local report_file
  report_file="$(mktemp -t que_members_XXXXXX)"
  local -a st
  # The listing pipeline must not trigger set -e: a corrupt archive is a
  # validation failure to report, not a bare exit. Capture per-command
  # statuses explicitly (PIPESTATUS is lost across command substitution).
  set +e
  local list_failed=0 awk_failed=0
  if [[ "$archive" == *.zst ]] && command -v zstd >/dev/null 2>&1; then
    zstd -dc "$archive" 2>/dev/null | tar -tvf - 2>/dev/null | awk '
      {
        type = substr($1, 1, 1)
        name = $6; for (i = 7; i <= NF; i++) name = name " " $i
        sub(/ -> .*/, "", name)
        if (type == "l" || type == "h") { print "link member: " name; bad = 1 }
        else if (name ~ /^\// || name == ".." || name ~ /(^|\/)\.\.(\/|$)/) { print "escaping member: " name; bad = 1 }
      }
      END { if (bad) exit 1 }
    ' > "$report_file"
    st=("${PIPESTATUS[@]}")
    [ "${st[0]:-1}" -ne 0 ] || [ "${st[1]:-1}" -ne 0 ] && list_failed=1
    [ "${st[2]:-1}" -ne 0 ] && awk_failed=1
  else
    tar -tvzf "$archive" 2>/dev/null | awk '
      {
        type = substr($1, 1, 1)
        name = $6; for (i = 7; i <= NF; i++) name = name " " $i
        sub(/ -> .*/, "", name)
        if (type == "l" || type == "h") { print "link member: " name; bad = 1 }
        else if (name ~ /^\// || name == ".." || name ~ /(^|\/)\.\.(\/|$)/) { print "escaping member: " name; bad = 1 }
      }
      END { if (bad) exit 1 }
    ' > "$report_file"
    st=("${PIPESTATUS[@]}")
    [ "${st[0]:-1}" -ne 0 ] && list_failed=1
    [ "${st[1]:-1}" -ne 0 ] && awk_failed=1
  fi
  set -e
  if [ "$list_failed" -ne 0 ]; then
    echo "ERROR: archive member listing failed (archive unreadable or corrupt); refusing to extract." >&2
    rm -f "$report_file"
    return 1
  fi
  if [ "$awk_failed" -ne 0 ]; then
    echo "ERROR: archive member validation failed; refusing to extract." >&2
    cat "$report_file" >&2
    rm -f "$report_file"
    return 1
  fi
  rm -f "$report_file"
  return 0
}

RESTORE_WORK_DIR="$(mktemp -d -t que_restore_XXXXXX)"
trap 'rm -rf "$RESTORE_WORK_DIR"' EXIT

validate_archive_members "$SNAPSHOT_ARCHIVE" || exit 1

echo "Extracting snapshot to workspace..."
if [[ "$SNAPSHOT_ARCHIVE" == *.zst ]] && command -v zstd >/dev/null 2>&1; then
  zstd -dc "$SNAPSHOT_ARCHIVE" | tar --no-same-owner -xf - -C "$RESTORE_WORK_DIR"
else
  tar --no-same-owner -xzf "$SNAPSHOT_ARCHIVE" -C "$RESTORE_WORK_DIR"
fi

# Defense in depth: extraction must not have left links behind. A symlink
# inside the workspace could redirect a later read/write outside it.
if [ -n "$(find "$RESTORE_WORK_DIR" -type l -print -quit 2>/dev/null)" ]; then
  echo "ERROR: archive extraction produced symlinks inside the workspace; refusing to restore." >&2
  exit 1
fi

# 3. Read manifest
if [ -f "${RESTORE_WORK_DIR}/manifest.json" ]; then
  echo "Archive manifest:"
  cat "${RESTORE_WORK_DIR}/manifest.json"
  echo ""
fi

# 4. Database restore (the archive must contain a real dump)
RESTORE_EXIT=0
if [ -f "${RESTORE_WORK_DIR}/db_cluster.dump" ]; then
  echo "Executing pg_restore against target database..."
  pg_restore --clean --if-exists -d "$RESTORE_DB_URL" "${RESTORE_WORK_DIR}/db_cluster.dump" || RESTORE_EXIT=$?
  echo "pg_restore exit: $RESTORE_EXIT"
elif [ -f "${RESTORE_WORK_DIR}/db_fallback.sql" ]; then
  echo "Executing plain-text SQL fallback restore..."
  psql "$RESTORE_DB_URL" -f "${RESTORE_WORK_DIR}/db_fallback.sql" || RESTORE_EXIT=$?
  echo "psql restore exit: $RESTORE_EXIT"
else
  echo "ERROR: archive contains no database dump (neither db_cluster.dump nor db_fallback.sql); nothing restored." >&2
  exit 1
fi

# 5. Post-restore verification: measured public table count. A failed
# query reports "unknown", never 0: a failed read is not an empty
# database. A measured 0 tables fails the restore: a QUE snapshot
# with no public tables is not a successful restore.
TABLE_COUNT="unknown"
if COUNT_OUT="$(psql "$RESTORE_DB_URL" -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null)"; then
  TABLE_COUNT="$(echo "$COUNT_OUT" | tr -d ' \n')"
else
  echo "WARNING: post-restore table-count query failed; table count is unknown (not zero)." >&2
fi
echo "Public tables after restore: $TABLE_COUNT"
if [ "$TABLE_COUNT" = "0" ]; then
  echo "ERROR: restore left 0 public tables; treating as a failed restore." >&2
  RESTORE_EXIT=1
fi

# 6. Health probe (reported honestly; a down endpoint does not rewrite the restore outcome).
# No probe runs unless HEALTHZ_URL is set: the old :3000 default probed an
# endpoint where nothing listens.
HEALTH_RESULT="not_probed"
if [ -n "$HEALTHZ_URL" ] && command -v curl >/dev/null 2>&1; then
  HEALTH_RESULT="failed"
  for _i in 1 2 3; do
    if curl -s -f "$HEALTHZ_URL" >/dev/null 2>&1; then
      HEALTH_RESULT="passed"
      echo "Health probe passed against $HEALTHZ_URL"
      break
    fi
    sleep 0.5
  done
  if [ "$HEALTH_RESULT" = "failed" ]; then
    echo "Health probe failed: $HEALTHZ_URL unreachable."
  fi
fi

echo "=================================================================="
echo "Restore finished: restore_exit=$RESTORE_EXIT public_tables=$TABLE_COUNT health_probe=$HEALTH_RESULT"
echo "=================================================================="

exit "$RESTORE_EXIT"
