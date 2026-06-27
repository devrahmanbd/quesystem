#!/usr/bin/env bash
# scripts/remediate/remediate-infra-critical.sh
#
# One-shot wrapper that applies every infra remediation needed for the
# critical findings reported on a deployed host:
#
#   - Kong / Supavisor / Postgres bound to 0.0.0.0   → 2.1
#   - Secrets world-readable                          → 2.2
#   - Prometheus open without auth                    → 2.3
#   - FUNCTIONS_VERIFY_JWT=false                      → 2.4
#   - No rate limiting on nginx                       → 2.5
#   - XSS on /auth?error= (handled in app)            → 2.6
#   - No backup strategy                              → 2.7
#   - Kong CORS wildcard + TRACE/CONNECT              → 3.1
#   - Grafana admin password hardcoded                → 3.10
#
# Usage (as root, on the host running the stack):
#   DOMAIN=example.com ./scripts/remediate/remediate-infra-critical.sh
#
set -euo pipefail
: "${DOMAIN:?DOMAIN=example.com required}"
HERE="$(cd "$(dirname "$0")" && pwd)"

run() {
  local script="$1"; shift || true
  if [[ -x "$HERE/$script" ]]; then
    printf "\n\033[1;36m==> running %s\033[0m\n" "$script"
    DOMAIN="$DOMAIN" "$HERE/$script" "$@" || \
      printf "\033[1;33m!! %s reported errors — continuing\033[0m\n" "$script"
  else
    printf "\033[1;33m!! missing %s — skipping\033[0m\n" "$script"
  fi
}

run remediate-2.1-2.3.sh
run remediate-2.4-2.7.sh
run remediate-3.1-3.4.sh
run remediate-3.10.sh

cat <<'EOF'

============================================================
FOLLOW-UP (manual, cannot be scripted from the app repo):

1. ROTATE every secret in supabase/.env (was world-readable):
     POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY,
     DASHBOARD_PASSWORD, VAULT_ENC_KEY, SECRET_KEY_BASE,
     PG_META_CRYPTO_KEY, S3/MinIO keys, SMTP_PASS.

2. Confirm from a REMOTE host that these are now closed:
     nc -zv  <server-ip> 8000 8443 5432 6543   # all "refused"
     curl -k https://prometheus.$DOMAIN/graph  # 302/401, not 200

3. SERVICE_ROLE_KEY sprawl is an APPLICATION fix, not infra:
   Replace `supabaseAdmin` with `context.supabase` (RLS as the
   caller) in every user-facing server fn. The audit grep is:
     rg "supabaseAdmin" src/ -l | grep -v ".server.ts"
   Routes legitimately needing it (verified webhooks, cron,
   role grants) must keep a `requireSupabaseAuth` +
   `has_role(_,'super_admin')` check before the admin import.

4. CSRF / origin enforcement is wired in src/lib/csrf.server.ts.
   Set CSRF_ALLOWED_ORIGINS="https://app.$DOMAIN" in the app .env
   and import checkOrigin() in every /api/public/* POST handler
   that accepts cookies or writes data (newsletter, track,
   marketing.lead, hooks/*).
============================================================
EOF
