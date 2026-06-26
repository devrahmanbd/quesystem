#!/usr/bin/env bash
# scripts/update.sh — Zero-downtime atomic deploy via symlink swap.
#
# Layout on the host:
#   /srv/que/
#     repo/                 bare-ish git checkout (origin)
#     releases/
#       v1.2.0/             full build for that tag
#       v1.2.1/
#     current  -> releases/v1.2.1    (atomic symlink; this is what systemd serves)
#     shared/                .env, uploads, logs (survive deploys)
#
# systemd unit `que.service` runs from /srv/que/current and supports `systemctl reload que`
# (SIGHUP → graceful worker reload, no dropped connections).
#
# Usage: sudo -u que ./scripts/update.sh <git-tag>

set -Eeuo pipefail
TAG="${1:?usage: update.sh <git-tag>}"
ROOT="${APP_ROOT:-/srv/que}"
SERVICE="${SERVICE:-que}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8080/api/public/healthz}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
LOG="$ROOT/shared/log/deploy-$(date +%Y%m%d-%H%M%S).log"
mkdir -p "$ROOT/releases" "$ROOT/shared/log"
exec > >(tee -a "$LOG") 2>&1

REL="$ROOT/releases/$TAG"
PREV="$(readlink -f "$ROOT/current" 2>/dev/null || true)"

notify() { [[ -n "${SLACK_WEBHOOK:-}" ]] && curl -fsS -X POST -H 'Content-Type: application/json' \
  -d "{\"text\":\"[que/deploy] $*\"}" "$SLACK_WEBHOOK" >/dev/null || true; }

cleanup_fail() {
  notify ":rotating_light: Deploy $TAG failed — rolling back to $(basename "$PREV")"
  if [[ -n "$PREV" && -d "$PREV" ]]; then
    ln -sfn "$PREV" "$ROOT/current.new" && mv -Tf "$ROOT/current.new" "$ROOT/current"
    systemctl reload "$SERVICE" || systemctl restart "$SERVICE"
  fi
  rm -rf "$REL"
  exit 1
}
trap cleanup_fail ERR

# 1. Pre-deploy DB snapshot — so rollback can include data if migrations land
if [[ -x "$ROOT/current/scripts/backup-sync.sh" ]]; then
  echo "==> Pre-deploy backup"
  "$ROOT/current/scripts/backup-sync.sh" "pre-deploy-$TAG" || \
    { echo "pre-deploy backup failed — aborting"; exit 1; }
fi

# 2. Build new release in isolation — production is untouched
echo "==> Preparing release $TAG"
git -C "$ROOT/repo" fetch --tags --prune
git -C "$ROOT/repo" worktree add --force "$REL" "tags/$TAG"

ln -s "$ROOT/shared/.env"      "$REL/.env"
ln -s "$ROOT/shared/uploads"   "$REL/uploads" 2>/dev/null || true

cd "$REL"
bun install --frozen-lockfile
bun run build

# 3. Migrations (must be backward-compatible — see docs/MIGRATIONS.md)
if [[ -f "$REL/scripts/migrate.sh" ]]; then "$REL/scripts/migrate.sh"; fi


# 3. Warm the new build on a side port and health-check BEFORE flipping
WARM_PORT="${WARM_PORT:-8090}"
PORT=$WARM_PORT bun run start &
WARM_PID=$!
trap 'kill $WARM_PID 2>/dev/null; cleanup_fail' ERR
for i in $(seq 1 20); do
  curl -fsS --max-time 3 "http://127.0.0.1:$WARM_PORT/api/public/healthz" >/dev/null && break
  sleep 1
  [[ $i -eq 20 ]] && false
done
kill "$WARM_PID" 2>/dev/null || true
wait "$WARM_PID" 2>/dev/null || true

# 4. ATOMIC SWAP — single rename, no downtime
echo "==> Swapping symlink to $TAG"
ln -sfn "$REL" "$ROOT/current.new"
mv -Tf "$ROOT/current.new" "$ROOT/current"

# 5. Graceful reload (SIGHUP). systemd unit must declare ExecReload=/bin/kill -HUP $MAINPID
systemctl reload "$SERVICE"

# 6. Post-swap health gate — 3 consecutive successes or rollback
ok=0
for i in $(seq 1 15); do
  if curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null; then
    ok=$((ok+1)); [[ $ok -ge 3 ]] && break
  else ok=0; fi
  sleep 1
done
[[ $ok -ge 3 ]] || false

# 7. Prune old releases
ls -1dt "$ROOT"/releases/*/ | tail -n +"$((KEEP_RELEASES+1))" | xargs -r rm -rf

trap - ERR
notify ":white_check_mark: Deployed $TAG (prev $(basename "${PREV:-none}"))"
echo "==> Done."
