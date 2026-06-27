#!/usr/bin/env bash
# QUE-2026 §5.10 — Restrict imgproxy filesystem root.
#
# Default self-hosted Supabase compose sets IMGPROXY_LOCAL_FILESYSTEM_ROOT=/,
# which lets a crafted /local/... URL read arbitrary host files mounted into
# the container. Pin it to the storage volume only.
#
# Idempotent. Re-running is safe.
set -euo pipefail

OVR="${OVR:-/opt/supabase/docker/docker-compose.override.yml}"
SAFE_ROOT="${SAFE_ROOT:-/var/lib/storage}"

log() { printf "\033[1;36m[5.10]\033[0m %s\n" "$*"; }

mkdir -p "$(dirname "$OVR")"
[ -f "$OVR" ] || printf "services:\n" > "$OVR"

if grep -q "=== 5.10 imgproxy root" "$OVR"; then
  log "override already contains 5.10 block — leaving as-is"
else
  cat >> "$OVR" <<YAML

  # === 5.10 imgproxy root (do not edit marker line) ===
  imgproxy:
    environment:
      IMGPROXY_LOCAL_FILESYSTEM_ROOT: "${SAFE_ROOT}"
      IMGPROXY_ENFORCE_WEBP: "true"
      IMGPROXY_MAX_SRC_RESOLUTION: "50"
  # === end 5.10 ===
YAML
  log "appended imgproxy filesystem-root override → ${SAFE_ROOT}"
fi

chmod 600 "$OVR"
log "recreating imgproxy container…"
( cd "$(dirname "$OVR")" && docker compose up -d --force-recreate imgproxy ) || \
  log "WARN: 'docker compose up' failed; run it manually from $(dirname "$OVR")"

log "done."
