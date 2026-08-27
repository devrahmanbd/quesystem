#!/usr/bin/env bash
set -euo pipefail

# Phase 4 evidence is local/restored-copy only. This runner is deliberately
# loopback-only and the SQL fixture rolls all seeded records back.
if [[ "${SECURITY_TEST_TARGET:-}" != "p4-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p4-local-disposable for the disposable Phase 4 authority test.' >&2
  exit 64
fi

if [[ -z "${P4_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P4_LOCAL_DATABASE_URL must name an approved loopback restored-copy target.' >&2
  exit 64
fi

if [[ "${P4_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P4_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P4_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P4_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/booking-cancellation-authority.local.sql"

psql "${P4_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.bookings') IS NOT NULL
      AND to_regclass('public.booking_lifecycle_events') IS NOT NULL
      AND to_regclass('public.booking_cancellation_work') IS NOT NULL
      AND to_regclass('public.booking_cancellation_delivery_controls') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'operation_version'
      )
      AND to_regprocedure('public.cancel_booking_for_authorized_operator(uuid,integer,uuid,text)') IS NOT NULL
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 4 cancellation authority contract.' >&2
  exit 69
}

psql "${P4_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p4_target_marker=p4-disposable \
  --file="$test_file"
