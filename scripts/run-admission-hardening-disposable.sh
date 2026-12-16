#!/usr/bin/env bash
# Disposable-DB verification for the admission-hardening migration.
# Boots a throwaway supabase/postgres container, applies the FULL migration
# chain in filename order, and runs tests/security/admission-hardening.local.sql.
# Nothing here touches staging/production. The container is removed at the end
# (unless KEEP_CONTAINER=1). Run from the repo root on the server.
set -uo pipefail
ROOT="/opt/quesystem2-muse-admission"
CONTAINER="${ADM_CONTAINER:-admhard-disposable}"
PORT="${ADM_PORT:-55435}"
LOG="/tmp/admission-hardening-disposable.log"
: > "$LOG"
echo "== disposable admission-hardening run $(date -u +%FT%TZ) ==" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=admhard-test-only \
  -e POSTGRES_DB=postgres \
  -p 127.0.0.1:$PORT:5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1
echo "container started" | tee -a "$LOG"
# The supabase/postgres entrypoint boots a temporary server for setup and
# then restarts it; pg_isready alone can pass against the temporary server
# (run #2 died on exactly that). Wait for the init-complete marker, which
# is only logged once setup is done and the final server is up.
for i in $(seq 1 150); do
  if docker logs "$CONTAINER" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up"; then break; fi
  sleep 2
done
# Re-check the marker a few times: under load a single `docker logs` can
# miss it even though the loop just saw it (run #4 flaked exactly here).
ok=0
for i in 1 2 3 4 5 6; do
  if docker logs "$CONTAINER" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up"; then ok=1; break; fi
  sleep 3
done
if [[ "$ok" != "1" ]]; then echo "DB init never completed" | tee -a "$LOG"; exit 1; fi
sleep 3
docker exec "$CONTAINER" pg_isready -U postgres || { echo "DB never became ready" | tee -a "$LOG"; exit 1; }

docker exec $CONTAINER psql -U postgres -d postgres -qc "CREATE DATABASE admtest;" >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d admtest -v ON_ERROR_STOP=0"
# Mock Supabase auth schema + workspace roles (same shape as dev-local-postgres.sh).
$PSQL -q <<'SQL' >>"$LOG" 2>&1
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid primary key, aud text default 'authenticated', role text default 'authenticated',
  email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now(), updated_at timestamptz default now(),
  last_sign_in_at timestamptz, confirmation_token text, email_confirmed_at timestamptz,
  banned_until timestamptz, reauthentication_token text, phone text,
  phone_confirmed_at timestamptz, encrypted_password text, invited_at timestamptz,
  action_token text, is_sso_user boolean default false
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    jsonb_build_object('sub', coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), ''), 'role', coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon'), 'email', '')) $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE service_role NOLOGIN;
  GRANT authenticated, anon, service_role TO postgres;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon, service_role;
CREATE SCHEMA IF NOT EXISTS storage;
SQL
echo "auth mock ready" | tee -a "$LOG"

# Apply the full chain in filename order. Failures are recorded per file and
# the run continues, so pre-existing unrelated breakage does not hide the
# availability result. A file is re-applied only if it failed.
FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d admtest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"

docker exec "$CONTAINER" psql -U postgres -d admtest -Atqc "
  select 'evaluator=' || (to_regprocedure('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)') is not null)
  || ' slots=' || (to_regprocedure('public.availability_slots_authoritative(uuid,uuid,uuid,date,integer,uuid)') is not null)
  || ' admission=' || (to_regprocedure('public.create_public_booking_serialized(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid)') is not null)
  || ' admission_internal=' || (to_regprocedure('public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid,integer,uuid)') is not null)
  || ' series=' || (to_regprocedure('public.create_public_booking_series(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,integer,integer,uuid)') is not null)
  || ' reschedule=' || (to_regprocedure('public.reschedule_booking_by_management_token(uuid,timestamp with time zone,integer)') is not null)
  || ' confirm=' || (to_regprocedure('public.confirm_booking_by_management_token(uuid,integer)') is not null)
  || ' bizhours=' || (to_regclass('public.company_business_hours') is not null)
  || ' busyblocks=' || (to_regclass('public.staff_calendar_busy_blocks') is not null);
" | tee -a "$LOG"

echo "== running admission-hardening.local.sql ==" | tee -a "$LOG"
if docker exec -i "$CONTAINER" psql -U postgres -d admtest -v ON_ERROR_STOP=1 < "$ROOT/tests/security/admission-hardening.local.sql" 2>&1 | tee -a "$LOG"; then
  echo "LOCAL_SQL_OK" | tee -a "$LOG"
else
  echo "LOCAL_SQL_FAILED" | tee -a "$LOG"
fi

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
