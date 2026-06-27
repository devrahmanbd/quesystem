#!/usr/bin/env bash
# scripts/deploy/deploy-worker.sh — Host-side daemon. Polls the app DB for queued jobs
# enqueued by the super-admin UI: deploys, rollbacks, backups, restores.
# Streams logs + per-stage progress back into the system_updates row so the
# admin dashboard can render a live progress panel.
#
# systemd unit (que-deploy.service, Restart=always):
#   [Service]
#   User=que
#   EnvironmentFile=/srv/que/shared/.env
#   ExecStart=/srv/que/current/scripts/deploy/deploy-worker.sh
# Requires DATABASE_URL in env.

set -Eeuo pipefail
ROOT="${APP_ROOT:-/srv/que}"
INTERVAL="${POLL_INTERVAL:-5}"
LOG_DIR="${LOG_DIR:-$ROOT/shared/log}"
mkdir -p "$LOG_DIR"

psql_q() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At "$@"; }

claim_sql="
  WITH c AS (
    SELECT id, target_tag FROM system_updates
    WHERE status = 'queued'
    ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  UPDATE system_updates s
     SET status='running', started_at=now(),
         kind = CASE
           WHEN s.target_tag LIKE '__rollback__:%' THEN 'rollback'
           WHEN s.target_tag LIKE '__backup__%'    THEN 'backup'
           WHEN s.target_tag LIKE '__restore__:%'  THEN 'restore'
           ELSE 'deploy' END
    FROM c WHERE s.id = c.id
    RETURNING s.id, s.target_tag;
"

set_progress() {
  # set_progress <id> <stage> <state>   (state in: pending|running|ok|failed|skipped)
  psql_q -c "UPDATE system_updates
             SET progress = COALESCE(progress,'{}'::jsonb) || jsonb_build_object('$2','$3')
             WHERE id='$1'" >/dev/null
}

flush_log() {
  # append the *new* tail of the log file into the DB row
  local id="$1" file="$2" offset_file="$3"
  local off=0
  [[ -f "$offset_file" ]] && off=$(cat "$offset_file")
  local size
  size=$(stat -c%s "$file" 2>/dev/null || echo 0)
  if (( size > off )); then
    local chunk
    chunk=$(tail -c +$((off+1)) "$file" | head -c 32000 | sed "s/'/''/g")
    psql_q -c "UPDATE system_updates SET log = left(log || '$chunk', 200000) WHERE id='$id'" >/dev/null || true
    echo "$size" > "$offset_file"
  fi
}

finish() {
  local id="$1" status="$2" err="${3:-}"
  psql_q -c "UPDATE system_updates
             SET status='$status', finished_at=now(),
                 error=NULLIF('$(printf '%s' "$err" | sed "s/'/''/g")','')
             WHERE id='$id'" >/dev/null
}

# Tail a running command, streaming output to file AND periodically to DB.
run_streamed() {
  local id="$1"; shift
  local log="$LOG_DIR/job-$id.log"
  local off="$LOG_DIR/job-$id.off"
  : > "$log"; : > "$off"
  ( "$@" >>"$log" 2>&1 ) &
  local pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    flush_log "$id" "$log" "$off"
    sleep 2
  done
  wait "$pid"
  local rc=$?
  flush_log "$id" "$log" "$off"
  return $rc
}

run_job() {
  local id="$1" tag="$2"

  case "$tag" in
    __rollback__:*)
      set_progress "$id" swap running
      local target="${tag#__rollback__:}"
      if run_streamed "$id" "$ROOT/current/scripts/deploy/rollback.sh" $target; then
        set_progress "$id" swap ok; finish "$id" "rolled_back"
      else
        set_progress "$id" swap failed; finish "$id" "failed" "rollback failed"
      fi ;;

    __backup__*)
      set_progress "$id" backup running
      local label="${tag#__backup__:}"; label="${label:-manual}"
      if run_streamed "$id" "$ROOT/current/scripts/backup/backup-sync.sh" "$label"; then
        set_progress "$id" backup ok; finish "$id" "success"
      else
        set_progress "$id" backup failed; finish "$id" "failed" "backup failed"
      fi ;;

    __restore__:*)
      set_progress "$id" restore running
      local src="${tag#__restore__:}"
      if RESTORE_CONFIRM=RESTORE run_streamed "$id" "$ROOT/current/scripts/backup/restore.sh" "$src"; then
        set_progress "$id" restore ok; finish "$id" "success"
      else
        set_progress "$id" restore failed; finish "$id" "failed" "restore failed"
      fi ;;

    *)
      # Deploy: stages are emitted by update.sh as `STAGE:<name>:<state>` lines.
      # The worker tails the log and translates those markers into progress JSON.
      local log="$LOG_DIR/job-$id.log"
      local off="$LOG_DIR/job-$id.off"
      : > "$log"; : > "$off"
      (
        JOB_ID="$id" "$ROOT/current/scripts/deploy/update.sh" "$tag" >>"$log" 2>&1
      ) &
      local pid=$!
      while kill -0 "$pid" 2>/dev/null; do
        flush_log "$id" "$log" "$off"
        # parse new STAGE: markers
        grep -oE '^STAGE:[a-z_]+:[a-z_]+' "$log" 2>/dev/null | tail -20 | while IFS=: read -r _ stage state; do
          set_progress "$id" "$stage" "$state"
        done
        sleep 2
      done
      wait "$pid"; local rc=$?
      flush_log "$id" "$log" "$off"
      grep -oE '^STAGE:[a-z_]+:[a-z_]+' "$log" 2>/dev/null | while IFS=: read -r _ stage state; do
        set_progress "$id" "$stage" "$state"
      done
      if (( rc == 0 )); then finish "$id" "success"
      else finish "$id" "failed" "deploy failed (auto-rollback ran, see $log)"; fi ;;
  esac
}

while true; do
  row=$(psql_q -F'|' -c "$claim_sql" 2>/dev/null || true)
  if [[ -n "$row" ]]; then
    id="${row%%|*}"; tag="${row##*|}"
    run_job "$id" "$tag" || finish "$id" "failed" "worker exception"
  else
    sleep "$INTERVAL"
  fi
done
