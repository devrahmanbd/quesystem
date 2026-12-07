#!/usr/bin/env bash
# QUE — One-shot deployment script for Ubuntu 24.04 LTS
# Usage:   sudo bash scripts/deploy/deploy-ubuntu.sh <domain> <admin-email>
# Example: sudo bash scripts/deploy/deploy-ubuntu.sh app.example.com ops@example.com
#
# What it does:
#   1. Installs Node 22 and pnpm via Corepack, then nginx, certbot, UFW, PostgreSQL client, Git, and jq.
#   2. Creates the `que` service user + /opt/que release layout (releases/, shared/, current symlink).
#   3. Clones (or updates) the repo, runs a locked pnpm install and the verified Node SSR build.
#   4. Installs a systemd unit (`que.service`) that runs the SSR bundle on port 8080.
#   5. Installs the atomic deploy worker (`que-deploy-worker.service`) that polls `system_updates`.
#   6. Configures nginx as a TLS reverse proxy and provisions a Let's Encrypt cert.
#   7. Opens firewall ports 22/80/443, enables fail2ban, and starts everything.
#
# Re-running is safe: existing installs are upgraded, certs are renewed, and the
# active release is swapped atomically (rollback handled by the deploy worker).

set -euo pipefail

DOMAIN="${1:?usage: deploy-ubuntu.sh <domain> <admin-email>}"
EMAIL="${2:?usage: deploy-ubuntu.sh <domain> <admin-email>}"
REPO_URL="${REPO_URL:-https://github.com/devrahmanbd/quesystem.git}"
BRANCH="${BRANCH:-main}"
APP_USER="que"
APP_ROOT="/opt/que"
ENV_FILE="$APP_ROOT/shared/.env"
PORT="${PORT:-8080}"

log()  { printf "\033[1;36m[deploy]\033[0m %s\n" "$*"; }
fail() { printf "\033[1;31m[deploy]\033[0m %s\n" "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Run as root (sudo)."
[[ -f /etc/os-release ]] && . /etc/os-release
[[ "${VERSION_ID:-}" == "24.04" ]] || log "Warning: tested on Ubuntu 24.04 (detected ${VERSION_ID:-unknown})."

############################################
# 1. System packages
############################################
log "Installing system dependencies"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg git jq ufw fail2ban nginx \
  postgresql-client unzip build-essential python3 acl

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v)" != v22.* ]]; then
  log "Installing Node.js 22 (NodeSource)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
command -v corepack >/dev/null 2>&1 || fail "Node.js Corepack is required for pinned pnpm"
corepack enable
corepack prepare pnpm@9.15.5 --activate
command -v pnpm >/dev/null 2>&1 || fail "pnpm activation failed"

if ! command -v certbot >/dev/null 2>&1; then
  log "Installing certbot"
  apt-get install -y certbot python3-certbot-nginx
fi

############################################
# 2. Service user + release layout
############################################
if ! id "$APP_USER" >/dev/null 2>&1; then
  log "Creating user $APP_USER"
  useradd --system --create-home --home-dir "/home/$APP_USER" --shell /usr/sbin/nologin "$APP_USER"
fi

mkdir -p "$APP_ROOT"/{releases,shared,backups,logs}
chown -R "$APP_USER:$APP_USER" "$APP_ROOT"

if [[ ! -f "$ENV_FILE" ]]; then
  log "Seeding empty $ENV_FILE — fill in secrets before first boot"
  cat >"$ENV_FILE" <<'EOF'
NODE_ENV=production
PORT=8080
PROJECT_NAME=que
# Supabase
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
# SMTP
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
# Cron / metrics
BACKUP_CRON_SECRET=
NOTIFICATIONS_CRON_SECRET=
METRICS_TOKEN=
# Observability
SENTRY_DSN=
EOF
  chmod 600 "$ENV_FILE"
  chown "$APP_USER:$APP_USER" "$ENV_FILE"
fi

############################################
# 3. Fetch + build new release
############################################
RELEASE_TS="$(date -u +%Y%m%d%H%M%S)"
RELEASE_DIR="$APP_ROOT/releases/$RELEASE_TS"
log "Building release $RELEASE_TS"
sudo -u "$APP_USER" git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$RELEASE_DIR"
ln -sfn "$ENV_FILE" "$RELEASE_DIR/.env"

pushd "$RELEASE_DIR" >/dev/null
sudo -u "$APP_USER" pnpm install --frozen-lockfile
sudo -u "$APP_USER" pnpm run build:production
popd >/dev/null

# Atomic swap
ln -sfn "$RELEASE_DIR" "$APP_ROOT/current.new"
mv -Tf "$APP_ROOT/current.new" "$APP_ROOT/current"
log "Active release → $RELEASE_DIR"

# Keep last 5 releases
ls -1dt "$APP_ROOT"/releases/* | tail -n +6 | xargs -r rm -rf

############################################
# 4. systemd: app + deploy worker
############################################
cat >/etc/systemd/system/que.service <<EOF
[Unit]
Description=QUE app (SSR)
After=network.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_ROOT/current
EnvironmentFile=$ENV_FILE
Environment=RUNTIME=node
Environment=HOST=127.0.0.1
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=always
RestartSec=3
StandardOutput=append:$APP_ROOT/logs/app.log
StandardError=append:$APP_ROOT/logs/app.err.log
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF

if [[ -x "$APP_ROOT/current/scripts/deploy/deploy-worker.sh" ]]; then
  cat >/etc/systemd/system/que-deploy-worker.service <<EOF
[Unit]
Description=QUE atomic deploy worker
After=que.service

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_ROOT
EnvironmentFile=$ENV_FILE
Environment=APP_ROOT=$APP_ROOT
ExecStart=/bin/bash $APP_ROOT/current/scripts/deploy/deploy-worker.sh
Restart=always
RestartSec=5
StandardOutput=append:$APP_ROOT/logs/worker.log
StandardError=append:$APP_ROOT/logs/worker.err.log

[Install]
WantedBy=multi-user.target
EOF
fi

systemctl daemon-reload
systemctl enable --now que.service
[[ -f /etc/systemd/system/que-deploy-worker.service ]] && systemctl enable --now que-deploy-worker.service

############################################
# 5. nginx + TLS
############################################
cat >/etc/nginx/sites-available/que.conf <<EOF
server {
  listen 80;
  server_name $DOMAIN;
  client_max_body_size 25m;

  # ACME challenge handled by certbot
  location /.well-known/acme-challenge/ { root /var/www/html; }

  location / {
    proxy_pass         http://127.0.0.1:$PORT;
    proxy_http_version 1.1;
    proxy_set_header   Host \$host;
    proxy_set_header   X-Real-IP \$remote_addr;
    proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header   X-Forwarded-Proto \$scheme;
    proxy_set_header   Upgrade \$http_upgrade;
    proxy_set_header   Connection "upgrade";
    proxy_read_timeout 60s;
  }
}
EOF
ln -sfn /etc/nginx/sites-available/que.conf /etc/nginx/sites-enabled/que.conf
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

log "Requesting Let's Encrypt certificate for $DOMAIN"
certbot --nginx --non-interactive --agree-tos --redirect -m "$EMAIL" -d "$DOMAIN" || \
  log "Certbot failed — DNS for $DOMAIN must point to this server before TLS works."

systemctl enable --now certbot.timer

############################################
# 6. Firewall + fail2ban
############################################
log "Configuring UFW + fail2ban"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
yes | ufw enable >/dev/null || true
systemctl enable --now fail2ban

############################################
# 7. Health check
############################################
sleep 3
if curl -fsS "http://127.0.0.1:$PORT/api/public/healthz" >/dev/null; then
  log "✅ App is up at https://$DOMAIN"
else
  log "⚠ App started but /api/public/healthz is not responding yet — check 'journalctl -u que -n 100'"
fi

cat <<EOF

────────────────────────────────────────────
QUE deployment complete.

Next steps:
  1. Edit secrets:    sudo -u $APP_USER nano $ENV_FILE
                      sudo systemctl restart que
  2. View logs:       sudo journalctl -u que -f
                      tail -f $APP_ROOT/logs/app.log
  3. Rollback:        Dashboard → Admin → System (atomic swap),
                      or  ln -sfn <previous-release> $APP_ROOT/current && systemctl restart que
  4. Renewals:        certbot renews automatically via certbot.timer.
────────────────────────────────────────────
EOF
