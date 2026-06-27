#!/usr/bin/env bash
# scripts/backup/restore.sh — Restore the database from a local or remote snapshot.
# Verifies SHA-256 before applying. Runs inside a single transaction.
#
# Usage:
#   sudo ./scripts/backup/restore.sh /var/backups/que/que-nightly-20260625T030000Z.sql.gz
#   sudo ./scripts/backup/restore.sh s3://bucket/que-nightly-...sql.gz
#   sudo ./scripts/backup/restore.sh onedrive:que-backups/que-nightly-...sql.gz

set -Eeuo pipefail
SRC="${1:?usage: restore.sh <path|s3://...|rclone-remote:path>}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
FILE="$WORK/$(basename "$SRC")"

case "$SRC" in
  s3://*)        aws --endpoint-url "${BACKUP_S3_ENDPOINT:?}" s3 cp "$SRC" "$FILE" ;;
  *:*)           rclone copyto "$SRC" "$FILE" ;;
  *)             cp "$SRC" "$FILE" ;;
esac

# Fetch matching .sha256 (same suffix)
SHA_SRC="${SRC}.sha256"
case "$SHA_SRC" in
  s3://*)  aws --endpoint-url "${BACKUP_S3_ENDPOINT:?}" s3 cp "$SHA_SRC" "$FILE.sha256" ;;
  *:*)     rclone copyto "$SHA_SRC" "$FILE.sha256" || true ;;
  *)       [[ -f "$SHA_SRC" ]] && cp "$SHA_SRC" "$FILE.sha256" ;;
esac

if [[ -f "$FILE.sha256" ]]; then
  EXP="$(awk '{print $1}' "$FILE.sha256")"
  GOT="$(sha256sum "$FILE" | awk '{print $1}')"
  [[ "$EXP" == "$GOT" ]] || { echo "checksum mismatch: $GOT != $EXP"; exit 2; }
  echo "checksum OK ($GOT)"
else
  echo "WARNING: no .sha256 file found; continuing without verification"
fi

if [[ "${RESTORE_CONFIRM:-}" != "RESTORE" ]]; then
  read -rp "Restore $(basename "$FILE") into ${DATABASE_URL%%@*}@***? Type RESTORE to confirm: " ans
  [[ "$ans" == "RESTORE" ]] || { echo "aborted"; exit 1; }
fi

echo "==> Restoring (single transaction)"
gunzip -c "$FILE" | psql --single-transaction --set ON_ERROR_STOP=1 "${DATABASE_URL:?}"
echo "==> Done."
