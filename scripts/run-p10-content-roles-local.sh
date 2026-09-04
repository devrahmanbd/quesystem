#!/usr/bin/env bash
set -euo pipefail

# Phase B content-roles authority suite (TODO.md steps 13–14).
# Runs tests/security/phase-b-content-roles.local.sql against the disposable
# loopback Supabase database container, following the P1–P9 runner contract.

if [[ "${SECURITY_TEST_TARGET:-}" != "local" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=local for the disposable local Phase B role test.' >&2
  exit 64
fi

docker_host="${P10_LOCAL_DOCKER_HOST:-${DOCKER_HOST:-}}"
if [[ -z "$docker_host" || "$docker_host" != unix://* ]]; then
  printf '%s\n' 'Refusing to run: P10_LOCAL_DOCKER_HOST or DOCKER_HOST must be a local Unix socket.' >&2
  exit 64
fi

container="${P10_LOCAL_DB_CONTAINER:-supabase_db_qubickle}"
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/phase-b-content-roles.local.sql"
migrations_dir="$project_root/supabase/migrations"

if ! DOCKER_HOST="$docker_host" docker inspect "$container" >/dev/null 2>&1; then
  printf 'Refusing to run: local disposable database container %q is unavailable.\n' "$container" >&2
  exit 69
fi

# The suite needs the role vocabulary landed. Apply the two Phase B migrations
# idempotently before the fixture (ALTER TYPE ADD VALUE is IF NOT EXISTS-safe;
# the permission inserts are ON CONFLICT-safe).
for migration in \
  "$migrations_dir/20260904090000_phase_b_content_roles.sql" \
  "$migrations_dir/20260904090001_phase_b_content_role_permissions.sql"; do
  DOCKER_HOST="$docker_host" docker exec -i "$container" \
    psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$migration"
done

DOCKER_HOST="$docker_host" docker exec "$container" \
  psql -U postgres -d postgres -Atqc "
    select case
      when exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
                   where t.typname = 'app_role' and e.enumlabel = 'content_editor')
       and to_regclass('public.company_member_role_history') is not null
       and exists (select 1 from public.permissions where key = 'seo.manage')
      then 'ready'
      else 'missing'
    end;
  " | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the disposable database is missing the Phase B role schema.' >&2
  exit 69
}

DOCKER_HOST="$docker_host" docker exec -i "$container" \
  psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -c "SELECT set_config('p10.target_marker', 'p10-disposable', false);" \
  < "$test_file"

printf '%s\n' 'Phase B content-roles authority suite passed.'
