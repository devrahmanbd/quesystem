#!/usr/bin/env bash
set -euo pipefail

# Phase 6 authority evidence is deliberately limited to an approved disposable
# loopback database. The fixture wraps all seed data in a transaction and rolls
# it back; this runner never applies migrations or targets remote infrastructure.
if [[ "${SECURITY_TEST_TARGET:-}" != "p6-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p6-local-disposable for the disposable Phase 6 authority test.' >&2
  exit 64
fi

if [[ -z "${P6_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P6_LOCAL_DATABASE_URL must name an approved loopback disposable target.' >&2
  exit 64
fi

if [[ "${P6_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P6_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P6_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P6_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

database_name="$(psql "${P6_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command='SELECT current_database();')"
if [[ ! "${database_name}" =~ ^quesystem2_p6_(disposable|restored)(_[a-z0-9_]+)?$ ]]; then
  printf '%s\n' 'Refusing to run: the database name must be a dedicated quesystem2_p6_disposable or quesystem2_p6_restored target.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/governed-booking-embed-authority.local.sql"

psql "${P6_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.booking_embed_publications') IS NOT NULL
      AND to_regclass('public.booking_embed_publication_origins') IS NOT NULL
      AND to_regclass('public.booking_embed_lifecycle_events') IS NOT NULL
      AND to_regprocedure('public.normalize_booking_embed_origin(text)') IS NOT NULL
      AND to_regprocedure('public.resolve_booking_embed_frame_policy(text,uuid)') IS NOT NULL
      AND to_regprocedure('public.create_booking_embed_publication(uuid,text,text,uuid)') IS NOT NULL
      AND to_regprocedure('public.change_booking_embed_origin(uuid,integer,uuid,text,text)') IS NOT NULL
      AND to_regprocedure('public.revoke_booking_embed_publication(uuid,integer,uuid,text)') IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.permissions WHERE key = 'embeds.manage')
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 6 governed booking-embed authority contract.' >&2
  exit 69
}

psql "${P6_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p6_target_marker=p6-disposable \
  --file="$test_file"
