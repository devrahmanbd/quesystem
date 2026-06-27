#!/usr/bin/env bash
# scripts/remediate/security-audit-9.13-9.18.sh
# Automated regression audit for findings 9.13 – 9.18.
# Exits non-zero on any regression so it can gate CI / deploy pipelines.
#
# Usage:
#   DOMAIN=example.com APP_URL=https://app.example.com \
#     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
#     ./scripts/remediate/security-audit-9.13-9.18.sh
#
# Optional:
#   REPORT_TO_DB=1   — POST result JSON into platform_settings.security_audit_last
set -uo pipefail

: "${DOMAIN:?DOMAIN=example.com required}"
APP_URL="${APP_URL:-https://$DOMAIN}"
SUPABASE_HOST="${SUPABASE_HOST:-supabase.$DOMAIN}"
PASS=0; FAIL=0
OUT=$(mktemp)
say()  { echo "$*" | tee -a "$OUT"; }
ok()   { say "  ✓ $*"; PASS=$((PASS+1)); }
bad()  { say "  ✗ $*"; FAIL=$((FAIL+1)); }
hdr()  { say ""; say "== $* =="; }

# 9.13 — SSL cert returned must match host (no fallthrough to unrelated cert).
hdr "9.13 SSL hostname match"
for h in "$DOMAIN" "$SUPABASE_HOST"; do
  cn=$(echo | openssl s_client -servername "$h" -connect "$h:443" 2>/dev/null \
        | openssl x509 -noout -ext subjectAltName 2>/dev/null | tr ',' '\n' | grep -oE 'DNS:[^ ,]+' | sed 's/DNS://' | tr '\n' ' ')
  if [[ -z "$cn" ]]; then bad "$h: no cert returned"; continue; fi
  match=0
  for n in $cn; do
    [[ "$n" == "$h" || "$n" == "*.${h#*.}" ]] && match=1
  done
  [[ $match -eq 1 ]] && ok "$h cert covers host" || bad "$h cert SANs ($cn) do not cover host"
done

# 9.14 — CSP must not contain unsafe-inline / unsafe-eval in script-src.
hdr "9.14 CSP hardening"
csp=$(curl -sk -I "$APP_URL/" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-security-policy"{ $1=""; sub(/^ /,""); print; exit }')
if [[ -z "$csp" ]]; then bad "no CSP header on $APP_URL"; else
  echo "$csp" | grep -q "unsafe-eval"   && bad "CSP contains 'unsafe-eval'"   || ok "no 'unsafe-eval'"
  # script-src specifically — style-src may legitimately have unsafe-inline
  scriptsrc=$(echo "$csp" | tr ';' '\n' | grep -E '^\s*script-src')
  if echo "$scriptsrc" | grep -q "'unsafe-inline'"; then
    bad "script-src contains 'unsafe-inline'"
  else
    ok "script-src has no 'unsafe-inline'"
  fi
  echo "$csp" | grep -q "nonce-" && ok "CSP emits per-request nonce" || bad "CSP missing nonce-"
fi

# 9.15 — Random subdomains must NOT serve a real response.
hdr "9.15 Subdomain takeover guard"
for sub in admin api dev staging test www unused-$$; do
  code=$(curl -sk -o /dev/null -w "%{http_code}" --max-time 8 "https://$sub.$DOMAIN/" || echo 000)
  case "$code" in
    000|444|404) ok "$sub.$DOMAIN rejected ($code)" ;;
    200|301|302) bad "$sub.$DOMAIN responded $code — possible takeover" ;;
    *)           ok "$sub.$DOMAIN responded $code (non-success)" ;;
  esac
done

# 9.16 — GraphQL endpoint must not leak introspection / clear errors.
hdr "9.16 GraphQL not exposed"
for path in "/graphql/v1" "/graphql"; do
  body=$(curl -sk --max-time 8 "https://$SUPABASE_HOST$path" || true)
  code=$(curl -sk -o /dev/null -w "%{http_code}" --max-time 8 "https://$SUPABASE_HOST$path" || echo 000)
  if [[ "$code" == "404" || "$code" == "000" ]]; then
    ok "$path returns $code"
  elif echo "$body" | grep -qiE "pg_graphql|extension is not enabled|introspection"; then
    bad "$path leaks stack/details (HTTP $code)"
  else
    ok "$path returns $code with no stack info"
  fi
done

# 9.17 — Dev URLs (localhost / vite / nitro) must not appear in prod HTML.
hdr "9.17 No dev URLs in production"
html=$(curl -sk --max-time 10 "$APP_URL/" || true)
if echo "$html" | grep -qiE "localhost:[0-9]+|127\.0\.0\.1|0\.0\.0\.0|/_nuxt/|/__nitro__|vite/client"; then
  bad "production HTML leaks dev URLs"
  echo "$html" | grep -oiE "localhost:[0-9]+|127\.0\.0\.1|0\.0\.0\.0|/_nuxt/[^\"' ]+|/__nitro__[^\"' ]*|vite/client" \
    | sort -u | head -5 | tee -a "$OUT"
else
  ok "no localhost/vite/nitro references"
fi

# 9.18 — Retention: row counts must be under hard caps; nightly prune must be fresh.
hdr "9.18 Observability retention"
if [[ -n "${SUPABASE_URL:-}" && -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]]; then
  hdr_args=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")
  ae=$(curl -sk "${hdr_args[@]}" -H "Prefer: count=exact" -I \
        "$SUPABASE_URL/rest/v1/analytics_events?select=id" 2>/dev/null | tr -d '\r' \
        | awk -F'/' 'tolower($1) ~ /content-range/ {print $2; exit}')
  pe=$(curl -sk "${hdr_args[@]}" -H "Prefer: count=exact" -I \
        "$SUPABASE_URL/rest/v1/platform_errors?select=id" 2>/dev/null | tr -d '\r' \
        | awk -F'/' 'tolower($1) ~ /content-range/ {print $2; exit}')
  ae=${ae:-0}; pe=${pe:-0}
  [[ "$ae" -lt 10000000 ]] && ok "analytics_events under cap ($ae / 10M)" || bad "analytics_events OVER cap ($ae)"
  [[ "$pe" -lt 1000000  ]] && ok "platform_errors reasonable ($pe)"      || bad "platform_errors very high ($pe)"
  last=$(curl -sk "${hdr_args[@]}" \
        "$SUPABASE_URL/rest/v1/observability_prune_log?select=ran_at&order=ran_at.desc&limit=1" 2>/dev/null \
        | grep -oE '"ran_at":"[^"]+"' | head -1 | cut -d'"' -f4)
  if [[ -z "$last" ]]; then
    bad "no prune_observability runs recorded"
  else
    age_h=$(( ( $(date +%s) - $(date -d "$last" +%s) ) / 3600 ))
    [[ $age_h -lt 36 ]] && ok "last prune $age_h h ago" || bad "last prune $age_h h ago (>36h)"
  fi
else
  say "  ! skipped DB checks — set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
fi

say ""
say "Result: $PASS passed, $FAIL failed"

# Optionally publish the result back into the app's platform_settings so the
# admin dashboard can display it. Fails open — never blocks the audit verdict.
if [[ "${REPORT_TO_DB:-0}" == "1" && -n "${SUPABASE_URL:-}" && -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]]; then
  ts=$(date -u +%FT%TZ)
  payload=$(python3 -c "
import json,sys
print(json.dumps({
  'ran_at': '$ts',
  'passed': $PASS,
  'failed': $FAIL,
  'output': open('$OUT').read()[-8000:],
}))
")
  curl -sk -X POST \
    -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
    -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
    -H "Content-Type: application/json" \
    -H "Prefer: resolution=merge-duplicates" \
    "$SUPABASE_URL/rest/v1/platform_settings" \
    -d "{\"key\":\"security_audit_last\",\"value\":$(python3 -c "import json,sys;print(json.dumps(sys.stdin.read()))" <<<"$payload")}" \
    >/dev/null || true
fi

rm -f "$OUT"
exit $(( FAIL == 0 ? 0 : 1 ))
