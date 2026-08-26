#!/usr/bin/env bash
set -euo pipefail

if [[ "${SECURITY_TEST_TARGET:-}" != "local" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=local for the disposable local P2 lifecycle authority test.' >&2
  exit 64
fi

docker_host="${P2_LOCAL_DOCKER_HOST:-${DOCKER_HOST:-}}"
if [[ -z "$docker_host" || "$docker_host" != unix://* ]]; then
  printf '%s\n' 'Refusing to run: P2_LOCAL_DOCKER_HOST or DOCKER_HOST must be a local Unix socket.' >&2
  exit 64
fi

container="${P2_LOCAL_DB_CONTAINER:-supabase_db_qubickle}"
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/booking-lifecycle-authority.local.sql"

if ! DOCKER_HOST="$docker_host" docker inspect "$container" >/dev/null 2>&1; then
  printf 'Refusing to run: local disposable database container %q is unavailable.\n' "$container" >&2
  exit 69
fi

DOCKER_HOST="$docker_host" docker exec "$container" \
  psql -U postgres -d postgres -Atqc "
    select case
      when to_regclass('public.bookings') is not null
       and to_regclass('public.booking_lifecycle_events') is not null
       and exists (
         select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'bookings' and column_name = 'operation_version'
       )
       and to_regprocedure('public.transition_booking_for_operator(uuid,integer,public.booking_status,uuid)') is not null
      then 'ready'
      else 'missing'
    end;
  " | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the disposable database is missing the migrated P2 lifecycle authority contract.' >&2
  exit 69
}

DOCKER_HOST="$docker_host" docker exec -i "$container" \
  psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$test_file"
