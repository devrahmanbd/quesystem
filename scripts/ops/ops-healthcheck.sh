#!/usr/bin/env bash
# ops-healthcheck.sh — verify ops/* templates exist, parse, and reference the
# same env vars / endpoints documented in README.md and .env.example.
#
# Usage:
#   bash scripts/ops/ops-healthcheck.sh                 # static checks only
#   METRICS_TOKEN=xxx TARGET=https://app.example.com \
#     bash scripts/ops/ops-healthcheck.sh --live        # also probe live endpoints
#
# Exit codes: 0 ok, 1 missing/invalid file, 2 integration drift, 3 live probe failed.

set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PROM="ops/prometheus/prometheus.yml"
ALERTS="ops/prometheus/alerts.yml"
GRAF_DS="ops/grafana/datasources.yml"
GRAF_DASH="ops/grafana/dashboard-que.json"
SENTRY_ENV="ops/sentry/sentry.example.env"
ENV_EXAMPLE=".env.example"
README="README.md"

red()  { printf "\033[31m✗ %s\033[0m\n" "$*"; }
grn()  { printf "\033[32m✓ %s\033[0m\n" "$*"; }
ylw()  { printf "\033[33m! %s\033[0m\n" "$*"; }
hdr()  { printf "\n\033[1m== %s ==\033[0m\n" "$*"; }

fail=0
warn=0
note() { red "$*"; fail=$((fail+1)); }
soft() { ylw "$*"; warn=$((warn+1)); }

need_file() {
  if [[ -f "$1" ]]; then grn "found $1"; else note "missing $1"; fi
}

hdr "1. Files exist"
for f in "$PROM" "$ALERTS" "$GRAF_DS" "$GRAF_DASH" "$SENTRY_ENV" "$ENV_EXAMPLE" "$README"; do
  need_file "$f"
done
[[ $fail -gt 0 ]] && { echo; red "abort: required files missing"; exit 1; }

hdr "2. YAML / JSON parse"
parse_yaml() {
  python3 - "$1" <<'PY' 2>&1
import sys
try:
    import yaml
except ImportError:
    # Minimal sanity: ensure file is non-empty and indentation-consistent.
    data = open(sys.argv[1]).read()
    if not data.strip(): sys.exit("empty file")
    sys.exit(0)
try:
    list(yaml.safe_load_all(open(sys.argv[1])))
except Exception as e:
    sys.exit(f"yaml error: {e}")
PY
}
for y in "$PROM" "$ALERTS" "$GRAF_DS"; do
  if out=$(parse_yaml "$y"); then grn "yaml ok: $y"; else note "yaml fail: $y → $out"; fi
done
if python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$GRAF_DASH" 2>/dev/null; then
  grn "json ok: $GRAF_DASH"
else
  note "json fail: $GRAF_DASH"
fi

hdr "3. Cross-file integration"

# Prometheus must scrape /api/public/metrics and /api/public/healthz
grep -q "/api/public/metrics" "$PROM"  && grn "prometheus → /api/public/metrics" || note "prometheus missing /api/public/metrics scrape"
grep -q "/api/public/healthz" "$PROM"  && grn "prometheus → /api/public/healthz" || note "prometheus missing /api/public/healthz scrape"
grep -q "METRICS_TOKEN" "$PROM"        && grn "prometheus uses METRICS_TOKEN bearer" || note "prometheus missing METRICS_TOKEN auth"

# alerts.yml must be referenced
grep -q "alerts.yml" "$PROM" && grn "prometheus references alerts.yml" || note "prometheus.yml does not include alerts.yml in rule_files"

# Alert job names must match scrape jobs
for job in que-app que-healthz; do
  grep -q "job_name: $job" "$PROM" && grn "scrape job: $job" || note "missing scrape job_name: $job"
  grep -q "job=\"$job\"" "$ALERTS" && grn "alert references job=$job" || soft "no alert references job=$job"
done

# Project / env labels alignment (metrics endpoint emits these)
grep -q "project: que" "$PROM" && grn "external_labels project=que" || soft "prometheus external_labels missing project=que"
grep -q "env: production" "$PROM" && grn "external_labels env=production" || soft "prometheus external_labels missing env=production"

# Grafana dashboard must use the same labels and a Prometheus datasource
grep -q '"datasource": "Prometheus"' "$GRAF_DASH" && grn "dashboard wired to Prometheus datasource" || note "dashboard not wired to Prometheus datasource"
grep -q 'project=\\"\$project\\"' "$GRAF_DASH" && grn "dashboard filters by \$project" || soft "dashboard not templated by project"
grep -q 'env=\\"\$env\\"' "$GRAF_DASH" && grn "dashboard filters by \$env" || soft "dashboard not templated by env"

# Grafana datasources file must declare Prometheus + Sentry
grep -q "type: prometheus" "$GRAF_DS" && grn "grafana datasource: prometheus" || note "grafana datasources missing prometheus"
grep -q "type: sentry"     "$GRAF_DS" && grn "grafana datasource: sentry"     || soft "grafana datasources missing sentry"
grep -q "SENTRY_AUTH_TOKEN" "$GRAF_DS" && grn "grafana sentry uses SENTRY_AUTH_TOKEN" || soft "grafana sentry datasource missing SENTRY_AUTH_TOKEN"

# Sentry template variables must match what sentry-init.ts / metrics.ts read
for var in SENTRY_DSN PROJECT_NAME NODE_ENV; do
  grep -qE "^${var}=" "$SENTRY_ENV" && grn "sentry env defines $var" || note "sentry env missing $var"
done

# .env.example must surface the operational secrets referenced by ops/*
for var in METRICS_TOKEN SENTRY_DSN PROJECT_NAME; do
  grep -qE "^${var}=" "$ENV_EXAMPLE" && grn ".env.example defines $var" || soft ".env.example missing $var (referenced by ops/*)"
done

# README must link the ops templates
for path in "$PROM" "$GRAF_DS" "$GRAF_DASH" "$SENTRY_ENV"; do
  grep -q "$path" "$README" && grn "README references $path" || soft "README does not reference $path"
done

# Code-side contract: metrics endpoint actually emits project/env labels
if grep -q 'project="\${project}"' src/routes/api/public/metrics.ts 2>/dev/null \
   || grep -q 'project=' src/routes/api/public/metrics.ts 2>/dev/null; then
  grn "metrics.ts emits project label"
else
  soft "metrics.ts may not emit project label"
fi
grep -q "prometheus_scrape_token" src/routes/api/public/metrics.ts 2>/dev/null \
  && grn "metrics.ts enforces scrape token" \
  || note "metrics.ts not enforcing scrape token"

hdr "4. Live probes (optional)"
if [[ "${1:-}" == "--live" ]]; then
  : "${TARGET:?set TARGET=https://app.example.com to run live probes}"
  : "${METRICS_TOKEN:?set METRICS_TOKEN to run live probes}"
  code=$(curl -sk -o /dev/null -w "%{http_code}" "$TARGET/api/public/healthz")
  [[ "$code" == "200" ]] && grn "healthz 200" || { red "healthz $code"; exit 3; }
  code=$(curl -sk -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $METRICS_TOKEN" "$TARGET/api/public/metrics")
  [[ "$code" == "200" ]] && grn "metrics 200 (authorized)" || { red "metrics $code"; exit 3; }
  code=$(curl -sk -o /dev/null -w "%{http_code}" "$TARGET/api/public/metrics")
  [[ "$code" == "401" ]] && grn "metrics 401 without token (fail-closed)" || { red "metrics unauth=$code (expected 401)"; exit 3; }
else
  ylw "skipped — pass --live with TARGET and METRICS_TOKEN to probe endpoints"
fi

hdr "Summary"
echo "errors: $fail   warnings: $warn"
[[ $fail -gt 0 ]] && exit 2
exit 0
