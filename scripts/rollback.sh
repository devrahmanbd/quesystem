#!/usr/bin/env bash
# scripts/rollback.sh — Manual rollback to a previous git tag or commit.
# Usage: sudo ./scripts/rollback.sh <git-tag-or-sha>
set -Eeuo pipefail
TARGET="${1:?usage: rollback.sh <tag-or-sha>}"
APP_DIR="${APP_DIR:-/srv/que}"
SERVICE="${SERVICE:-que}"
cd "$APP_DIR"
git fetch --tags --prune
git checkout --force "$TARGET"
bun install --frozen-lockfile
bun run build
systemctl restart "$SERVICE"
echo "Rolled back to $TARGET"
