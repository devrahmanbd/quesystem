#!/usr/bin/env bash
# scripts/remediate/remediate-2.4-2.7.sh — One-shot fixes for findings 2.4–2.7 on an
# existing self-hosted host that predates the hardened installer.
#
# 2.4  Force FUNCTIONS_VERIFY_JWT=true on Supabase Edge Functions
# 2.5  Install nginx limit_req zones (login/api_auth/api/public) + reload
# 2.6  App-side already fixed in src/routes/auth.tsx (sanitized search params)
# 2.7  Install nightly pg_dump cron wired to scripts/backup/backup-sync.sh
#
# Usage:
#   STACK_DIR=/opt/que-ops \
#   APP_DIR=/opt/saas-launchpad/app \
#   DOMAIN=flamelearner.com \
#   sudo -E ./scripts/remediate/remediate-2.4-2.7.sh
set -Eeuo pipefail

STACK_DIR="${STACK_DIR:-/opt/que-ops}"
APP_DIR="${APP_DIR:-/opt/saas-launchpad/app}"
DOMAIN="${DOMAIN:?DOMAIN required, e.g. flamelearner.com}"
SB_ENV="$STACK_DIR/supabase/docker/.env"
NGX="/etc/nginx"

bold() { printf "\n\033[1m== %s ==\033[0m\n" "$*"; }

# ---------------------------------------------------------------------------
# 2.4 FUNCTIONS_VERIFY_JWT=true
# ---------------------------------------------------------------------------
bold "2.4 Forcing FUNCTIONS_VERIFY_JWT=true"
if [[ -f "$SB_ENV" ]]; then
  cp -a "$SB_ENV" "${SB_ENV}.bak.$(date +%s)"
  if grep -q '^FUNCTIONS_VERIFY_JWT=' "$SB_ENV"; then
    sed -i 's/^FUNCTIONS_VERIFY_JWT=.*/FUNCTIONS_VERIFY_JWT=true/' "$SB_ENV"
  else
    echo 'FUNCTIONS_VERIFY_JWT=true' >> "$SB_ENV"
  fi
  ( cd "$STACK_DIR/supabase/docker" && docker compose up -d functions >/dev/null )
  echo "  -> set; functions container recreated"
else
  echo "  !! $SB_ENV not found — skipping (no self-hosted Supabase here)"
fi

# ---------------------------------------------------------------------------
# 2.5 nginx limit_req zones (apex http{} include)
# ---------------------------------------------------------------------------
bold "2.5 Installing nginx rate-limit zones"
ZONE_FILE="$NGX/conf.d/00-rate-limits.conf"
cat > "$ZONE_FILE" <<'NGINX'
# Managed by remediate-2.4-2.7.sh — do not edit.
limit_req_zone $binary_remote_addr zone=public:10m   rate=60r/s;
limit_req_zone $binary_remote_addr zone=api:10m      rate=30r/s;
limit_req_zone $binary_remote_addr zone=api_auth:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=login:10m    rate=5r/s;
limit_req_status 429;
NGINX

# Attach zones to the app vhost (idempotent — append once before closing })
APP_VHOST="$(grep -lE "server_name[[:space:]]+app\.${DOMAIN}" $NGX/sites-enabled/* 2>/dev/null | head -1 || true)"
if [[ -n "$APP_VHOST" ]] && ! grep -q "# managed-rate-limits" "$APP_VHOST"; then
  cp -a "$APP_VHOST" "${APP_VHOST}.bak.$(date +%s)"
  # Inject limit_req lines at the first `location / {` block.
  python3 - "$APP_VHOST" <<'PY'
import re, sys, pathlib
p = pathlib.Path(sys.argv[1]); t = p.read_text()
inject = (
  "    # managed-rate-limits\n"
  "    limit_req zone=public burst=120 nodelay;\n"
  "    location ~* ^/(auth|login|reset-password) { limit_req zone=login burst=10 nodelay; try_files $uri @app; }\n"
  "    location ~* ^/api/.*/auth        { limit_req zone=api_auth burst=20 nodelay; try_files $uri @app; }\n"
  "    location ~* ^/api/                { limit_req zone=api burst=60 nodelay; try_files $uri @app; }\n"
)
t = re.sub(r"(location\s*/\s*\{\s*\n)", r"\1" + inject, t, count=1)
p.write_text(t)
PY
  echo "  -> patched $APP_VHOST"
fi

nginx -t && systemctl reload nginx
echo "  -> nginx reloaded"

# ---------------------------------------------------------------------------
# 2.7 Nightly pg_dump cron
# ---------------------------------------------------------------------------
bold "2.7 Installing nightly backup cron"
SCRIPT="$APP_DIR/scripts/backup/backup-sync.sh"
if [[ ! -x "$SCRIPT" ]]; then
  echo "  !! $SCRIPT not executable; chmod +x and re-run"
  chmod +x "$SCRIPT" || true
fi
mkdir -p /var/backups/que /var/log/que
ENV_FILE="/etc/que-backup.env"
if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<EOF
# Fill in DATABASE_URL and any destination credentials, then chmod 600.
DATABASE_URL=postgres://postgres:CHANGE_ME@127.0.0.1:5432/postgres
BACKUP_DIR=/var/backups/que
BACKUP_RETENTION_DAYS=30
BACKUP_REMOTE_RETENTION_DAYS=90
# Optional: BACKUP_S3_*, BACKUP_FTP_URL, BACKUP_ONEDRIVE_REMOTE, SLACK_WEBHOOK
EOF
  chmod 600 "$ENV_FILE"
  echo "  -> wrote $ENV_FILE (edit DATABASE_URL before backups run)"
fi

CRON_FILE="/etc/cron.d/que-backup"
cat > "$CRON_FILE" <<EOF
# Managed by remediate-2.4-2.7.sh
SHELL=/bin/bash
0 3 * * * root set -a; . $ENV_FILE; set +a; $SCRIPT nightly >> /var/log/que/backup.log 2>&1
EOF
chmod 644 "$CRON_FILE"
echo "  -> installed $CRON_FILE (runs 03:00 daily)"

# logrotate so /var/log/que/backup.log doesn't grow unbounded
cat > /etc/logrotate.d/que-backup <<'LR'
/var/log/que/backup.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
LR

bold "Done"
cat <<EOF
Next steps:
  1. Edit $ENV_FILE with the real DATABASE_URL + S3/FTP/OneDrive creds.
  2. Test now:   sudo bash -c 'set -a; . $ENV_FILE; set +a; $SCRIPT manual'
  3. Confirm:    ls -la /var/backups/que && tail /var/log/que/backup.log
  4. 2.6 fix is in src/routes/auth.tsx — deploy the app to pick it up.
EOF
