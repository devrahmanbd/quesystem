#!/usr/bin/env bash
# scripts/deploy-worker.sh — Host-side daemon. Polls the app DB for queued jobs
# triggered by super-admin in the UI: deploys, rollbacks, backups, restores.
# WordPress-style: the worker performs the destructive action, the app only
# enqueues. The Worker runtime never shells out.
#
# Run as a systemd service (que-deploy.service, Restart=always) on the host:
#   [Service]
#   User=que
#   EnvironmentFile=/srv/que/shared/.env
#   ExecStart=/srv/que/current/scripts/deploy-worker.sh
#
# Requires DATABASE_URL in the environment.

set -Eeuo pipefail
ROOT="${APP_ROOT:-/srv/que}"
INTERVAL="${POLL_INTERVAL:-5}"
LOG_DIR="${LOG_DIR:-$ROOT/shared/log}"
mkdir -p "$LOG_DIR"

claim_sql="
  WITH c AS (
    SELECT id, target_tag FROM system_updates
    WHERE status = 'queued'
    ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  UPDATE system_updates s SET status='running', started_at=now()
  FROM c WHERE s.id = c.id
  RETURNING s.id, s.target_tag;
"

finish() {
  local id="$1" status="$2" err="${3:-}"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
    "UPDATE system_updates SET status='$status', finished_at=now(), error=NULLIF('$(printf '%s' "$err" | sed "s/'/''/g")','') WHERE id='$id'"
}

run_job() {
  local id="$1" tag="$2"
  local log="$LOG_DIR/job-$id.log"
  echo "[$(date -Is)] running id=$id tag=$tag" | tee -a "$log"

  case "$tag" in
    __rollback__:*)
      local target="${tag#__rollback__:}"
      if "$ROOT/current/scripts/rollback.sh" $target >>"$log" 2>&1; then
        finish "$id" "rolled_back"
      else
        finish "$id" "failed" "rollback failed (see $log)"
      fi
      ;;
    __backup__*)
      local label="${tag#__backup__:}"; label="${label:-manual}"
      if "$ROOT/current/scripts/backup-sync.sh" "$label" >>"$log" 2>&1; then
        finish "$id" "success"
      else
        finish "$id" "failed" "backup failed (see $log)"
      fi
      ;;
    __restore__:*)
      local src="${tag#__restore__:}"
      # Non-interactive restore — pass RESTORE confirmation via env
      if RESTORE_CONFIRM=RESTORE "$ROOT/current/scripts/restore.sh" "$src" >>"$log" 2>&1; then
        finish "$id" "success"
      else
        finish "$id" "failed" "restore failed (see $log)"
      fi
      ;;
    *)
      if "$ROOT/current/scripts/update.sh" "$tag" >>"$log" 2>&1; then
        finish "$id" "success"
      else
        finish "$id" "failed" "deploy failed (auto-rollback ran, see $log)"
      fi
      ;;
  esac
}

while true; do
  row=$(psql -At -F'|' "$DATABASE_URL" -c "$claim_sql" 2>/dev/null || true)
  if [[ -n "$row" ]]; then
    id="${row%%|*}"; tag="${row##*|}"
    run_job "$id" "$tag" || finish "$id" "failed" "worker exception"
  else
    sleep "$INTERVAL"
  fi
done
