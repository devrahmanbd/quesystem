#!/usr/bin/env bash
set -euo pipefail

# Phase 9 authority evidence is deliberately limited to an approved disposable
# loopback database. The fixture rolls all synthetic facts back; this runner
# never applies migrations and cannot target remote infrastructure.
if [[ "${SECURITY_TEST_TARGET:-}" != "p9-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p9-local-disposable for the disposable Phase 9 authority test.' >&2
  exit 64
fi

if [[ -z "${P9_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P9_LOCAL_DATABASE_URL must name an approved loopback disposable target.' >&2
  exit 64
fi

if [[ "${P9_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P9_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P9_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P9_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

database_name="$(psql "${P9_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command='SELECT current_database();')"
if [[ ! "${database_name}" =~ ^quesystem2_p9_(disposable|restored)(_[a-z0-9_]+)?$ ]]; then
  printf '%s\n' 'Refusing to run: the database name must be a dedicated quesystem2_p9_disposable or quesystem2_p9_restored target.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/governed-dr-health-authority.local.sql"

psql "${P9_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.backup_runs') IS NOT NULL
      AND to_regclass('public.wal_archive_state') IS NOT NULL
      AND to_regclass('public.drill_results') IS NOT NULL
      AND to_regprocedure('public.assert_governed_dr_health_reader()') IS NOT NULL
      AND to_regprocedure('public.get_governed_dr_health()') IS NOT NULL
      AND to_regprocedure('public.list_governed_dr_drills(integer)') IS NOT NULL
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 9 governed DR-health authority contract.' >&2
  exit 69
}

psql "${P9_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p9_target_marker=p9-disposable \
  --file="$test_file"
