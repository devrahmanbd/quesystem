#!/usr/bin/env bash
# policy-diff-gate.sh — replay-vs-live RLS policy diff gate (Phase B, item 3).
#
# Dumps the live policy set from the STAGING database and compares it with
# the policy set obtained by replaying supabase/migrations in file order
# (see policy-diff-gate.mjs for the comparison rules). Exits non-zero on
# any unbaselined divergence or replay error.
#
# Usage:
#   bash scripts/ops/policy-diff-gate.sh [--baseline <file>]
# Environment overrides:
#   QUE_DB_CONTAINER   (default: que-staging-supabase-db)
#   QUE_MIGRATIONS_DIR (default: <repo>/supabase/migrations)
#   QUE_BASELINE       (default: <repo>/scripts/ops/policy-diff-baseline.json)
#
# STAGING ONLY. Never point this at a production database.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB_CONTAINER="${QUE_DB_CONTAINER:-que-staging-supabase-db}"
MIGRATIONS_DIR="${QUE_MIGRATIONS_DIR:-$REPO_ROOT/supabase/migrations}"
BASELINE="${QUE_BASELINE:-$REPO_ROOT/scripts/ops/policy-diff-baseline.json}"
while [ $# -gt 0 ]; do
  case "$1" in
    --baseline) BASELINE="$2"; shift 2 ;;
    *) echo "usage: policy-diff-gate.sh [--baseline <file>]" >&2; exit 2 ;;
  esac
done

NODE_BIN="$(command -v node || command -v bun || true)"
if [ -z "$NODE_BIN" ]; then
  echo "policy-diff-gate: neither node nor bun found on PATH" >&2
  exit 2
fi

LIVE_TSV="$(mktemp)"
trap 'rm -f "$LIVE_TSV"' EXIT

# Live policy dump: tab-separated, header row. stdin is /dev/null so a
# credential prompt can never consume the script.
docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -c "COPY (SELECT schemaname, tablename, policyname, cmd, roles::text, coalesce(qual, ''), coalesce(with_check, '') FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname) TO STDOUT WITH (FORMAT text, DELIMITER E'\t', HEADER true)" \
  </dev/null > "$LIVE_TSV"

ARGS=(--migrations "$MIGRATIONS_DIR" --live-tsv "$LIVE_TSV")
if [ -f "$BASELINE" ]; then
  ARGS+=(--baseline "$BASELINE")
fi
"$NODE_BIN" "$REPO_ROOT/scripts/ops/policy-diff-gate.mjs" "${ARGS[@]}"
