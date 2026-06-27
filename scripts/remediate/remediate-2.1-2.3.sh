#!/usr/bin/env bash
# scripts/remediate/remediate-2.1-2.3.sh
# One-shot fix for findings 2.1, 2.2, 2.3 on an existing host that predates
# the hardened installer. Idempotent: safe to run repeatedly.
#
# Usage (as root):
#   STACK_DIR=/opt/que-ops APP_DIR=/opt/saas-launchpad/app \
#     DOMAIN=example.com ./scripts/remediate/remediate-2.1-2.3.sh
set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/que-ops}"
APP_DIR="${APP_DIR:-/opt/saas-launchpad/app}"
SUPA_DIR="$STACK_DIR/supabase/docker"
PROM_DIR="$STACK_DIR/prometheus"
: "${DOMAIN:?DOMAIN=example.com required}"

log() { printf "\033[1;36m==>\033[0m %s\n" "$*"; }
warn(){ printf "\033[1;33m!!\033[0m %s\n" "$*"; }

# ---------------------------------------------------------------------------
# 2.1 — Bind Kong/Supavisor/Postgres to 127.0.0.1 via compose override.
# ---------------------------------------------------------------------------
if [[ -d "$SUPA_DIR" ]]; then
  log "2.1 writing docker-compose.override.yml in $SUPA_DIR"
  cat >"$SUPA_DIR/docker-compose.override.yml" <<'YAML'
services:
  kong:
    ports:
      - "127.0.0.1:8000:8000/tcp"
      - "127.0.0.1:8443:8443/tcp"
  db:
    ports: []
  supavisor:
    ports:
      - "127.0.0.1:5432:5432/tcp"
      - "127.0.0.1:6543:6543/tcp"
  pooler:
    ports:
      - "127.0.0.1:5432:5432/tcp"
      - "127.0.0.1:6543:6543/tcp"
  studio:
    ports: []
  analytics:
    ports: []
YAML
  chown root:root "$SUPA_DIR/docker-compose.override.yml"
  chmod 600 "$SUPA_DIR/docker-compose.override.yml"

  log "recreating Supabase containers to apply binding"
  (cd "$SUPA_DIR" && docker compose up -d --force-recreate kong supavisor pooler db studio analytics 2>/dev/null || \
                     docker compose up -d --force-recreate)
fi

# Defense-in-depth: deny on the host firewall too. Docker bypasses ufw by
# default, but explicit DOCKER-USER rules are honoured.
if command -v ufw >/dev/null 2>&1; then
  for p in 8000 8443 5432 6543; do
    ufw deny "$p"/tcp comment "block public access (remediation 2.1)" || true
  done
  ufw reload || true
fi

# ---------------------------------------------------------------------------
# 2.2 — Lock every secret-bearing file to root:root 0600. Print rotation list.
# ---------------------------------------------------------------------------
log "2.2 hardening file permissions under $STACK_DIR and $APP_DIR"
for root in "$STACK_DIR" "$APP_DIR"; do
  [[ -d "$root" ]] || continue
  find "$root" -type f \( \
        -name '.env' -o -name '*.env' \
        -o -name 'credentials.txt' -o -name 'admin_password.txt' \
        -o -name 'docker-compose.override.yml' \) \
       -exec chown root:root {} \; \
       -exec chmod 600 {} \; 2>/dev/null || true
done

# Strip SERVICE_ROLE_KEY from the *app* env (the app uses anon + bearer auth).
if [[ -f "$APP_DIR/.env" ]] && grep -q '^SUPABASE_SERVICE_ROLE_KEY=' "$APP_DIR/.env"; then
  warn "removing SUPABASE_SERVICE_ROLE_KEY from $APP_DIR/.env (app should not hold service role)"
  sed -i.bak '/^SUPABASE_SERVICE_ROLE_KEY=/d' "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env" "$APP_DIR/.env.bak" 2>/dev/null || true
fi

cat <<EOF

============================================================
ROTATE THESE SECRETS NOW — assume disclosure while ports
were public or .env files were world-readable:

  Supabase ($SUPA_DIR/.env):
    POSTGRES_PASSWORD
    JWT_SECRET
    ANON_KEY              (regenerate from new JWT_SECRET)
    SERVICE_ROLE_KEY      (regenerate from new JWT_SECRET)
    DASHBOARD_PASSWORD
    VAULT_ENC_KEY
    SECRET_KEY_BASE
    PG_META_CRYPTO_KEY
    SMTP_PASS (if set)
    S3 / MinIO keys

  Grafana ($STACK_DIR/grafana/admin_password.txt):
    GF_SECURITY_ADMIN_PASSWORD

After rotating:
  (cd $SUPA_DIR && docker compose up -d --force-recreate)
  (cd $STACK_DIR/grafana && docker compose up -d --force-recreate)
============================================================

EOF

# ---------------------------------------------------------------------------
# 2.3 — Ensure Prometheus is NOT publicly reachable without auth.
# ---------------------------------------------------------------------------
log "2.3 checking Prometheus exposure"
if [[ -f "$PROM_DIR/docker-compose.yml" ]]; then
  # Make sure the Prometheus container itself only binds to localhost.
  if grep -qE '"[0-9.]*0\.0\.0\.0:9090|^\s*-\s*"9090:9090"' "$PROM_DIR/docker-compose.yml"; then
    warn "Prometheus published on public interface — rewriting to 127.0.0.1:9090"
    sed -i.bak -E 's#"(0\.0\.0\.0:)?9090:9090"#"127.0.0.1:9090:9090"#g' \
      "$PROM_DIR/docker-compose.yml"
    (cd "$PROM_DIR" && docker compose up -d --force-recreate)
  else
    log "Prometheus already bound to loopback"
  fi
fi

PROM_HOST="prometheus.$DOMAIN"
code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 "https://$PROM_HOST/graph" || echo 000)
case "$code" in
  302|303|401)
    log "Prometheus at https://$PROM_HOST gated ($code) — good"
    ;;
  200)
    warn "Prometheus at https://$PROM_HOST is OPEN (HTTP 200)."
    warn "Re-run scripts/ops/install-ops-stack.sh with OAUTH2_PROVIDER=... set, OR"
    warn "remove the public DNS record so it is reachable only over the VPN."
    ;;
  000)
    log "Prometheus not publicly reachable at $PROM_HOST"
    ;;
  *)
    warn "Prometheus at https://$PROM_HOST returned unexpected $code — investigate"
    ;;
esac

log "Verifying with scripts/ops/verify-ops-security.sh"
if [[ -x "$(dirname "$0")/verify-ops-security.sh" ]]; then
  DOMAIN="$DOMAIN" "$(dirname "$0")/verify-ops-security.sh" || \
    warn "verify-ops-security.sh reported failures — review output above"
fi

log "Done. 2.1 + 2.2 + 2.3 remediation applied."
