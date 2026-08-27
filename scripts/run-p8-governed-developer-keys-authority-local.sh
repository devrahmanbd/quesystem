#!/usr/bin/env bash
set -euo pipefail

# Phase 8 authority evidence is deliberately limited to an approved disposable
# loopback database. The fixture rolls all data back; this runner never applies
# migrations and cannot target remote infrastructure.
if [[ "${SECURITY_TEST_TARGET:-}" != "p8-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p8-local-disposable for the disposable Phase 8 authority test.' >&2
  exit 64
fi

if [[ -z "${P8_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P8_LOCAL_DATABASE_URL must name an approved loopback disposable target.' >&2
  exit 64
fi

if [[ "${P8_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P8_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P8_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P8_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

database_name="$(psql "${P8_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command='SELECT current_database();')"
if [[ ! "${database_name}" =~ ^quesystem2_p8_(disposable|restored)(_[a-z0-9_]+)?$ ]]; then
  printf '%s\n' 'Refusing to run: the database name must be a dedicated quesystem2_p8_disposable or quesystem2_p8_restored target.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/governed-developer-keys-authority.local.sql"

psql "${P8_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.governed_developer_keys') IS NOT NULL
      AND to_regclass('public.governed_developer_key_events') IS NOT NULL
      AND to_regprocedure('public.issue_governed_developer_key(uuid,text,text)') IS NOT NULL
      AND to_regprocedure('public.revoke_governed_developer_key(uuid,uuid,integer)') IS NOT NULL
      AND to_regprocedure('public.list_governed_developer_keys(uuid)') IS NOT NULL
      AND to_regprocedure('public.assert_governed_developer_key_integrity()') IS NOT NULL
      AND to_regprocedure('public.assert_governed_developer_key_event_integrity()') IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.permissions WHERE key = 'developer_keys.manage')
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 8 governed developer-key authority contract.' >&2
  exit 69
}

psql "${P8_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p8_target_marker=p8-disposable \
  --file="$test_file"
