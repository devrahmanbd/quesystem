#!/usr/bin/env bash
# scripts/deploy/migrate.sh — migration ledger check (NOT a no-op).
#
# History: this hook used to print "no host-side migrations to apply"
# and exit 0 unconditionally, so a deploy reported its migration step
# done while applying and verifying nothing (2026-12-19 audit, shard
# 17). Schema changes for QUE are applied deliberately, out of band,
# before code deploy (backup -> apply -> ledger verify -> deploy);
# this hook's job is to prove code and schema agree before the new
# code serves traffic.
#
# It compares the set of migration versions in supabase/migrations/
# (filename prefix before the first "_") with
# supabase_migrations.schema_migrations in the live database and fails
# closed on any difference:
#   - version in repo, not in ledger  -> migration not applied yet
#   - version in ledger, not in repo  -> deploying older code than schema
#
# Database access, first match wins:
#   1. $DATABASE_URL (psql connection string)
#   2. docker exec into $QUE_DB_CONTAINER (default quebase-supabase-db),
#      the production layout
# If neither works the script exits non-zero. There is no skip flag:
# a deploy that cannot verify the ledger must not report success.
#
# Usage: scripts/deploy/migrate.sh [repo-root]
set -Eeuo pipefail

ROOT="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
MIGRATIONS_DIR="$ROOT/supabase/migrations"
[[ -d "$MIGRATIONS_DIR" ]] || { echo "migrate.sh: $MIGRATIONS_DIR not found" >&2; exit 1; }

repo_versions="$(ls "$MIGRATIONS_DIR"/*.sql | xargs -n1 basename | cut -d_ -f1 | LC_ALL=C sort)"
repo_count="$(printf '%s\n' "$repo_versions" | wc -l)"

query="SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;"
if [[ -n "${DATABASE_URL:-}" ]]; then
  ledger_versions="$(psql "$DATABASE_URL" -XqAt -v ON_ERROR_STOP=1 -c "$query" | LC_ALL=C sort)"
elif command -v docker >/dev/null 2>&1; then
  container="${QUE_DB_CONTAINER:-quebase-supabase-db}"
  ledger_versions="$(docker exec "$container" psql -U postgres -d postgres -XqAt -v ON_ERROR_STOP=1 -c "$query" | LC_ALL=C sort)"
else
  echo "migrate.sh: no DATABASE_URL and no docker — cannot verify migration ledger, refusing to report success" >&2
  exit 1
fi
ledger_count="$(printf '%s\n' "$ledger_versions" | grep -c . || true)"

pending="$(LC_ALL=C comm -23 <(printf '%s\n' "$repo_versions") <(printf '%s\n' "$ledger_versions"))"
unknown="$(LC_ALL=C comm -13 <(printf '%s\n' "$repo_versions") <(printf '%s\n' "$ledger_versions"))"

if [[ -n "$pending" || -n "$unknown" ]]; then
  echo "migrate.sh: LEDGER MISMATCH (repo=$repo_count ledger=$ledger_count)" >&2
  [[ -n "$pending" ]] && { echo "  in repo, NOT applied:" >&2; printf '    %s\n' $pending >&2; }
  [[ -n "$unknown" ]] && { echo "  in ledger, NOT in repo (code older than schema):" >&2; printf '    %s\n' $unknown >&2; }
  echo "migrate.sh: apply pending migrations (with backup) before deploying, or deploy the commit that matches the ledger" >&2
  exit 1
fi

echo "migrate.sh: ledger OK — $ledger_count applied migrations match $repo_count files in supabase/migrations/"
