#!/usr/bin/env bash
# scripts/deploy-worker.sh — Host-side daemon. Polls the app DB for queued updates
# triggered by super-admin in the UI, runs the atomic deploy, writes status back.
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

while true; do
  row=$(psql -At -F'|' "$DATABASE_URL" -c "$claim_sql" 2>/dev/null || true)
  if [[ -n "$row" ]]; then
    id="${row%%|*}"; tag="${row##*|}"
    echo "[$(date -Is)] running deploy id=$id tag=$tag"
    if "$ROOT/current/scripts/update.sh" "$tag"; then
      psql "$DATABASE_URL" -c "UPDATE system_updates SET status='success', finished_at=now() WHERE id='$id'"
    else
      psql "$DATABASE_URL" -c "UPDATE system_updates SET status='failed', finished_at=now(), error='deploy script failed (auto-rollback ran)' WHERE id='$id'"
    fi
  else
    sleep "$INTERVAL"
  fi
done
