#!/usr/bin/env bash
# scripts/update.sh — Self-update from a git release tag with health-gated auto-rollback.
# Run on the host (NOT inside the Cloudflare Worker). Triggered manually or by super-admin via SSH/systemd.
#
# Usage:  sudo ./scripts/update.sh <git-tag>
# Env:    APP_DIR=/srv/que  HEALTH_URL=https://app.example.com/api/public/healthz
#         BACKUP_BEFORE=1   SLACK_WEBHOOK=...   (optional)

set -Eeuo pipefail

TAG="${1:?usage: update.sh <git-tag>}"
APP_DIR="${APP_DIR:-/srv/que}"
HEALTH_URL="${HEALTH_URL:-http://localhost:8080/api/public/healthz}"
HEALTH_RETRIES="${HEALTH_RETRIES:-15}"
HEALTH_DELAY="${HEALTH_DELAY:-4}"
SERVICE="${SERVICE:-que}"           # systemd unit name
LOG_DIR="${LOG_DIR:-/var/log/que}"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/update-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG") 2>&1

notify() { [[ -n "${SLACK_WEBHOOK:-}" ]] && curl -fsS -X POST -H 'Content-Type: application/json' \
  -d "{\"text\":\"[que/update] $*\"}" "$SLACK_WEBHOOK" || true; }

cd "$APP_DIR"
PREV_TAG="$(git rev-parse --short HEAD)"
echo "==> Current: $PREV_TAG   Target: $TAG"
notify "Updating $PREV_TAG -> $TAG"

# 1. Optional pre-update backup snapshot
if [[ "${BACKUP_BEFORE:-1}" == "1" ]]; then
  ./scripts/backup-sync.sh pre-update || { notify "Pre-update backup failed; aborting"; exit 2; }
fi

rollback() {
  local reason="$1"
  notify ":rotating_light: Rollback to $PREV_TAG ($reason)"
  git checkout --force "$PREV_TAG"
  bun install --frozen-lockfile
  bun run build
  systemctl restart "$SERVICE"
  notify "Rollback complete"
  exit 1
}
trap 'rollback "script error"' ERR

# 2. Fetch + checkout the tag
git fetch --tags --prune
git checkout --force "tags/$TAG"

# 3. Install + migrate + build
bun install --frozen-lockfile
if [[ -f scripts/migrate.sh ]]; then ./scripts/migrate.sh || rollback "migration failed"; fi
bun run build

# 4. Restart service
systemctl restart "$SERVICE"

# 5. Health gate — N consecutive successes required
ok=0
for i in $(seq 1 "$HEALTH_RETRIES"); do
  if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null; then
    ok=$((ok+1)); echo "  health OK ($ok)"
    [[ $ok -ge 3 ]] && break
  else
    ok=0; echo "  health fail ($i/$HEALTH_RETRIES)"
  fi
  sleep "$HEALTH_DELAY"
done
[[ $ok -ge 3 ]] || rollback "health check failed"

trap - ERR
notify ":white_check_mark: Updated to $TAG"
echo "==> Done."
