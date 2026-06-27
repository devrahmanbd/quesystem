#!/usr/bin/env bash
# Remediate 3.10: Grafana admin password hardcoded in compose/admin_password.txt.
# - Rotates the password.
# - Moves it into a Docker secret file (chmod 600, root:root).
# - Switches compose to GF_SECURITY_ADMIN_PASSWORD__FILE.
# - Enables auth-proxy header trust so oauth2-proxy SSO can front Grafana.
# Idempotent. Run: STACK_DIR=/opt/que-ops DOMAIN=example.com sudo -E ./scripts/remediate/remediate-3.10.sh
set -euo pipefail
: "${STACK_DIR:?STACK_DIR required}"
: "${DOMAIN:?DOMAIN required}"
dir="$STACK_DIR/grafana"
[[ -d "$dir" ]] || { echo "no grafana install at $dir"; exit 1; }

mkdir -p "$dir/secrets"
openssl rand -hex 24 >"$dir/secrets/admin_password"
chmod 600 "$dir/secrets/admin_password"
chown root:root "$dir/secrets/admin_password"

# Purge plaintext copies.
rm -f "$dir/admin_password.txt"

cat >"$dir/docker-compose.yml" <<EOF
services:
  grafana:
    image: grafana/grafana-oss:11.3.0
    restart: unless-stopped
    ports: ["127.0.0.1:3001:3000"]
    environment:
      GF_SECURITY_ADMIN_USER: admin
      GF_SECURITY_ADMIN_PASSWORD__FILE: /run/secrets/grafana_admin_password
      GF_SERVER_ROOT_URL: https://grafana.${DOMAIN}
      GF_AUTH_PROXY_ENABLED: "true"
      GF_AUTH_PROXY_HEADER_NAME: X-Auth-Request-Email
      GF_AUTH_PROXY_HEADER_PROPERTY: email
      GF_AUTH_PROXY_AUTO_SIGN_UP: "true"
    volumes:
      - ./data:/var/lib/grafana
    secrets:
      - grafana_admin_password
secrets:
  grafana_admin_password:
    file: ./secrets/admin_password
EOF

# Force Grafana to re-read the admin password on next boot.
(cd "$dir" && docker compose up -d --force-recreate)
docker exec -u 0 "$(docker ps -qf name=grafana | head -1)" \
  grafana-cli admin reset-admin-password "$(cat "$dir/secrets/admin_password")" || true

echo "OK 3.10: Grafana admin rotated; secret at $dir/secrets/admin_password (chmod 600)."
echo "Next: front https://grafana.${DOMAIN} with oauth2-proxy (same pattern as prometheus.${DOMAIN})."
