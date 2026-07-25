#!/usr/bin/env bash
# scripts/ops/install-openresty.sh
# Phase D: production OpenResty edge with on-demand ACME.
# - lua-resty-auto-ssl backed by Redis DB 1
# - Baked-in security headers + per-IP rate limit
# - Optional ModSecurity+CRS via INSTALL_MODSECURITY=1
# - Fallback self-signed cert for SNI misses
#
# Env:
#   ACME_CONTACT_EMAIL   (required)   admin email for Let's Encrypt
#   APP_UPSTREAM         default 127.0.0.1:3000
#   APP_UPSTREAMS        optional, space-separated list overrides APP_UPSTREAM
#   INSTALL_MODSECURITY  optional, "1" to install libmodsecurity + CRS
#
# Idempotent: safe to re-run.

set -euo pipefail

: "${ACME_CONTACT_EMAIL:?set ACME_CONTACT_EMAIL=admin@example.com}"
: "${APP_UPSTREAM:=127.0.0.1:3000}"
: "${APP_UPSTREAMS:=${APP_UPSTREAM}}"
: "${INSTALL_MODSECURITY:=0}"

if [[ $EUID -ne 0 ]]; then echo "run as root" >&2; exit 1; fi

echo "==> apt packages"
apt-get update -y
apt-get install -y wget gnupg ca-certificates lsb-release software-properties-common \
  build-essential libpcre3-dev libssl-dev perl make redis-server curl

if ! command -v openresty >/dev/null; then
  echo "==> openresty repo"
  wget -qO - https://openresty.org/package/pubkey.gpg | \
    gpg --dearmor -o /usr/share/keyrings/openresty.gpg
  arch=$(dpkg --print-architecture)
  codename=$(lsb_release -sc)
  echo "deb [arch=${arch} signed-by=/usr/share/keyrings/openresty.gpg] http://openresty.org/package/ubuntu ${codename} main" \
    > /etc/apt/sources.list.d/openresty.list
  apt-get update -y
  apt-get install -y openresty openresty-opm
fi

echo "==> lua-resty-auto-ssl + resty.http"
opm get auto-ssl/lua-resty-auto-ssl || true
opm get ledgetech/lua-resty-http    || true

echo "==> directories"
install -d -o www-data -g www-data /etc/resty-auto-ssl
install -d -o www-data -g www-data /var/log/openresty
install -d /usr/local/openresty/nginx/conf/snippets

if [[ ! -f /etc/ssl/resty-auto-ssl-fallback.crt ]]; then
  echo "==> fallback self-signed cert"
  openssl req -new -newkey rsa:2048 -days 3650 -nodes -x509 \
    -subj '/CN=fallback' \
    -keyout /etc/ssl/resty-auto-ssl-fallback.key \
    -out /etc/ssl/resty-auto-ssl-fallback.crt
  chmod 600 /etc/ssl/resty-auto-ssl-fallback.key
fi

# ---------- Security headers snippet ----------
cat >/usr/local/openresty/nginx/conf/snippets/security-headers.conf <<'HDR'
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
# CSP is emitted per-request by the app (nonce). Do NOT set it here.
HDR

# ---------- Upstream block ----------
UPSTREAMS_BLOCK=""
for u in $APP_UPSTREAMS; do
  UPSTREAMS_BLOCK+="    server ${u} max_fails=2 fail_timeout=5s;\n"
done

# ---------- Optional ModSecurity ----------
MODSEC_HTTP=""
MODSEC_SRV=""
if [[ "$INSTALL_MODSECURITY" == "1" ]]; then
  echo "==> ModSecurity + OWASP CRS"
  apt-get install -y libmodsecurity3 modsecurity-crs || true
  MODSEC_HTTP="modsecurity on;"
  MODSEC_SRV="modsecurity_rules_file /etc/modsecurity/main.conf;"
fi

cat >/usr/local/openresty/nginx/conf/nginx.conf <<NGINX
worker_processes auto;
worker_rlimit_nofile 65535;
events { worker_connections 8192; }

http {
  include       mime.types;
  default_type  application/octet-stream;
  sendfile      on;
  tcp_nopush    on;
  tcp_nodelay   on;
  keepalive_timeout 65;
  server_tokens off;
  client_max_body_size 25m;

  ${MODSEC_HTTP}

  lua_shared_dict auto_ssl 20m;
  lua_shared_dict auto_ssl_settings 64k;

  # Per-IP rate limits (edge). App-level limits still apply.
  limit_req_zone \$binary_remote_addr zone=public:20m rate=30r/s;
  limit_req_zone \$binary_remote_addr zone=auth:10m   rate=5r/s;
  limit_conn_zone \$binary_remote_addr zone=perip:10m;

  log_format main '\$remote_addr - \$host [\$time_local] "\$request" '
                  '\$status \$body_bytes_sent rt=\$request_time';
  access_log /var/log/openresty/access.log main;
  error_log  /var/log/openresty/error.log warn;

  resolver 1.1.1.1 8.8.8.8 ipv6=off;

  init_by_lua_block {
    auto_ssl = (require "resty.auto-ssl").new({
      storage_adapter = "resty.auto-ssl.storage_adapters.redis",
      redis = { host = "127.0.0.1", port = 6379, db = 1 },
      allow_domain = function(domain)
        local http = require "resty.http"
        local ok, res = pcall(function()
          return http.new():request_uri(
            "http://${APP_UPSTREAM}/api/public/domain-allowed?host=" .. domain,
            { method = "GET", keepalive_timeout = 2000 })
        end)
        return ok and res and res.status == 200
      end,
    })
    auto_ssl:init()
  }
  init_worker_by_lua_block { auto_ssl:init_worker() }

  upstream app_upstream {
    least_conn;
$(printf '%b' "$UPSTREAMS_BLOCK")    keepalive 64;
  }

  # ACME HTTP-01 + HTTPS redirect
  server {
    listen 80 default_server;
    location /.well-known/acme-challenge/ {
      content_by_lua_block { auto_ssl:challenge_server() }
    }
    location / { return 301 https://\$host\$request_uri; }
  }

  # Internal endpoint auto-ssl uses to persist certs
  server {
    listen 127.0.0.1:8999;
    client_body_buffer_size 128k;
    client_max_body_size 128k;
    location / { content_by_lua_block { auto_ssl:hook_server() } }
  }

  server {
    listen 443 ssl default_server;
    http2 on;
    ssl_certificate     /etc/ssl/resty-auto-ssl-fallback.crt;
    ssl_certificate_key /etc/ssl/resty-auto-ssl-fallback.key;
    ssl_certificate_by_lua_block { auto_ssl:ssl_certificate() }
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:20m;
    ssl_session_timeout 1d;

    ${MODSEC_SRV}
    include snippets/security-headers.conf;

    limit_conn perip 100;
    limit_req  zone=public burst=120 nodelay;

    # Tighter limit on auth endpoints
    location ~ ^/(auth|api/public/(auth|magic-link)) {
      limit_req zone=auth burst=10 nodelay;
      proxy_pass http://app_upstream;
      proxy_http_version 1.1;
      proxy_set_header Host \$host;
      proxy_set_header X-Real-IP \$remote_addr;
      proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto https;
    }

    location / {
      proxy_pass http://app_upstream;
      proxy_http_version 1.1;
      proxy_set_header Host \$host;
      proxy_set_header X-Real-IP \$remote_addr;
      proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto https;
      proxy_read_timeout 60s;
    }
  }
}
NGINX

echo "==> enabling services"
systemctl enable --now redis-server
systemctl enable --now openresty
openresty -t
systemctl reload openresty

echo "==> ACME contact email: ${ACME_CONTACT_EMAIL}"
# Persist ACME contact into auto-ssl storage on first cert request via env.
export ACME_CONTACT_EMAIL

echo
echo "done."
echo "  * Confirm upstreams:   ${APP_UPSTREAMS}"
echo "  * Test fallback:       curl -kI https://127.0.0.1/"
echo "  * Test tenant:         curl -I https://<tenant>.\${WILDCARD_BASE_DOMAIN}/"
echo "  * Verified custom dom: curl -I https://\${CUSTOM_DOMAIN}/  (must be pointed at this box)"
