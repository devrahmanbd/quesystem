#!/usr/bin/env bash
# scripts/ops/verify-ops-security.sh
# Validate that the live install actually applied:
#   - OWASP security headers (HSTS, CSP/XFO, nosniff, referrer-policy)
#   - Rate limiting (per-zone limits return 429 under burst)
#   - Prometheus auth (oauth2-proxy SSO or basic-auth — never anonymous)
#
# Usage:
#   DOMAIN=example.com ./scripts/ops/verify-ops-security.sh
#   DOMAIN=example.com APP_HOST=app.example.com ./scripts/ops/verify-ops-security.sh
set -uo pipefail

DOMAIN="${DOMAIN:?DOMAIN=example.com required}"
APP_HOST="${APP_HOST:-$DOMAIN}"
PROM_HOST="${PROM_HOST:-prometheus.$DOMAIN}"
PASS=0; FAIL=0
ok()   { echo "  ✓ $*"; PASS=$((PASS+1)); }
bad()  { echo "  ✗ $*"; FAIL=$((FAIL+1)); }

hdr() { curl -sk -I -H "Host: $1" "https://$1/" --max-time 10; }

check_headers() {
  local host="$1"
  echo "==> Security headers on https://$host/"
  local h; h="$(hdr "$host" | tr -d '\r')"
  [[ -z "$h" ]] && { bad "no response from $host"; return; }
  grep -qi '^strict-transport-security:'   <<<"$h" && ok "HSTS"             || bad "missing HSTS"
  grep -qi '^x-content-type-options: *nosniff' <<<"$h" && ok "nosniff"     || bad "missing X-Content-Type-Options"
  grep -qi '^referrer-policy:'             <<<"$h" && ok "Referrer-Policy" || bad "missing Referrer-Policy"
  grep -qi '^x-frame-options:\|^content-security-policy:.*frame-ancestors' <<<"$h" \
    && ok "frame-ancestors / XFO" || bad "missing frame-ancestors / X-Frame-Options"
  grep -qi '^permissions-policy:'          <<<"$h" && ok "Permissions-Policy" \
    || bad "missing Permissions-Policy"
  # 9.10 — Server header must not leak nginx version.
  if grep -qiE '^server: *nginx/[0-9]' <<<"$h"; then
    bad "Server header leaks nginx version — set server_tokens off"
  else
    ok "Server header does not leak version"
  fi
}

check_kong_cors() {
  local host="${SUPABASE_HOST:-supabase.$DOMAIN}"
  echo "==> Kong CORS on https://$host/rest/v1/"
  local acao
  acao="$(curl -sk -X OPTIONS "https://$host/rest/v1/" \
    -H "Origin: https://evil.example" \
    -H "Access-Control-Request-Method: GET" \
    -I --max-time 10 | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2; exit}')"
  case "$acao" in
    "*")        bad "Kong returns wildcard CORS (Access-Control-Allow-Origin: *) — restrict origins" ;;
    "https://evil.example") bad "Kong echoes arbitrary Origin — allowlist is missing" ;;
    "")         ok "Kong rejects unknown origins (no ACAO header)" ;;
    *)          ok "Kong ACAO scoped to: $acao" ;;
  esac
}


check_rate_limit() {
  local host="$1" path="$2" label="$3" n="${4:-40}"
  echo "==> Rate limit ($label) on https://$host$path  — sending $n parallel requests"
  local codes; codes="$(
    seq "$n" | xargs -P 20 -I_ curl -sk -o /dev/null -w '%{http_code}\n' \
      --max-time 10 "https://$host$path"
  )"
  local hits; hits="$(grep -c '^429$' <<<"$codes" || true)"
  if (( hits > 0 )); then ok "$label returned $hits/$n × 429 (limit active)"
  else bad "$label never returned 429 — zone likely not applied"; fi
}

check_prometheus_auth() {
  echo "==> Prometheus auth on https://$PROM_HOST/"
  local h; h="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 "https://$PROM_HOST/graph")"
  case "$h" in
    302|303)
      local loc; loc="$(curl -sk -I --max-time 10 "https://$PROM_HOST/graph" | tr -d '\r' | awk -F': ' 'tolower($1)=="location"{print $2}')"
      [[ "$loc" == *"/oauth2/"* || "$loc" == *"accounts.google.com"* || "$loc" == *"/auth"* ]] \
        && ok "oauth2-proxy SSO redirect → $loc" \
        || bad "302 but not to oauth2 (got $loc)"
      ;;
    401) ok "HTTP 401 — basic-auth gate active" ;;
    200) bad "Prometheus is OPEN to the internet (HTTP 200 with no auth)" ;;
    *)   bad "unexpected status $h — investigate" ;;
  esac
}

check_kong_exposure() {
  echo "==> Supabase Kong + Supavisor reachability"
  local host="${SUPABASE_HOST:-supabase.$DOMAIN}"
  local ip; ip="$(getent hosts "$host" | awk '{print $1; exit}')"
  if [[ -z "$ip" ]]; then bad "cannot resolve $host"; return; fi
  # Kong (8000/8443) and Supavisor pooler (5432/6543) MUST be closed publicly.
  for port in 8000 8443 5432 6543; do
    if timeout 5 bash -c "</dev/tcp/$ip/$port" 2>/dev/null; then
      bad "port $port OPEN on $ip — bind to 127.0.0.1 and add ufw deny"
    else
      ok "port $port closed on public IP $ip"
    fi
  done
}


check_headers "$APP_HOST"
check_headers "$PROM_HOST"
check_rate_limit "$APP_HOST" "/api/health" "api zone" 50
check_rate_limit "$APP_HOST" "/auth"       "login zone" 30
check_prometheus_auth
check_kong_exposure
check_kong_cors



echo
echo "Result: $PASS passed, $FAIL failed"
exit $(( FAIL == 0 ? 0 : 1 ))
