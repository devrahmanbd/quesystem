#!/usr/bin/env bash
set -euo pipefail

if [[ "${SECURITY_TEST_TARGET:-}" != "local" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=local for the disposable local P3 schedule test.' >&2
  exit 64
fi

docker_host="${P3_LOCAL_DOCKER_HOST:-${DOCKER_HOST:-}}"
if [[ -z "$docker_host" || "$docker_host" != unix://* ]]; then
  printf '%s\n' 'Refusing to run: P3_LOCAL_DOCKER_HOST or DOCKER_HOST must be a local Unix socket.' >&2
  exit 64
fi

container="${P3_LOCAL_DB_CONTAINER:-supabase_db_qubickle}"
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/availability-authority.local.sql"

if ! DOCKER_HOST="$docker_host" docker inspect "$container" >/dev/null 2>&1; then
  printf 'Refusing to run: local disposable database container %q is unavailable.\n' "$container" >&2
  exit 69
fi

DOCKER_HOST="$docker_host" docker exec "$container" \
  psql -U postgres -d postgres -Atqc "
    select case
      when to_regprocedure('public.availability_slots_authoritative(uuid,uuid,uuid,date,integer,uuid)') is not null
       and to_regprocedure('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)') is not null
       and to_regclass('public.company_schedule_versions') is not null
      then 'ready'
      else 'missing'
    end;
  " | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the disposable database is missing the migrated P3 schedule authority.' >&2
  exit 69
}

DOCKER_HOST="$docker_host" docker exec -i "$container" \
  psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$test_file"
