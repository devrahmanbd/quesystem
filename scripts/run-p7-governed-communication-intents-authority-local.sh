#!/usr/bin/env bash
set -euo pipefail

# Phase 7 authority evidence is deliberately limited to an approved disposable
# loopback database. The fixture wraps every seed in a transaction and rolls it
# back; this runner never applies migrations or targets remote infrastructure.
if [[ "${SECURITY_TEST_TARGET:-}" != "p7-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p7-local-disposable for the disposable Phase 7 authority test.' >&2
  exit 64
fi

if [[ -z "${P7_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P7_LOCAL_DATABASE_URL must name an approved loopback disposable target.' >&2
  exit 64
fi

if [[ "${P7_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P7_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P7_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P7_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

database_name="$(psql "${P7_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command='SELECT current_database();')"
if [[ ! "${database_name}" =~ ^quesystem2_p7_(disposable|restored)(_[a-z0-9_]+)?$ ]]; then
  printf '%s\n' 'Refusing to run: the database name must be a dedicated quesystem2_p7_disposable or quesystem2_p7_restored target.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/governed-communication-intents-authority.local.sql"

psql "${P7_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.booking_communication_intents') IS NOT NULL
      AND to_regclass('public.booking_communication_intent_events') IS NOT NULL
      AND to_regprocedure('public.record_governed_booking_communication_intent(uuid,uuid,text,integer)') IS NOT NULL
      AND to_regprocedure('public.capture_governed_booking_communication_intent()') IS NOT NULL
      AND to_regprocedure('public.normalize_booking_lifecycle_operation_version()') IS NOT NULL
      AND to_regprocedure('public.block_legacy_communication_secret_mutation()') IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.permissions WHERE key = 'communications.manage')
      AND EXISTS (
        SELECT 1 FROM pg_trigger trigger_row
        JOIN pg_class relation_row ON relation_row.oid = trigger_row.tgrelid
        JOIN pg_namespace namespace_row ON namespace_row.oid = relation_row.relnamespace
        WHERE namespace_row.nspname = 'public'
          AND relation_row.relname = 'bookings'
          AND trigger_row.tgname = 'bookings_capture_governed_communication_intent'
          AND NOT trigger_row.tgisinternal
      )
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 7 governed communication-intent authority contract.' >&2
  exit 69
}

psql "${P7_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p7_target_marker=p7-disposable \
  --file="$test_file"
