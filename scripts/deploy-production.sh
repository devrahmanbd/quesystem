#!/usr/bin/env bash
# QUE production deployment helper.
# Run only on the production server after setting APP_DIR and confirming backups.
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/quesystem2}"
SERVICE_NAME="${SERVICE_NAME:-que}"
BRANCH="${BRANCH:-main}"

log() {
  printf '[que-deploy] %s\n' "$*"
}

fail() {
  printf '[que-deploy] ERROR: %s\n' "$*" >&2
  exit 1
}

[[ -d "$APP_DIR/.git" ]] || fail "APP_DIR is not a git checkout: $APP_DIR"
command -v node >/dev/null || fail "Node.js is required"
command -v pnpm >/dev/null || fail "pnpm is required"
command -v systemctl >/dev/null || fail "systemd is required"

cd "$APP_DIR"

if [[ -n "$(git status --porcelain)" ]]; then
  fail "working tree is not clean; commit or stash server-local changes before deployment"
fi

log "Fetching $BRANCH"
git fetch --prune origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

log "Installing locked dependencies"
pnpm install --frozen-lockfile

log "Building the production application"
rm -rf .output node_modules/.nitro .tanstack
NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build

if [[ -f patch_chunks.py ]]; then
  log "Applying the optional chunk compatibility patch"
  python3 patch_chunks.py || log "Chunk patch was not applicable; continuing"
fi

[[ -f .output/server/index.mjs ]] || fail "production build did not produce .output/server/index.mjs"

log "Restarting $SERVICE_NAME"
sudo systemctl restart "$SERVICE_NAME"
sleep 3
sudo systemctl is-active --quiet "$SERVICE_NAME" || {
  sudo journalctl -u "$SERVICE_NAME" -n 80 --no-pager
  fail "$SERVICE_NAME did not become active"
}

log "Deployment complete at $(git rev-parse --short HEAD)"
