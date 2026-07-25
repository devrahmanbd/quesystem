#!/usr/bin/env bash
# scripts/ops/install-openresty.sh
# Phase A helper: installs OpenResty + lua-resty-auto-ssl on Ubuntu 24.04.
# Backed by Redis (DB 1) for cert storage. Reads WILDCARD_BASE_DOMAIN and
# ACME_CONTACT_EMAIL from the environment.
#
# Idempotent: safe to re-run. Does NOT overwrite existing vhosts; only
# installs packages + a base config + a fallback self-signed cert.

set -euo pipefail

: "${ACME_CONTACT_EMAIL:?set ACME_CONTACT_EMAIL=admin@example.com}"
: "${APP_UPSTREAM:=127.0.0.1:3000}"

if [[ $EUID -ne 0 ]]; then
  echo "run as root" >&2; exit 1
fi

echo "==> apt packages"
apt-get update -y
apt-get install -y wget gnupg ca-certificates lsb-release software-properties-common \
  build-essential libpcre3-dev libssl-dev perl make redis-server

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

echo "==> lua-resty-auto-ssl"
opm get auto-ssl/lua-resty-auto-ssl || true

echo "==> directories"
install -d -o www-data -g www-data /etc/resty-auto-ssl
install -d -o www-data -g www-data /var/log/openresty

if [[ ! -f /etc/ssl/resty-auto-ssl-fallback.crt ]]; then
  echo "==> fallback self-signed cert"
  openssl req -new -newkey rsa:2048 -days 3650 -nodes -x509 \
    -subj '/CN=fallback' \
    -keyout /etc/ssl/resty-auto-ssl-fallback.key \
    -out /etc/ssl/resty-auto-ssl-fallback.crt
  chmod 600 /etc/ssl/resty-auto-ssl-fallback.key
fi

cat >/usr/local/openresty/nginx/conf/nginx.conf <<NGINX
worker_processes auto;
events { worker_connections 4096; }

http {
  include       mime.types;
  default_type  application/octet-stream;
  sendfile      on;
  keepalive_timeout 65;
  server_tokens off;

  lua_shared_dict auto_ssl 20m;
  lua_shared_dict auto_ssl_settings 64k;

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
    server ${APP_UPSTREAM} max_fails=2 fail_timeout=5s;
    keepalive 64;
  }

  # ACME HTTP-01 challenge + optional plain-HTTP redirect
  server {
    listen 80;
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
    ssl_certificate     /etc/ssl/resty-auto-ssl-fallback.crt;
    ssl_certificate_key /etc/ssl/resty-auto-ssl-fallback.key;
    ssl_certificate_by_lua_block { auto_ssl:ssl_certificate() }

    location / {
      proxy_pass http://app_upstream;
      proxy_http_version 1.1;
      proxy_set_header Host \$host;
      proxy_set_header X-Real-IP \$remote_addr;
      proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto https;
    }
  }
}
NGINX

echo "==> enabling redis + openresty"
systemctl enable --now redis-server
systemctl enable --now openresty
openresty -t
systemctl reload openresty

echo "done. verify: curl -kI https://<your-domain>/"
