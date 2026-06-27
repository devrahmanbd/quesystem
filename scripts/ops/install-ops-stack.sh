#!/usr/bin/env bash
# install-ops-stack.sh
# One-shot installer for the QUE ops stack on Ubuntu 22.04/24.04:
#   - Supabase  (self-hosted, docker)         -> supabase.<DOMAIN>
#   - Grafana                                  -> grafana.<DOMAIN>
#   - Prometheus                               -> prometheus.<DOMAIN>
#   - Sentry (self-hosted via getsentry/self-hosted) -> sentry.<DOMAIN>
# Reverse proxy: user picks nginx or openlitespeed.
# TLS: Let's Encrypt via certbot. nginx uses deterministic certonly + webroot
#      per subdomain by default; optional WILDCARD=cloudflare uses DNS-01.
#
# Usage:
#   sudo DOMAIN=example.com EMAIL=admin@example.com PROXY=nginx \
#        bash scripts/ops/install-ops-stack.sh
#
# Optional env:
#   PROXY=nginx|openlitespeed   (default: prompt)
#   SKIP=supabase,sentry        (comma list of components to skip)
#   ONLY=grafana,prometheus     (comma list; overrides SKIP)
#   STACK_DIR=/opt/que-ops      (install root)
#   NO_TLS=1                    (skip certbot; HTTP only — dev/testing only)
#   WILDCARD=cloudflare         (issue one *.DOMAIN cert via DNS-01)
#   CF_API_TOKEN=...            (required when WILDCARD=cloudflare)
#
# Tenant wildcard (in the app, not the installer):
#   Set WILDCARD_BASE_DOMAIN=<DOMAIN> in the app server's runtime env so
#   <slug>.<DOMAIN> resolves to the matching tenant. Pair with a
#   *.<DOMAIN> A record and a wildcard TLS cert (WILDCARD=cloudflare).


set -euo pipefail

# ───────────────────────── helpers ─────────────────────────
log()  { printf "\033[1;36m[ops]\033[0m %s\n" "$*"; }
warn() { printf "\033[1;33m[warn]\033[0m %s\n" "$*"; }
die()  { printf "\033[1;31m[fail]\033[0m %s\n" "$*" >&2; exit 1; }

require_root() { [ "$(id -u)" -eq 0 ] || die "Run as root (sudo)."; }

prompt_default() {
  # prompt_default VAR "Question" "default"
  local __var="$1" __q="$2" __def="${3:-}"
  if [ -n "${!__var:-}" ]; then return; fi
  local __ans
  read -r -p "$__q [${__def}]: " __ans || true
  printf -v "$__var" "%s" "${__ans:-$__def}"
}

contains() {
  # contains haystack_csv needle
  local IFS=,; for x in $1; do [ "$x" = "$2" ] && return 0; done; return 1
}

want() {
  local name="$1"
  if [ -n "${ONLY:-}" ]; then contains "$ONLY" "$name"; return; fi
  if [ -n "${SKIP:-}" ] && contains "$SKIP" "$name"; then return 1; fi
  return 0
}

# ───────────────────────── harden existing nginx ─────────────────────────
# Run with HARDEN=1 to apply security patches to an already-running nginx
# installation without re-installing any components. Scans all existing
# vhosts in /etc/nginx/sites-available/ and injects what's missing.
harden_nginx() {
  require_root
  command -v nginx >/dev/null 2>&1 || die "nginx is not installed"

  local d="/etc/nginx"
  local conf_d="$d/conf.d"
  local snippets="$d/snippets"
  local sites_avail="$d/sites-available"
  local sites_en="$d/sites-enabled"
  local ssl_dir="$d/ssl"
  local aw="${ACME_WEBROOT:-/var/www/letsencrypt}"

  log "Hardening existing nginx installation …"

  # ── 1. server_tokens off ──────────────────────────────────────────
  install -d "$conf_d"
  cat >"$conf_d/server-tokens.conf" <<'EOF'
# Managed by install-ops-stack.sh -- hides nginx version.
server_tokens off;
EOF
  apt-get install -y libnginx-mod-http-headers-more-filter >/dev/null 2>&1 && \
    echo "more_clear_headers Server;" >>"$conf_d/server-tokens.conf"

  # ── 2. Security-headers snippet ──────────────────────────────────
  install -d "$snippets"
  cat >"$snippets/security-headers.conf" <<'EOF'
# Managed by install-ops-stack.sh -- included by every QUE vhost.
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
add_header X-Frame-Options             "SAMEORIGIN" always;
add_header X-Content-Type-Options      "nosniff" always;
add_header Referrer-Policy             "strict-origin-when-cross-origin" always;
add_header Permissions-Policy          "geolocation=(), microphone=(), camera=()" always;
add_header Cross-Origin-Opener-Policy  "same-origin" always;
add_header X-XSS-Protection            "0" always;
EOF

  # ── 3. ACME webroot ──────────────────────────────────────────────
  mkdir -p "$aw/.well-known/acme-challenge"

  # ── 4. Rate-limit zones (conf.d) ─────────────────────────────────
  cat >"$conf_d/ratelimit.conf" <<'EOF'
# Managed by install-ops-stack.sh
limit_req_zone $binary_remote_addr zone=public:10m   rate=60r/s;
limit_req_zone $binary_remote_addr zone=api:10m      rate=30r/s;
limit_req_zone $binary_remote_addr zone=api_auth:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=login:10m    rate=5r/s;
limit_req_status 429;
EOF

  # ── 5. Catch-all default_server (444 + graphql blocking) ────────
  install -d "$ssl_dir"
  if [ ! -f "$ssl_dir/default-reject.crt" ] || [ ! -f "$ssl_dir/default-reject.key" ]; then
    openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
      -keyout "$ssl_dir/default-reject.key" \
      -out "$ssl_dir/default-reject.crt" \
      -subj "/CN=invalid.local" >/dev/null 2>&1
    chmod 600 "$ssl_dir/default-reject.key"
  fi
  local reject_f="$sites_avail/00-default-reject.conf"
  cat >"$reject_f" <<'EOF'
server {
  listen 443 ssl default_server;
  listen [::]:443 ssl default_server;
  server_name _;
  ssl_certificate     /etc/nginx/ssl/default-reject.crt;
  ssl_certificate_key /etc/nginx/ssl/default-reject.key;
  location = /graphql/v1 { return 404; }
  location ^~ /graphql/  { return 404; }
  return 444;
}
EOF
  ln -sf "$reject_f" "$sites_en/00-default-reject.conf"

  # Remove the old stock default if it's still enabled.
  if [ -L "$sites_en/default" ] && [ "$(readlink -f "$sites_en/default")" = "$sites_avail/default" ]; then
    rm "$sites_en/default"
    log "Removed stock default site from sites-enabled"
  fi

  # ── 6. Patch every existing vhost ─────────────────────────────────
  local patched=0
  for f in "$sites_avail"/*.conf; do
    [ -f "$f" ] || continue
    local bn; bn="$(basename "$f")"
    # Skip files we manage ourselves.
    case "$bn" in 00-default-reject*|*-ssl.conf) continue;; esac

    python3 - "$f" "$bn" "$aw" <<'PY' || { warn "Failed to patch $bn — skipping"; continue; }
import re, pathlib, sys

fpath = pathlib.Path(sys.argv[1])
basename = sys.argv[2]
acme_root = sys.argv[3]
orig = fpath.read_text()
out = orig

# Split by server blocks so we can handle each independently.
parts = re.split(r'(\s*server\s*\{)', out)
patched = [parts[0]]  # anything before the first server block
for i in range(1, len(parts), 2):
    prefix = parts[i]      # the "server {" line (with leading whitespace)
    body   = parts[i + 1]  # everything from that point until the next server block
    is_ssl = 'listen 443 ssl' in body
    is_http = 'listen 80' in body and not is_ssl

    if is_ssl:
        # (a) Security-headers snippet after server_name if missing.
        if 'snippets/security-headers.conf' not in body:
            body = re.sub(
                r'(\s+server_name\s+[^;]+;)',
                r'\1\n    include snippets/security-headers.conf;',
                body,
            )
        # (b) Graphql/v1 blocking for supabase vhosts.
        if 'supabase' in basename.lower() and 'graphql/v1' not in body:
            body = re.sub(
                r'\n(\s+)(location / \{)',
                lambda m: '\n' + m.group(1) + 'location = /graphql/v1 { return 404; }\n' +
                          m.group(1) + 'location ^~ /graphql/  { return 404; }\n' +
                          m.group(1) + m.group(2),
                body,
            )

    if is_http and 'acme-challenge' not in body:
        # (c) ACME webroot location after server_name.
        body = re.sub(
            r'(\s+)(listen\s+80[^;]*;)\s*\n(\s+)(server_name\s+[^;]+;)',
            lambda m: m.group(1) + m.group(2) + '\n' +
                      m.group(3) + m.group(4) + '\n' +
                      m.group(3) + 'location ^~ /.well-known/acme-challenge/ {\n' +
                      m.group(3) + '    root ' + acme_root + ';\n' +
                      m.group(3) + '    default_type text/plain;\n' +
                      m.group(3) + '    try_files $uri =404;\n' +
                      m.group(3) + '}',
            body,
        )

    patched.append(prefix + body)

out = ''.join(patched)

if out != orig:
    fpath.write_text(out)
    print(f'patched: {basename}')
    sys.exit(0)   # signal "patched"
sys.exit(2)       # signal "unchanged"
PY
    local rc=$?
    if [ $rc -eq 0 ]; then patched=$((patched+1)); fi
  done

  # ── 7. Reload nginx ──────────────────────────────────────────────
  nginx -t || die "nginx config test FAILED — review /etc/nginx before reloading"
  systemctl reload nginx
  log "nginx reloaded — $patched vhosts patched, security-headers/ratelimit/catch-all active."
}

# ───────────────────────── HARDEN mode ──────────────────────────────
if [ "${HARDEN:-0}" = "1" ]; then
  harden_nginx
  exit 0
fi

# ───────────────────────── preflight ─────────────────────────
require_root
. /etc/os-release 2>/dev/null || die "Cannot detect OS"
case "${VERSION_ID:-}" in 22.04|24.04) : ;; *) warn "Untested Ubuntu $VERSION_ID — continuing"; esac

prompt_default DOMAIN  "Root domain (e.g. example.com)"           ""
[ -n "$DOMAIN" ] || die "DOMAIN is required"
prompt_default EMAIL   "Admin email (Let's Encrypt registration)" "admin@${DOMAIN}"
prompt_default PROXY   "Reverse proxy (nginx|openlitespeed)"      "nginx"
case "$PROXY" in nginx|openlitespeed) : ;; *) die "PROXY must be nginx or openlitespeed";; esac

STACK_DIR="${STACK_DIR:-/opt/que-ops}"
ACME_WEBROOT="${ACME_WEBROOT:-/var/www/letsencrypt}"
mkdir -p "$STACK_DIR"
mkdir -p "$ACME_WEBROOT/.well-known/acme-challenge"

log "Domain        : $DOMAIN"
log "Admin email   : $EMAIL"
log "Reverse proxy : $PROXY"
log "Stack root    : $STACK_DIR"
log "Components    : ${ONLY:-all minus [${SKIP:-}]}"

# ───────────────────────── base packages ─────────────────────────
log "Installing base packages…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg lsb-release ufw git jq openssl python3-pip python3-yaml wget

# Docker (Sentry & Supabase need it)
if ! command -v docker >/dev/null 2>&1; then
  log "Installing Docker Engine…"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" >/etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
fi

# Firewall
ufw allow OpenSSH >/dev/null 2>&1 || true
ufw allow 80/tcp  >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
yes | ufw enable >/dev/null 2>&1 || true

# ───────────────────────── reverse proxy install ─────────────────────────
if [ "$PROXY" = "nginx" ]; then
  log "Installing nginx + certbot…"
  apt-get install -y nginx certbot python3-certbot-nginx apache2-utils
  systemctl enable --now nginx

  # 9.10 — suppress nginx version banner in Server header + error pages.
  cat >/etc/nginx/conf.d/server-tokens.conf <<'EOF'
# Managed by install-ops-stack.sh — hides nginx version (QUE-2026-010).
server_tokens off;
more_clear_headers Server;
EOF
  # `more_clear_headers` is a no-op without headers-more; tolerate absence.
  apt-get install -y libnginx-mod-http-headers-more-filter >/dev/null 2>&1 || \
    sed -i '/more_clear_headers/d' /etc/nginx/conf.d/server-tokens.conf

  # Shared security headers — included by every server block.
  install -d /etc/nginx/snippets
  cat >/etc/nginx/snippets/security-headers.conf <<'EOF'
# Managed by install-ops-stack.sh — do not edit by hand.
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
add_header X-Frame-Options             "SAMEORIGIN" always;
add_header X-Content-Type-Options      "nosniff" always;
add_header Referrer-Policy             "strict-origin-when-cross-origin" always;
add_header Permissions-Policy          "geolocation=(), microphone=(), camera=()" always;
add_header Cross-Origin-Opener-Policy  "same-origin" always;
add_header X-XSS-Protection            "0" always;
EOF

  # Global rate-limit zones — keep sensitive paths isolated so a flood of
  # public traffic can never starve login or API-auth requests, and vice versa.
  cat >/etc/nginx/conf.d/ratelimit.conf <<'EOF'
# Managed by install-ops-stack.sh
limit_req_zone $binary_remote_addr zone=public:10m   rate=60r/s;   # marketing / public reads
limit_req_zone $binary_remote_addr zone=api:10m      rate=30r/s;   # general /api/*
limit_req_zone $binary_remote_addr zone=api_auth:10m rate=10r/s;   # /api/*/auth*, tokens, MFA
limit_req_zone $binary_remote_addr zone=login:10m    rate=5r/s;    # /auth, /login, password reset
limit_req_status 429;
EOF
  nginx -t && systemctl reload nginx

else
  log "Installing OpenLiteSpeed + certbot…"
  wget -qO - https://repo.litespeed.sh | bash
  apt-get install -y openlitespeed certbot apache2-utils
  systemctl enable --now lsws
fi

# ───────────────────────── log rotation ─────────────────────────
# Keep nginx + app + docker logs from filling the disk. Distro packages
# ship nginx.logrotate, but we replace it with stricter, compressed, size-
# capped rotation and add policies for OLS, the QUE app, and Docker JSON
# log drivers.
apt-get install -y logrotate >/dev/null 2>&1 || true

cat >/etc/logrotate.d/que-nginx <<'EOF'
/var/log/nginx/*.log {
    daily
    rotate 14
    size 100M
    missingok
    notifempty
    compress
    delaycompress
    sharedscripts
    postrotate
        [ -f /run/nginx.pid ] && kill -USR1 $(cat /run/nginx.pid) 2>/dev/null || true
    endscript
}
EOF

cat >/etc/logrotate.d/que-openlitespeed <<'EOF'
/usr/local/lsws/logs/*.log /usr/local/lsws/logs/access.log {
    daily
    rotate 14
    size 100M
    missingok
    notifempty
    compress
    delaycompress
    sharedscripts
    postrotate
        /usr/local/lsws/bin/lswsctrl restart >/dev/null 2>&1 || true
    endscript
}
EOF

cat >/etc/logrotate.d/que-app <<EOF
${STACK_DIR}/*/logs/*.log /var/log/que/*.log {
    daily
    rotate 14
    size 100M
    missingok
    notifempty
    compress
    delaycompress
    copytruncate
}
EOF

# Cap Docker container logs at the daemon level so containers using the
# json-file driver can't write unbounded log volumes.
mkdir -p /etc/docker
if [ ! -f /etc/docker/daemon.json ]; then
  cat >/etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "50m", "max-file": "5" }
}
EOF
  systemctl restart docker || true
fi

logrotate -d /etc/logrotate.d/que-nginx >/dev/null 2>&1 || true




# ───────────────────────── component installers ─────────────────────────

install_prometheus() {
  local sub="prometheus.$DOMAIN"
  log "Installing Prometheus → $sub"
  local dir="$STACK_DIR/prometheus"
  mkdir -p "$dir/data"
  # 9.12 — without a bearer token the QUE /api/public/metrics endpoint
  # returns 401 and Prometheus reports the target DOWN. METRICS_TOKEN must
  # match `platform_observability.prometheus_scrape_token` in the app DB.
  local mtoken="${METRICS_TOKEN:-}"
  [ -n "$mtoken" ] || warn "METRICS_TOKEN not set — Prometheus scrape will return 401. Re-run with METRICS_TOKEN=… after seeding the token in the app."
  # Postgres exporter DSN — defaults to the Supabase Postgres bound on localhost.
  # Override with PG_EXPORTER_DSN="postgresql://user:pass@host:5432/db?sslmode=disable".
  local pg_dsn="${PG_EXPORTER_DSN:-postgresql://postgres:${POSTGRES_PASSWORD:-postgres}@host.docker.internal:5432/postgres?sslmode=disable}"
  cat >"$dir/prometheus.yml" <<EOF
global:
  scrape_interval: 30s
  external_labels:
    project: que
scrape_configs:
  - job_name: que-app
    metrics_path: /api/public/metrics
    authorization:
      type: Bearer
      credentials: "${mtoken}"
    static_configs:
      - targets: ["host.docker.internal:3000"]
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]
  - job_name: node
    static_configs:
      - targets: ["node-exporter:9100"]
  - job_name: cadvisor
    static_configs:
      - targets: ["cadvisor:8080"]
  - job_name: postgres
    static_configs:
      - targets: ["postgres-exporter:9187"]
  - job_name: kong
    metrics_path: /metrics
    static_configs:
      - targets: ["host.docker.internal:8001"]
EOF
  cat >"$dir/docker-compose.yml" <<EOF
services:
  prometheus:
    image: prom/prometheus:v2.55.1
    restart: unless-stopped
    extra_hosts: ["host.docker.internal:host-gateway"]
    ports: ["127.0.0.1:9090:9090"]
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - ./data:/prometheus
  node-exporter:
    image: prom/node-exporter:v1.8.2
    restart: unless-stopped
    pid: host
    network_mode: host
    command:
      - --path.rootfs=/host
      - --collector.filesystem.mount-points-exclude=^/(sys|proc|dev|host|etc)($$|/)
    volumes:
      - /:/host:ro,rslave
  cadvisor:
    image: gcr.io/cadvisor/cadvisor:v0.49.1
    restart: unless-stopped
    privileged: true
    devices: ["/dev/kmsg"]
    ports: ["127.0.0.1:8088:8080"]
    volumes:
      - /:/rootfs:ro
      - /var/run:/var/run:ro
      - /sys:/sys:ro
      - /var/lib/docker/:/var/lib/docker:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
  postgres-exporter:
    image: prometheuscommunity/postgres-exporter:v0.15.0
    restart: unless-stopped
    extra_hosts: ["host.docker.internal:host-gateway"]
    environment:
      DATA_SOURCE_NAME: "${pg_dsn}"
    ports: ["127.0.0.1:9187:9187"]
EOF


  (cd "$dir" && docker compose up -d)

  # Lock the Prometheus UI behind oauth2-proxy SSO. Set OAUTH2_PROVIDER
  # (google|github|oidc) plus OAUTH2_CLIENT_ID / OAUTH2_CLIENT_SECRET and
  # (for google) OAUTH2_ALLOWED_DOMAINS / OAUTH2_ALLOWED_EMAILS. Falls back
  # to HTTP basic-auth when SSO env vars are absent so the URL is never
  # left open by accident.
  if [ -n "${OAUTH2_CLIENT_ID:-}" ] && [ -n "${OAUTH2_CLIENT_SECRET:-}" ]; then
    install_oauth2_proxy_for "prometheus" 4180 "$sub"
    PROXY_OAUTH2_UPSTREAM="http://127.0.0.1:4180" \
      PROXY_RATE_ZONE="api_auth" PROXY_RATE_BURST="20" \
      proxy_site "$sub" 9090
  else
    local htpw="$dir/htpasswd" pmpw
    if [ ! -f "$htpw" ]; then
      pmpw="$(openssl rand -hex 12)"
      htpasswd -bc "$htpw" admin "$pmpw" >/dev/null
      chmod 640 "$htpw"
      echo "admin:${pmpw}" >"$dir/credentials.txt"
      chmod 600 "$dir/credentials.txt"
      log "Prometheus basic-auth admin password saved at $dir/credentials.txt"
      log "Set OAUTH2_CLIENT_ID/SECRET (+ OAUTH2_PROVIDER) to enable SSO instead."
    fi
    PROXY_AUTH_FILE="$htpw" PROXY_RATE_ZONE="api_auth" PROXY_RATE_BURST="20" \
      proxy_site "$sub" 9090
  fi
}

install_oauth2_proxy_for() {
  # $1 service tag, $2 listen port, $3 fqdn protecting
  local tag="$1" listen="$2" fqdn="$3"
  local dir="$STACK_DIR/oauth2-proxy-${tag}"
  mkdir -p "$dir"
  local cookie; cookie="$(openssl rand -base64 32 | tr -d '\n=' | head -c 32)"
  local provider="${OAUTH2_PROVIDER:-google}"
  local domains="${OAUTH2_ALLOWED_DOMAINS:-*}"
  local emails="${OAUTH2_ALLOWED_EMAILS:-*}"
  cat >"$dir/docker-compose.yml" <<EOF
services:
  oauth2-proxy:
    image: quay.io/oauth2-proxy/oauth2-proxy:v7.7.1
    restart: unless-stopped
    ports: ["127.0.0.1:${listen}:4180"]
    command:
      - --http-address=0.0.0.0:4180
      - --provider=${provider}
      - --reverse-proxy=true
      - --upstream=static://202
      - --email-domain=${domains}
      - --cookie-secure=true
      - --cookie-domain=${fqdn}
      - --whitelist-domain=${fqdn}
      - --redirect-url=https://${fqdn}/oauth2/callback
      - --set-xauthrequest=true
      - --pass-access-token=false
      - --skip-provider-button=true
    environment:
      OAUTH2_PROXY_CLIENT_ID: "${OAUTH2_CLIENT_ID}"
      OAUTH2_PROXY_CLIENT_SECRET: "${OAUTH2_CLIENT_SECRET}"
      OAUTH2_PROXY_COOKIE_SECRET: "${cookie}"
      OAUTH2_PROXY_AUTHENTICATED_EMAILS_FILE: ""
$( [ "$emails" != "*" ] && echo "      OAUTH2_PROXY_AUTHENTICATED_EMAILS: \"${emails}\"" )
$( [ -n "${OAUTH2_OIDC_ISSUER_URL:-}" ] && echo "      OAUTH2_PROXY_OIDC_ISSUER_URL: \"${OAUTH2_OIDC_ISSUER_URL}\"" )
EOF
  (cd "$dir" && docker compose up -d)
  log "oauth2-proxy for ${fqdn} running on 127.0.0.1:${listen} (provider=${provider})"
}


install_grafana() {
  local sub="grafana.$DOMAIN"
  log "Installing Grafana → $sub"
  local dir="$STACK_DIR/grafana"
  mkdir -p "$dir/data" "$dir/secrets"
  chown -R 472:472 "$dir/data"
  # Rotate on every run unless a secret already exists (idempotent).
  if [[ ! -s "$dir/secrets/admin_password" ]]; then
    openssl rand -hex 24 >"$dir/secrets/admin_password"
  fi
  chmod 600 "$dir/secrets/admin_password"
  chown root:root "$dir/secrets/admin_password"
  # Docker secret file is mounted read-only; Grafana reads via __FILE indirection.
  cat >"$dir/docker-compose.yml" <<EOF
services:
  grafana:
    image: grafana/grafana-oss:11.3.0
    restart: unless-stopped
    ports: ["127.0.0.1:3001:3000"]
    environment:
      GF_SECURITY_ADMIN_USER: admin
      GF_SECURITY_ADMIN_PASSWORD__FILE: /run/secrets/grafana_admin_password
      GF_SERVER_ROOT_URL: https://${sub}
      # SSO: front Grafana with oauth2-proxy (same pattern as Prometheus).
      # Enable auth.proxy so Grafana trusts the upstream-provided user header.
      GF_AUTH_PROXY_ENABLED: "true"
      GF_AUTH_PROXY_HEADER_NAME: X-Auth-Request-Email
      GF_AUTH_PROXY_HEADER_PROPERTY: email
      GF_AUTH_PROXY_AUTO_SIGN_UP: "true"
      GF_AUTH_DISABLE_LOGIN_FORM: "false"
    volumes:
      - ./data:/var/lib/grafana
    secrets:
      - grafana_admin_password
secrets:
  grafana_admin_password:
    file: ./secrets/admin_password
EOF
  (cd "$dir" && docker compose up -d --force-recreate)
  proxy_site "$sub" 3001
  log "Grafana admin password stored as Docker secret at $dir/secrets/admin_password (chmod 600)"
  log "SSO: front grafana.$DOMAIN with oauth2-proxy to disable password login in production."
}


install_sentry() {
  local sub="sentry.$DOMAIN"
  log "Installing Sentry (self-hosted) → $sub"
  local dir="$STACK_DIR/sentry"
  if [ ! -d "$dir/self-hosted" ]; then
    git clone --depth 1 https://github.com/getsentry/self-hosted "$dir/self-hosted"
  fi
  ( cd "$dir/self-hosted" && ./install.sh --skip-user-prompt ) || warn "Sentry install hit a non-fatal error — review logs"
  ( cd "$dir/self-hosted" && docker compose up -d )
  # Sentry web binds to 9000 by default
  proxy_site "$sub" 9000
  log "Run: cd $dir/self-hosted && docker compose run --rm web createuser   (to create the first admin)"
}

install_supabase() {
  local sub="supabase.$DOMAIN"
  log "Installing Supabase (self-hosted) → $sub  (Studio + Kong)"
  local dir="$STACK_DIR/supabase"
  if [ ! -d "$dir/repo" ]; then
    git clone --depth 1 https://github.com/supabase/supabase "$dir/repo"
  fi
  local target="$dir/docker"
  mkdir -p "$target"
  cp -r "$dir/repo/docker/." "$target/"
  [ -f "$target/.env" ] || cp "$target/.env.example" "$target/.env"

  # Generate JWT + passwords if defaults are still present
  local jwt pgpw studio
  jwt="$(openssl rand -base64 48 | tr -d '=+/' | cut -c1-48)"
  pgpw="$(openssl rand -hex 16)"
  studio="$(openssl rand -hex 12)"
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=${pgpw}|" "$target/.env"
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${jwt}|" "$target/.env"
  sed -i "s|^DASHBOARD_USERNAME=.*|DASHBOARD_USERNAME=admin|" "$target/.env"
  sed -i "s|^DASHBOARD_PASSWORD=.*|DASHBOARD_PASSWORD=${studio}|" "$target/.env"
  sed -i "s|^SITE_URL=.*|SITE_URL=https://${sub}|" "$target/.env"
  sed -i "s|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=https://${sub}|" "$target/.env"
  sed -i "s|^SUPABASE_PUBLIC_URL=.*|SUPABASE_PUBLIC_URL=https://${sub}|" "$target/.env"

  # Lock down .env — contains JWT secret, DB password, dashboard creds.
  chown root:root "$target/.env"
  chmod 600 "$target/.env"

  # SECURITY: Bind Kong (Supabase API gateway) to loopback only so the
  # PostgREST endpoint is reachable only through the TLS-terminating reverse
  # proxy. Without this override Supabase's compose publishes 0.0.0.0:8000
  # and 0.0.0.0:8443, which lets anyone on the internet hit /rest/v1/* with
  # the SERVICE_ROLE_KEY and read every table (RLS is bypassed by that key).
  cat >"$target/docker-compose.override.yml" <<'YAML'
services:
  kong:
    ports:
      - "127.0.0.1:8000:8000/tcp"
      - "127.0.0.1:8443:8443/tcp"
  # Never expose Postgres directly — psql tunnels through SSH instead.
  db:
    ports: !reset []
  # Supavisor pooler (session 5432, transaction 6543) — loopback only.
  supavisor:
    ports:
      - "127.0.0.1:5432:5432/tcp"
      - "127.0.0.1:6543:6543/tcp"
  pooler:
    ports:
      - "127.0.0.1:5432:5432/tcp"
      - "127.0.0.1:6543:6543/tcp"
  # Analytics + Studio are reached via Kong; do not publish their ports.
  analytics:
    ports: !reset []
  studio:
    ports: !reset []
YAML
  chmod 600 "$target/docker-compose.override.yml"

  # 9.9 — Kong ships with a wildcard CORS plugin that responds
  # `Access-Control-Allow-Origin: *` for every Supabase route, letting any
  # site call PostgREST from a visitor's browser with the leaked anon key.
  # Restrict Origin to the app + Supabase host(s). Override with APP_ORIGIN.
  local kong_yml="$target/volumes/api/kong.yml"
  local app_origin="${APP_ORIGIN:-https://app.${DOMAIN}}"
  if [ -f "$kong_yml" ]; then
    # Remove any existing global cors plugin entry, then append a strict one.
    python3 - "$kong_yml" "$app_origin" "https://${sub}" <<'PY' || warn "Kong CORS patch skipped (python3/yaml unavailable) — edit $kong_yml manually"
import sys, re, pathlib
try:
    import yaml
except Exception:
    sys.exit(1)
p, app_origin, supa_origin = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
data = yaml.safe_load(p.read_text()) or {}
plugins = [pl for pl in (data.get("plugins") or []) if pl.get("name") != "cors"]
plugins.append({
    "name": "cors",
    "config": {
        "origins": [app_origin, supa_origin],
        "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        "headers": ["Accept", "Authorization", "Content-Type", "apikey", "x-client-info", "x-supabase-api-version"],
        "exposed_headers": ["Content-Range", "Range"],
        "credentials": True,
        "max_age": 3600,
        "preflight_continue": False,
    },
})
data["plugins"] = plugins
p.write_text(yaml.safe_dump(data, sort_keys=False))
PY
    ( cd "$target" && docker compose restart kong >/dev/null 2>&1 || true )
    log "Kong CORS restricted to: $app_origin, https://${sub}"
  else
    warn "kong.yml not found at $kong_yml — skipping CORS hardening"
  fi

  ( cd "$target" && docker compose pull && docker compose up -d --force-recreate || docker compose up -d )

  # Defense-in-depth: even if a future override re-publishes 0.0.0.0,
  # the host firewall drops external traffic to these ports.
  if command -v ufw >/dev/null 2>&1; then
    for p in 8000 8443 5432 6543; do ufw deny "${p}/tcp" >/dev/null 2>&1 || true; done
  fi

  # 9.11 — Docker socket hardening. Default perms are 660 root:docker;
  # ensure any user added to `docker` is intentional and warn loudly.
  chown root:docker /var/run/docker.sock 2>/dev/null || true
  chmod 660 /var/run/docker.sock 2>/dev/null || true
  local docker_members
  docker_members="$(getent group docker | cut -d: -f4)"
  if [ -n "$docker_members" ]; then
    warn "Users in 'docker' group have root-equivalent host access: ${docker_members}. Remove with: gpasswd -d <user> docker. Consider rootless Docker for production."
  fi


  # Harden secret-bearing files across the stack (existing installs may be 644).
  find "$STACK_DIR" -type f \( -name '.env' -o -name '*.env' -o -name 'credentials.txt' \
       -o -name 'admin_password.txt' -o -name 'docker-compose.override.yml' \) \
       -exec chown root:root {} \; -exec chmod 600 {} \; 2>/dev/null || true


  # Kong listens on 127.0.0.1:8000 (HTTP). Nginx terminates TLS and proxies in.
  proxy_site "$sub" 8000
  {
    echo "DASHBOARD_USERNAME=admin"
    echo "DASHBOARD_PASSWORD=${studio}"
    echo "POSTGRES_PASSWORD=${pgpw}"
    echo "JWT_SECRET=${jwt}"
  } >"$dir/credentials.txt"
  chmod 600 "$dir/credentials.txt"
  log "Supabase credentials saved at $dir/credentials.txt"
  warn "Generate ANON_KEY/SERVICE_ROLE_KEY from the JWT_SECRET — see the self-hosting docs. Rotate SERVICE_ROLE_KEY if Kong was ever exposed on 0.0.0.0."
}


# ───────────────────────── reverse proxy site writers ─────────────────────────
proxy_site() {
  # proxy_site <fqdn> <upstream_port>
  local fqdn="$1" port="$2"
  if [ "$PROXY" = "nginx" ]; then
    nginx_site "$fqdn" "$port"
  else
    ols_site "$fqdn" "$port"
  fi
  issue_cert "$fqdn" "$port"
}

nginx_site() {
  local fqdn="$1" port="$2"
  local f="/etc/nginx/sites-available/${fqdn}.conf"
  local auth_block=""
  if [ -n "${PROXY_OAUTH2_UPSTREAM:-}" ]; then
    # oauth2-proxy SSO: every request must carry a valid session cookie
    # validated by the sidecar (auth_request). Unauthenticated users are
    # bounced to the provider's sign-in flow.
    auth_block="    auth_request /oauth2/auth;
    error_page 401 = @oauth2_signin;"
  elif [ -n "${PROXY_AUTH_FILE:-}" ] && [ -f "${PROXY_AUTH_FILE}" ]; then
    auth_block="    auth_basic \"Restricted\";
    auth_basic_user_file ${PROXY_AUTH_FILE};"
  fi
  local oauth_locations=""
  if [ -n "${PROXY_OAUTH2_UPSTREAM:-}" ]; then
    oauth_locations="  location /oauth2/ {
    proxy_pass       ${PROXY_OAUTH2_UPSTREAM};
    proxy_set_header Host             \$host;
    proxy_set_header X-Real-IP        \$remote_addr;
    proxy_set_header X-Scheme         \$scheme;
    proxy_set_header X-Auth-Request-Redirect \$request_uri;
  }
  location = /oauth2/auth {
    proxy_pass       ${PROXY_OAUTH2_UPSTREAM};
    proxy_set_header Host             \$host;
    proxy_set_header X-Real-IP        \$remote_addr;
    proxy_set_header X-Scheme         \$scheme;
    proxy_set_header Content-Length   \"\";
    proxy_pass_request_body           off;
  }
  location @oauth2_signin {
    return 302 /oauth2/start?rd=\$scheme://\$host\$request_uri;
  }"
  fi
  # Pick the rate-limit zone for this vhost — sensitive UIs (auth, prometheus,
  # sentry, grafana) get stricter limits than the public app.
  local zone="${PROXY_RATE_ZONE:-api}" burst="${PROXY_RATE_BURST:-60}"
  cat >"$f" <<EOF
server {
  listen 80;
  listen [::]:80;
  server_name ${fqdn};
  client_max_body_size 50m;
  include snippets/security-headers.conf;
  location ^~ /.well-known/acme-challenge/ {
    root ${ACME_WEBROOT};
    default_type text/plain;
    try_files \$uri =404;
  }
${oauth_locations}
  location / {
${auth_block}
    limit_req zone=${zone} burst=${burst} nodelay;
    proxy_pass http://127.0.0.1:${port};
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 300s;
  }
}
EOF
  ln -sf "$f" "/etc/nginx/sites-enabled/${fqdn}.conf"
  nginx -t && systemctl reload nginx
}


ols_site() {
  local fqdn="$1" port="$2"
  local conf="/usr/local/lsws/conf/vhosts/${fqdn}"
  mkdir -p "$conf"
  cat >"$conf/vhconf.conf" <<EOF
docRoot                   /usr/local/lsws/Example/html
vhDomain                  ${fqdn}
enableGzip                1
context / {
  type                    proxy
  handler                 que_${port//./_}
  addDefaultCharset       off
}
EOF
  # Append vhost + listener stanza idempotently
  local main="/usr/local/lsws/conf/httpd_config.conf"
  if ! grep -q "name ${fqdn}\$" "$main"; then
    cat >>"$main" <<EOF

extprocessor que_${port//./_} {
  type                    proxy
  address                 127.0.0.1:${port}
  maxConns                100
  initTimeout             60
  retryTimeout            0
  respBuffer              0
}
virtualhost ${fqdn} {
  vhRoot                  ${conf}/
  configFile              ${conf}/vhconf.conf
  allowSymbolLink         1
  enableScript            1
  restrained              1
}
listener http_${fqdn//./_} {
  address                 *:80
  secure                  0
  map                     ${fqdn} ${fqdn}
}
EOF
  fi
  systemctl restart lsws
}

wait_dns() {
  # Block until $1 resolves to our public IP (max ~2 min). Prevents Let's Encrypt rate-limit burn.
  local fqdn="$1" tries=0 resolved
  while [ $tries -lt 24 ]; do
    resolved="$(getent hosts "$fqdn" | awk '{print $1}' | head -n1 || true)"
    [ "$resolved" = "$public_ip" ] && return 0
    tries=$((tries+1)); sleep 5
  done
  warn "DNS for $fqdn -> ${resolved:-<none>} (expected $public_ip). Skipping cert; re-run after DNS settles."
  return 1
}

nginx_default_reject() {
  # Catch-all HTTPS server so mismatched SNI never falls through to the first real vhost's cert.
  # Uses a local self-signed certificate for compatibility with Ubuntu 22.04 nginx builds.
  local cert_dir=/etc/nginx/ssl
  mkdir -p "$cert_dir"
  if [ ! -f "$cert_dir/default-reject.crt" ] || [ ! -f "$cert_dir/default-reject.key" ]; then
    openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
      -keyout "$cert_dir/default-reject.key" \
      -out "$cert_dir/default-reject.crt" \
      -subj "/CN=invalid.local" >/dev/null 2>&1
    chmod 600 "$cert_dir/default-reject.key"
  fi
  local f=/etc/nginx/sites-available/00-default-reject.conf
  if [ ! -f "$f" ]; then
    cat >"$f" <<EOF
server {
  listen 443 ssl default_server;
  listen [::]:443 ssl default_server;
  server_name _;
  ssl_certificate     ${cert_dir}/default-reject.crt;
  ssl_certificate_key ${cert_dir}/default-reject.key;
  # 9.16: block stack-leaking GraphQL probes at the edge for unknown SNI.
  location = /graphql/v1 { return 404; }
  location ^~ /graphql/  { return 404; }
  return 444;
}
EOF
  fi
  # 9.13: always (re)create symlink + reload. Previously skipped if file existed,
  # which left default_server unbound and made every subdomain serve the first
  # real vhost's certificate.
  ln -sf "$f" /etc/nginx/sites-enabled/00-default-reject.conf
  nginx -t && systemctl reload nginx || warn "nginx reload after default-reject failed"
}

nginx_tls_site() {
  # nginx_tls_site <fqdn> <upstream_port> <cert_name_under_/etc/letsencrypt/live>
  local fqdn="$1" port="$2" cert_name="$3"
  local cert_dir="/etc/letsencrypt/live/${cert_name}"
  local f="/etc/nginx/sites-available/${fqdn}-ssl.conf"
  [ -f "${cert_dir}/fullchain.pem" ] || { warn "No certificate found for $fqdn at $cert_dir"; return 1; }
  cat >"$f" <<EOF
server {
  listen 443 ssl http2;
  listen [::]:443 ssl http2;
  server_name ${fqdn};

  ssl_certificate     ${cert_dir}/fullchain.pem;
  ssl_certificate_key ${cert_dir}/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  ssl_prefer_server_ciphers off;
  ssl_session_timeout 1d;
  ssl_session_cache shared:QUE_SSL:10m;

  client_max_body_size 50m;
  # 9.16: silence Supabase GraphQL stack-trace leak ("pg_graphql extension is not enabled.")
  location = /graphql/v1 { return 404; }
  location ^~ /graphql/  { return 404; }
  location / {
    proxy_pass http://127.0.0.1:${port};
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-Host \$host;
    proxy_set_header X-Forwarded-Port 443;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 300s;
  }
}
EOF
  ln -sf "$f" "/etc/nginx/sites-enabled/${fqdn}-ssl.conf"
}

issue_cert() {
  local fqdn="$1" port="$2"
  [ "${NO_TLS:-0}" = "1" ] && { warn "NO_TLS=1 — skipping cert for $fqdn"; return; }

  # Wildcard mode: issue *.DOMAIN once via DNS-01, then point each vhost at it.
  if [ "${WILDCARD:-0}" = "cloudflare" ]; then
    if [ ! -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]; then
      [ -n "${CF_API_TOKEN:-}" ] || die "WILDCARD=cloudflare requires CF_API_TOKEN env"
      apt-get install -y python3-certbot-dns-cloudflare
      umask 077; mkdir -p /etc/letsencrypt/cf
      printf "dns_cloudflare_api_token = %s\n" "$CF_API_TOKEN" >/etc/letsencrypt/cf/credentials.ini
      chmod 600 /etc/letsencrypt/cf/credentials.ini
      certbot certonly --cert-name "${DOMAIN}" --dns-cloudflare \
        --dns-cloudflare-credentials /etc/letsencrypt/cf/credentials.ini \
        --non-interactive --agree-tos -m "$EMAIL" \
        -d "${DOMAIN}" -d "*.${DOMAIN}" || die "wildcard issuance failed"
    fi
    if [ "$PROXY" = "nginx" ]; then
      nginx_default_reject
      wait_dns "$fqdn" || warn "Wildcard cert is installed, but DNS for $fqdn does not yet point here."
      nginx_tls_site "$fqdn" "$port" "$DOMAIN"
      nginx -t && systemctl reload nginx
    fi
    return 0
  fi

  if [ "$PROXY" = "nginx" ]; then
    nginx_default_reject
    wait_dns "$fqdn" || return 0
    if [ ! -f "/etc/letsencrypt/live/${fqdn}/fullchain.pem" ]; then
      certbot certonly --webroot -w "$ACME_WEBROOT" --cert-name "$fqdn" \
        --non-interactive --agree-tos -m "$EMAIL" -d "$fqdn" \
        || { warn "certbot failed for $fqdn — fix DNS, then re-run with ONLY=<component>"; return 0; }
    fi
    nginx_tls_site "$fqdn" "$port" "$fqdn"
    nginx -t && systemctl reload nginx
  else
    wait_dns "$fqdn" || return 0
    certbot certonly --standalone --non-interactive --agree-tos -m "$EMAIL" -d "$fqdn" \
      --pre-hook "systemctl stop lsws" --post-hook "systemctl start lsws" \
      || warn "certbot failed for $fqdn — re-run after DNS resolves"
    warn "OpenLiteSpeed TLS: add /etc/letsencrypt/live/${fqdn}/ to a :443 listener in WebAdmin (https://<server>:7080)."
  fi
}

# ───────────────────────── DNS sanity check ─────────────────────────
public_ip="$(curl -s4 https://api.ipify.org || true)"
log "Server public IP: ${public_ip:-unknown}"
warn "Make sure these A records point to this server BEFORE TLS issuance:"
for s in supabase grafana prometheus sentry; do
  want "$s" && echo "  ${s}.${DOMAIN}  A  ${public_ip:-<your-ip>}"
done
sleep 2

# ───────────────────────── run installers ─────────────────────────
want prometheus && install_prometheus
want grafana    && install_grafana
want sentry     && install_sentry
want supabase   && install_supabase

log "Done."
log "Credentials live under $STACK_DIR/<component>/{credentials.txt,admin_password.txt}."
log "Re-run with SKIP=… or ONLY=… to add/remove components later."
log "Run with HARDEN=1 to patch an existing nginx installation without re-installing components."
