#!/usr/bin/env bash
# scripts/backup/backup-sync.sh — Dump Postgres + sync to S3-compatible, FTP/SFTP, and OneDrive.
# Run on the host via cron, e.g.:  0 3 * * *  /srv/que/scripts/backup/backup-sync.sh nightly
#
# Required env (set what you use; missing destinations are skipped):
#   DATABASE_URL                          postgres connection string (pg_dump)
#   BACKUP_DIR=/var/backups/que
#
#   # S3 / S3-compatible (R2, Backblaze B2, Wasabi, MinIO)
#   BACKUP_S3_ENDPOINT  BACKUP_S3_REGION  BACKUP_S3_BUCKET
#   BACKUP_S3_ACCESS_KEY  BACKUP_S3_SECRET_KEY
#
#   # FTP / SFTP (lftp)
#   BACKUP_FTP_URL=sftp://user:pass@host:22/path
#
#   # OneDrive (rclone remote pre-configured as 'onedrive:')
#   BACKUP_ONEDRIVE_REMOTE=onedrive:que-backups
#
#   SLACK_WEBHOOK (optional)

set -Eeuo pipefail
LABEL="${1:-manual}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/que}"
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/que-${LABEL}-${TS}.sql.gz"

notify() { [[ -n "${SLACK_WEBHOOK:-}" ]] && curl -fsS -X POST -H 'Content-Type: application/json' \
  -d "{\"text\":\"[que/backup] $*\"}" "$SLACK_WEBHOOK" || true; }

fail=0
declare -A status

echo "==> Dumping database -> $FILE"
pg_dump --no-owner --no-privileges --format=plain "${DATABASE_URL:?DATABASE_URL required}" \
  | gzip -9 > "$FILE"

SHA="$(sha256sum "$FILE" | awk '{print $1}')"
echo "$SHA  $(basename "$FILE")" > "$FILE.sha256"
echo "    sha256=$SHA  size=$(stat -c%s "$FILE") bytes"

# --- Integrity: gzip CRC + SQL parse check -------------------------------
# Catches corrupted dumps before they're considered "good backups".
echo "==> Integrity check (gzip + SQL header)"
if ! gzip -t "$FILE" 2>/dev/null; then
  status[integrity]="gzip-corrupt"; fail=1
  notify ":x: backup $LABEL gzip CRC failed"; exit 1
fi
if ! gunzip -c "$FILE" | head -c 4096 | grep -qE 'PostgreSQL database dump'; then
  status[integrity]="sql-header-missing"; fail=1
else
  status[integrity]="ok"
fi

# Optional: restore into a throwaway DB to prove the dump replays cleanly.
# Set BACKUP_RESTORE_TEST_URL=postgres://… to a disposable instance.
if [[ -n "${BACKUP_RESTORE_TEST_URL:-}" ]]; then
  echo "==> Restore test into $BACKUP_RESTORE_TEST_URL"
  TMPDB="restore_test_${TS,,}"
  if psql "$BACKUP_RESTORE_TEST_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$TMPDB\";" >/dev/null 2>&1; then
    TARGET="${BACKUP_RESTORE_TEST_URL%/*}/$TMPDB"
    if gunzip -c "$FILE" | psql -v ON_ERROR_STOP=1 -q "$TARGET" >/tmp/restore-test.log 2>&1; then
      status[restore_test]="ok"
    else
      status[restore_test]="failed"; fail=1
      tail -n 20 /tmp/restore-test.log || true
    fi
    psql "$BACKUP_RESTORE_TEST_URL" -c "DROP DATABASE \"$TMPDB\";" >/dev/null 2>&1 || true
  else
    status[restore_test]="create-db-failed"; fail=1
  fi
fi

verify_sha() {
  local got="$1" name="$2"
  if [[ "$got" == "$SHA" ]]; then status[$name]="ok"; echo "    $name verified"; \
  else status[$name]="checksum-mismatch"; fail=1; echo "    $name MISMATCH ($got)"; fi
}

# --- S3 / S3-compatible ---------------------------------------------------
if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  echo "==> S3 upload"
  AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_KEY" \
    aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "${BACKUP_S3_REGION:-auto}" \
        s3 cp "$FILE" "s3://$BACKUP_S3_BUCKET/$(basename "$FILE")" \
    && AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_KEY" \
       aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "${BACKUP_S3_REGION:-auto}" \
           s3 cp "s3://$BACKUP_S3_BUCKET/$(basename "$FILE")" - \
       | sha256sum | awk '{print $1}' | { read g; verify_sha "$g" s3; } \
    || { status[s3]="upload-failed"; fail=1; }
fi

# --- FTP / SFTP -----------------------------------------------------------
# TLS verification is enforced. For self-signed servers, set
# BACKUP_FTP_CA_FILE=/path/to/ca.pem instead of disabling verification.
if [[ -n "${BACKUP_FTP_URL:-}" ]]; then
  echo "==> FTP/SFTP upload"
  LFTP_TLS="set ssl:verify-certificate yes"
  [[ -n "${BACKUP_FTP_CA_FILE:-}" ]] && LFTP_TLS+="; set ssl:ca-file \"$BACKUP_FTP_CA_FILE\""
  lftp -e "$LFTP_TLS; put $FILE -o $(basename "$FILE"); bye" "$BACKUP_FTP_URL" \
    && lftp -e "$LFTP_TLS; cat $(basename "$FILE"); bye" "$BACKUP_FTP_URL" \
       | sha256sum | awk '{print $1}' | { read g; verify_sha "$g" ftp; } \
    || { status[ftp]="upload-failed"; fail=1; }
fi

# --- OneDrive (rclone) ----------------------------------------------------
if [[ -n "${BACKUP_ONEDRIVE_REMOTE:-}" ]]; then
  echo "==> OneDrive upload"
  rclone copy "$FILE" "$BACKUP_ONEDRIVE_REMOTE" --checksum \
    && rclone cat "$BACKUP_ONEDRIVE_REMOTE/$(basename "$FILE")" \
       | sha256sum | awk '{print $1}' | { read g; verify_sha "$g" onedrive; } \
    || { status[onedrive]="upload-failed"; fail=1; }
fi

# --- Report ---------------------------------------------------------------
report="backup $LABEL $TS  sha256=${SHA:0:12}"
for k in "${!status[@]}"; do report+="  $k=${status[$k]}"; done
echo "==> $report"

# POST result to app so admin UI sees status (BACKUP_CRON_SECRET-guarded)
if [[ -n "${APP_BACKUP_HOOK_URL:-}" && -n "${BACKUP_CRON_SECRET:-}" ]]; then
  curl -fsS -X POST "$APP_BACKUP_HOOK_URL" \
    -H "Authorization: Bearer $BACKUP_CRON_SECRET" \
    -H 'Content-Type: application/json' \
    -d "{\"label\":\"$LABEL\",\"ts\":\"$TS\",\"sha256\":\"$SHA\",\"size\":$(stat -c%s "$FILE"),\"destinations\":$(printf '%s\n' "${!status[@]}" | jq -R . | jq -sc 'map(. )'),\"status\":$(printf '%s\n' "${status[@]}" | jq -R . | jq -sc .),\"ok\":$([[ $fail -eq 0 ]] && echo true || echo false)}" || true
fi

# --- Local retention -----------------------------------------------------
# Prune local dumps + checksums older than BACKUP_RETENTION_DAYS (default 30)
# so $BACKUP_DIR doesn't fill the host disk. Remote copies keep their own
# lifecycle policies (S3 lifecycle rules, OneDrive recycle bin, etc.).
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
REMOTE_RETENTION_DAYS="${BACKUP_REMOTE_RETENTION_DAYS:-90}"
if [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] && (( RETENTION_DAYS > 0 )); then
  echo "==> Pruning local backups older than ${RETENTION_DAYS} days from $BACKUP_DIR"
  find "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'que-*.sql.gz' -o -name 'que-*.sql.gz.sha256' \) \
    -mtime "+${RETENTION_DAYS}" -print -delete || true
fi

# --- Remote retention ----------------------------------------------------
# Prune remote copies older than BACKUP_REMOTE_RETENTION_DAYS (default 90).
# S3 lifecycle rules are preferred when available; this is a safe fallback.
if [[ "$REMOTE_RETENTION_DAYS" =~ ^[0-9]+$ ]] && (( REMOTE_RETENTION_DAYS > 0 )); then
  if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
    echo "==> Pruning S3 objects older than ${REMOTE_RETENTION_DAYS} days"
    cutoff=$(date -u -d "${REMOTE_RETENTION_DAYS} days ago" +%s)
    AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_KEY" \
      aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "${BACKUP_S3_REGION:-auto}" \
          s3api list-objects-v2 --bucket "$BACKUP_S3_BUCKET" \
          --query 'Contents[?starts_with(Key, `que-`)].[Key,LastModified]' --output text 2>/dev/null \
      | while read -r key ts; do
          [[ -z "$key" ]] && continue
          obj_epoch=$(date -u -d "$ts" +%s 2>/dev/null || echo 0)
          if (( obj_epoch > 0 && obj_epoch < cutoff )); then
            echo "    delete s3://$BACKUP_S3_BUCKET/$key"
            AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_KEY" \
              aws --endpoint-url "$BACKUP_S3_ENDPOINT" --region "${BACKUP_S3_REGION:-auto}" \
                  s3 rm "s3://$BACKUP_S3_BUCKET/$key" >/dev/null || true
          fi
        done
  fi
  if [[ -n "${BACKUP_ONEDRIVE_REMOTE:-}" ]]; then
    echo "==> Pruning OneDrive files older than ${REMOTE_RETENTION_DAYS} days"
    rclone delete --min-age "${REMOTE_RETENTION_DAYS}d" \
      --include 'que-*.sql.gz*' "$BACKUP_ONEDRIVE_REMOTE" || true
  fi
fi

if [[ $fail -ne 0 ]]; then notify ":x: $report"; exit 1; fi
notify ":floppy_disk: $report"

