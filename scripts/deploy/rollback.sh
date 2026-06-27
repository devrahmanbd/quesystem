#!/usr/bin/env bash
# scripts/deploy/rollback.sh — Instant rollback by flipping the `current` symlink.
# No rebuild, no install, no downtime — the previous release directory is still on disk.
#
# Usage:
#   sudo -u que ./scripts/deploy/rollback.sh                 # previous release
#   sudo -u que ./scripts/deploy/rollback.sh v1.2.0          # specific tag

set -Eeuo pipefail
ROOT="${APP_ROOT:-/srv/que}"
SERVICE="${SERVICE:-que}"
TARGET="${1:-}"

if [[ -z "$TARGET" ]]; then
  CUR="$(basename "$(readlink -f "$ROOT/current")")"
  TARGET="$(ls -1dt "$ROOT"/releases/*/ | awk -F/ '{print $(NF-1)}' | grep -v "^$CUR$" | head -n1)"
  [[ -n "$TARGET" ]] || { echo "no previous release found"; exit 1; }
fi

REL="$ROOT/releases/$TARGET"
[[ -d "$REL" ]] || { echo "release $TARGET not on disk"; exit 1; }

ln -sfn "$REL" "$ROOT/current.new"
mv -Tf "$ROOT/current.new" "$ROOT/current"
systemctl reload "$SERVICE"
echo "Rolled back to $TARGET (atomic)"
