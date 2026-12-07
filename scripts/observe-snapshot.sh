#!/usr/bin/env bash
# Observability snapshot (PVL Learn stage, 2026-11-26).
#
# Read-only health snapshot of QUE's observability channels on this host,
# in the fingerprint-probe style (scripts/probe-schema-fingerprint.sh):
# dated markdown to stdout, honest per-check statuses, no writes anywhere.
# It REPORTS; it does not gate — a bad channel state is a finding in the
# snapshot, not a failure of the snapshot.
#
# Channels checked (production — retargeted from staging 2026-12-07;
# staging was torn down 2026-12-05 and its Prometheus target is down):
#   1. Metrics        — deploy Prometheus (:19090): is the que-prod
#                       target up, how many series families land, and one
#                       sentinel value (que_companies_total).
#   2. Errors         — GlitchTip project "que" (its Postgres, read-only):
#                       issue count, unresolved count, latest event time.
#   3. Errors (local) — production platform_errors: volume, last-7d flow,
#                       source="server" rows, and the hydration-noise
#                       gauge (context.kind split on classified rows).
#   4. Logs           — deploy Loki (:13100): line counts (1h) and newest
#                       line (24h) for service_name=que-app, plus the Alloy
#                       loki.write.deploy dropped counter.
#   5. Alerts         — Prometheus alert rules referencing QUE (expected
#                       0 today: a known gap, reported plainly).
#
# The script contains and prints NO secrets: Prometheus is queried via
# its unauthenticated local API (scrape health is server-side state),
# GlitchTip via counts/timestamps in its own database, and both databases
# via docker exec psql on this host (local socket, no credentials read).
#
# Usage (from the repo root, on the server):
#   bash scripts/observe-snapshot.sh > snapshot.md
#
# Target overrides (defaults are this host's production wiring):
#   OBSERVE_PROM_URL (http://127.0.0.1:19090)
#   OBSERVE_LOKI_URL (http://127.0.0.1:13100)
#   OBSERVE_ALLOY_METRICS_URL (http://127.0.0.1:12346/metrics)
#   OBSERVE_QUE_DB_CONTAINER (quebase-supabase-db)
#   OBSERVE_GLITCHTIP_DB_CONTAINER (glitchtip-postgres-1)
#   OBSERVE_GLITCHTIP_PROJECT_ID (4)
#
# Exit codes: 0 = snapshot produced (any channel state, including DOWN);
# 2 = the snapshot itself could not run (missing curl/jq/docker).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PROM_URL="${OBSERVE_PROM_URL:-http://127.0.0.1:19090}"
LOKI_URL="${OBSERVE_LOKI_URL:-http://127.0.0.1:13100}"
ALLOY_METRICS_URL="${OBSERVE_ALLOY_METRICS_URL:-http://127.0.0.1:12346/metrics}"
QUE_DB_CONTAINER="${OBSERVE_QUE_DB_CONTAINER:-quebase-supabase-db}"
GT_DB_CONTAINER="${OBSERVE_GLITCHTIP_DB_CONTAINER:-glitchtip-postgres-1}"
GT_PROJECT_ID="${OBSERVE_GLITCHTIP_PROJECT_ID:-4}"

for tool in curl jq docker; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "snapshot error: required tool not found: $tool" >&2
    exit 2
  fi
done

COMMIT="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)"
NOW_ISO="$(date -u +%FT%TZ)"
NOW_S="$(date +%s)"

prom_query() { # $1 = PromQL; prints response body (may be empty on failure)
  curl -sG --max-time 15 "$PROM_URL/api/v1/query" --data-urlencode "query=$1" 2>/dev/null
}
loki_instant() { # $1 = LogQL instant query
  curl -sG --max-time 15 "$LOKI_URL/loki/api/v1/query" --data-urlencode "query=$1" 2>/dev/null
}
loki_newest_ns() { # $1 = service_name; newest line ts (ns) within 24h, or empty
  local start_ns=$(( (NOW_S - 86400) * 1000000000 )) end_ns=$(( NOW_S * 1000000000 ))
  curl -sG --max-time 15 "$LOKI_URL/loki/api/v1/query_range" \
    --data-urlencode "query={service_name=\"$1\"}" \
    --data-urlencode "start=$start_ns" --data-urlencode "end=$end_ns" \
    --data-urlencode "limit=1" --data-urlencode "direction=BACKWARD" 2>/dev/null \
    | jq -r '.data.result[0].values[0][0] // empty' 2>/dev/null
}
ns_to_iso() { # $1 = ns epoch string
  [[ -z "$1" ]] && { echo "none in 24h"; return; }
  date -u -d "@${1:0:10}" +%FT%TZ
}
sql_que() { # $1 = SQL returning one row (production QUE database)
  docker exec "$QUE_DB_CONTAINER" psql -U postgres -d postgres -Atqc "$1" </dev/null 2>/dev/null
}
GT_USER="$(docker exec "$GT_DB_CONTAINER" printenv POSTGRES_USER </dev/null 2>/dev/null)"
GT_DB="$(docker exec "$GT_DB_CONTAINER" printenv POSTGRES_DB </dev/null 2>/dev/null)"
sql_gt() { # $1 = SQL returning one row
  [[ -z "$GT_USER" || -z "$GT_DB" ]] && return 1
  docker exec "$GT_DB_CONTAINER" psql -U "$GT_USER" -d "$GT_DB" -Atqc "$1" </dev/null 2>/dev/null
}

echo "# QUE observability snapshot — production"
echo
echo "- taken: $NOW_ISO"
echo "- host: $(hostname)"
echo "- repo: $ROOT @ $COMMIT"
echo "- environment: production (deploy Prometheus $PROM_URL, deploy Loki $LOKI_URL, GlitchTip project id $GT_PROJECT_ID)"
echo

# ---------------------------------------------------------------- metrics
echo "## 1. Metrics — Prometheus (job \`que-prod\`)"
UP_JSON="$(prom_query 'up{job="que-prod"}')"
UP_VAL="$(printf '%s' "$UP_JSON" | jq -r '.data.result[0].value[1] // empty' 2>/dev/null)"
NAMES_JSON="$(curl -sG --max-time 15 "$PROM_URL/api/v1/label/__name__/values" --data-urlencode 'match[]={job="que-prod"}' 2>/dev/null)"
TOTAL_NAMES="$(printf '%s' "$NAMES_JSON" | jq -r '.data | length' 2>/dev/null)"
APP_FAMILIES="$(printf '%s' "$NAMES_JSON" | jq -r '[.data[] | select(test("^(que_|app_)"))] | length' 2>/dev/null)"
SENTINEL="$(prom_query 'que_companies_total{job="que-prod"}' | jq -r '.data.result[0].value[1] // empty' 2>/dev/null)"
if [[ -z "$UP_JSON" ]]; then
  M_STATUS="DOWN"; M_PROOF="Prometheus API unreachable at $PROM_URL"
  echo "- status: **DOWN** — Prometheus API unreachable at $PROM_URL"
elif [[ -z "$UP_VAL" ]]; then
  M_STATUS="ABSENT"; M_PROOF="no que-prod target in Prometheus"
  echo "- status: **ABSENT** — no \`que-prod\` target in this Prometheus"
elif [[ "$UP_VAL" != "1" ]]; then
  M_STATUS="DOWN"; M_PROOF="up{job=\"que-prod\"}=$UP_VAL"
  echo "- status: **DOWN** — \`up{job=\"que-prod\"}\` = $UP_VAL (target present, scrape failing)"
else
  echo "- \`up{job=\"que-prod\"}\` = 1 (target 172.22.0.1:3100, production app)"
  echo "- series names under the job: ${TOTAL_NAMES:-?} total, ${APP_FAMILIES:-?} app families (\`que_*\` / \`app_*\`)"
  echo "- sentinel \`que_companies_total{job=\"que-prod\"}\` = ${SENTINEL:-missing}"
  if [[ -z "$SENTINEL" ]]; then
    M_STATUS="DEGRADED"; M_PROOF="up=1 but que_companies_total missing"
    echo "- status: **DEGRADED** — target up but the sentinel series is missing"
  else
    M_STATUS="OK"; M_PROOF="up=1, ${APP_FAMILIES:-?} app series families, que_companies_total=${SENTINEL}"
    echo "- status: **OK**"
  fi
fi
echo

# ------------------------------------------------------- errors: GlitchTip
echo "## 2. Errors — GlitchTip (project \`que\`, id $GT_PROJECT_ID)"
GT_ROW="$(sql_gt "SELECT (SELECT count(*) FROM projects_project WHERE id=$GT_PROJECT_ID) || '|' || (SELECT count(*) FROM issue_events_issue WHERE project_id=$GT_PROJECT_ID AND NOT is_deleted) || '|' || (SELECT count(*) FROM issue_events_issue i JOIN issue_events_issueindex x ON x.issue_id=i.id WHERE i.project_id=$GT_PROJECT_ID AND NOT i.is_deleted AND x.status=0) || '|' || (SELECT COALESCE(max(e.timestamp)::text,'NONE') FROM issue_events_issueevent e JOIN issue_events_issue i ON i.id=e.issue_id WHERE i.project_id=$GT_PROJECT_ID);")"
if [[ -z "$GT_ROW" ]]; then
  G_STATUS="DOWN"; G_PROOF="GlitchTip database unreachable via container $GT_DB_CONTAINER"
  echo "- status: **DOWN** — GlitchTip database unreachable (container $GT_DB_CONTAINER)"
else
  IFS='|' read -r GT_PROJ GT_ISSUES GT_UNRESOLVED GT_LATEST <<< "$GT_ROW"
  if [[ "$GT_PROJ" == "0" ]]; then
    G_STATUS="ABSENT"; G_PROOF="no GlitchTip project with id $GT_PROJECT_ID"
    echo "- status: **ABSENT** — no GlitchTip project with id $GT_PROJECT_ID"
  else
    echo "- issues: $GT_ISSUES (unresolved: $GT_UNRESOLVED)"
    echo "- latest event: $GT_LATEST"
    if [[ "$GT_ISSUES" == "0" ]]; then
      G_STATUS="DEGRADED"; G_PROOF="project exists, 0 issues"
      echo "- status: **DEGRADED** — project exists but has received no issues"
    else
      G_STATUS="OK"; G_PROOF="$GT_ISSUES issues, $GT_UNRESOLVED unresolved, latest event $GT_LATEST"
      echo "- status: **OK**"
    fi
  fi
fi
echo

# ------------------------------------------------- errors: platform_errors
echo "## 3. Errors — \`platform_errors\` (production, browser path + server fallback)"
PE_ROW="$(sql_que "SELECT (SELECT count(*) FROM platform_errors) || '|' || (SELECT count(*) FROM platform_errors WHERE occurred_at > now() - interval '7 days') || '|' || (SELECT count(*) FROM platform_errors WHERE source='server') || '|' || (SELECT count(*) FROM platform_errors WHERE context->>'kind'='hydration') || '|' || (SELECT count(*) FROM platform_errors WHERE context->>'kind'='other') || '|' || (SELECT count(*) FROM platform_errors WHERE context->>'kind' IS NULL) || '|' || (SELECT COALESCE(max(occurred_at)::text,'NONE') FROM platform_errors);")"
if [[ -z "$PE_ROW" ]]; then
  P_STATUS="DOWN"; P_PROOF="production database unreachable via container $QUE_DB_CONTAINER"
  echo "- status: **DOWN** — production database unreachable (container $QUE_DB_CONTAINER)"
else
  IFS='|' read -r PE_TOTAL PE_7D PE_SERVER PE_HYD PE_OTH PE_UNCLASS PE_LATEST <<< "$PE_ROW"
  PE_CLASSIFIED=$(( PE_HYD + PE_OTH ))
  echo "- rows: $PE_TOTAL total, $PE_7D in the last 7 days, latest $PE_LATEST"
  echo "- \`source='server'\` rows: $PE_SERVER (server errors belong in GlitchTip when its DSN is configured; this count rising means the adapter is falling back)"
  if [[ "$PE_CLASSIFIED" -gt 0 ]]; then
    PE_SHARE=$(( PE_HYD * 100 / PE_CLASSIFIED ))
    echo "- classified rows (context.kind present): $PE_CLASSIFIED — hydration $PE_HYD, other $PE_OTH → **hydration share ${PE_SHARE}%**"
    echo "- unclassified rows (no context.kind): $PE_UNCLASS"
    if [[ "$PE_SHARE" -ge 90 ]]; then
      P_STATUS="DEGRADED"; P_PROOF="$PE_TOTAL rows, hydration share ${PE_SHARE}% of $PE_CLASSIFIED classified"
      echo "- status: **DEGRADED** — classification flows, but hydration noise dominates (${PE_SHARE}% ≥ 90%)"
    else
      P_STATUS="OK"; P_PROOF="$PE_TOTAL rows, hydration share ${PE_SHARE}% of $PE_CLASSIFIED classified"
      echo "- status: **OK**"
    fi
  else
    echo "- classified rows (context.kind present): 0 — hydration $PE_HYD, other $PE_OTH → hydration share n/a"
    echo "- unclassified rows (no context.kind): $PE_UNCLASS"
    P_STATUS="DEGRADED"; P_PROOF="$PE_TOTAL rows, 0 classified (hydration gauge not flowing)"
    echo "- status: **DEGRADED** — rows arrive, but no running build writes \`context.kind\` yet, so the hydration-noise gauge reads nothing (classification code is on main; check whether the production build carries it)"
  fi
fi
echo

# ------------------------------------------------------------------- logs
echo "## 4. Logs — deploy Loki (Alloy journal shipping)"
LOKI_READY="$(curl -s --max-time 10 "$LOKI_URL/ready" 2>/dev/null)"
if [[ "$LOKI_READY" != "ready" ]]; then
  L_STATUS="DOWN"; L_PROOF="Loki API unreachable at $LOKI_URL"
  echo "- status: **DOWN** — Loki API unreachable at $LOKI_URL (per-stream state UNVERIFIED)"
else
  L_STATUS="ABSENT"; L_PROOF="no {service_name=\"que-app\"} stream in 24h"
  for SVC in que-app; do
    CNT="$(loki_instant "sum(count_over_time({service_name=\"$SVC\"}[1h]))" | jq -r '.data.result[0].value[1] // empty' 2>/dev/null)"
    NEWEST_NS="$(loki_newest_ns "$SVC")"
    echo "- \`{service_name=\"$SVC\"}\`: ${CNT:-0} lines in the last 1h; newest line (24h window): $(ns_to_iso "$NEWEST_NS")"
    if [[ "$SVC" == "que-app" ]]; then
      if [[ "${CNT:-0}" != "0" ]]; then
        L_STATUS="OK"; L_PROOF="{service_name=\"que-app\"} ${CNT} lines/1h, newest $(ns_to_iso "$NEWEST_NS")"
      elif [[ -n "$NEWEST_NS" ]]; then
        L_STATUS="DEGRADED"; L_PROOF="que-app stream exists but 0 lines in the last 1h (newest $(ns_to_iso "$NEWEST_NS"))"
      fi
    fi
  done
fi
DROPPED="$(curl -s --max-time 15 "$ALLOY_METRICS_URL" 2>/dev/null | awk '/^loki_write_dropped_entries_total\{/ && /component_id="loki.write.deploy"/ {s+=$NF} END {if (NR>0) print s+0}')"
if [[ -n "$DROPPED" ]]; then
  echo "- Alloy \`loki.write.deploy\` dropped entries (cumulative, all reasons): $DROPPED"
else
  echo "- Alloy \`loki.write.deploy\` dropped entries: UNVERIFIED (Alloy metrics unreachable at $ALLOY_METRICS_URL)"
fi
echo "- status: **$L_STATUS**"
echo

# ----------------------------------------------------------------- alerts
echo "## 5. Alerts — Prometheus rules referencing QUE"
RULES_JSON="$(curl -s --max-time 15 "$PROM_URL/api/v1/rules?type=alert" 2>/dev/null)"
if [[ -z "$RULES_JSON" ]]; then
  A_STATUS="DOWN"; A_PROOF="Prometheus rules API unreachable"
  echo "- status: **DOWN** — Prometheus rules API unreachable"
else
  QUE_RULES="$(printf '%s' "$RULES_JSON" | jq -r '[.data.groups[].rules[] | select(((.query // "") | test("(^|[^a-z])que_|que-prod|job=.que")) or (.name | test("(^|[^a-zA-Z])QUE([^a-zA-Z]|$)")))] | length' 2>/dev/null)"
  TOTAL_RULES="$(printf '%s' "$RULES_JSON" | jq -r '[.data.groups[].rules[]] | length' 2>/dev/null)"
  echo "- alert rules loaded: ${TOTAL_RULES:-?}; referencing QUE (que_* series, que-prod job, or QUE in the name): ${QUE_RULES:-?}"
  if [[ "${QUE_RULES:-0}" == "0" ]]; then
    A_STATUS="ABSENT"; A_PROOF="0 of ${TOTAL_RULES:-?} alert rules reference QUE"
    echo "- status: **ABSENT** — known gap, stated plainly: nothing alerts on QUE. (The in-repo \`ops/prometheus/alerts.yml\` QUE rules are not loaded into this Prometheus.)"
  else
    A_STATUS="OK"; A_PROOF="${QUE_RULES} QUE-referencing alert rules"
    echo "- status: **OK**"
  fi
fi
echo

# --------------------------------------------------------------- verdicts
verdict() { # $1 = status; OBSERVED unless DOWN/ABSENT
  case "$1" in DOWN|ABSENT) echo "NOT OBSERVED" ;; *) echo "OBSERVED" ;; esac
}
echo "## Channel verdicts"
echo "- Metrics: **$(verdict "$M_STATUS")** — $M_PROOF"
echo "- Errors (GlitchTip): **$(verdict "$G_STATUS")** — $G_PROOF"
echo "- Errors (platform_errors): **$(verdict "$P_STATUS")** — $P_PROOF"
echo "- Logs: **$(verdict "$L_STATUS")** — $L_PROOF"
echo "- Alerts: **$(verdict "$A_STATUS")** — $A_PROOF"

exit 0
