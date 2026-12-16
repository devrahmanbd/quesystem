#!/usr/bin/env bash
# Disposable-DB verification for the location-scoped scheduling proof
# (tests/security/location-scoped-scheduling.local.sql). Boots a throwaway
# supabase/postgres container, applies the FULL migration chain in
# filename order, and runs the proof. Nothing here touches
# staging/production. The container is removed at the end (unless
# KEEP_CONTAINER=1). Run from anywhere; paths resolve to the repo root.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${LS_CONTAINER:-locsched-disposable}"
PORT="${LS_PORT:-55447}"
LOG="/tmp/location-scoped-scheduling-disposable.log"
: > "$LOG"
echo "== disposable location-scoped scheduling run $(date -u +%FT%TZ) ==" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=faultprec-test-only \
  -e POSTGRES_DB=postgres \
  -p 127.0.0.1:$PORT:5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1
echo "container started" | tee -a "$LOG"
# The supabase/postgres entrypoint boots a temporary server for setup and
# then restarts it; pg_isready alone can pass against the temporary server.
# Wait for the init-complete marker, which is only logged once setup is
# done and the final server is up.
for i in $(seq 1 150); do
  if docker logs "$CONTAINER" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up"; then break; fi
  sleep 2
done
ok=0
for i in 1 2 3 4 5 6; do
  if docker logs "$CONTAINER" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up"; then ok=1; break; fi
  sleep 3
done
if [[ "$ok" != "1" ]]; then echo "DB init never completed" | tee -a "$LOG"; exit 1; fi
sleep 3
docker exec "$CONTAINER" pg_isready -U postgres || { echo "DB never became ready" | tee -a "$LOG"; exit 1; }

docker exec $CONTAINER psql -U postgres -d postgres -qc "CREATE DATABASE loctest;" >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d loctest -v ON_ERROR_STOP=0"
# Mock Supabase auth schema + workspace roles (same shape as the other
# disposable runners).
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
CREATE TABLE IF NOT EXISTS auth.sessions (
  id uuid primary key, user_id uuid,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  not_after timestamptz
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

# Apply the full chain in filename order. Failures are recorded per file
# and the run continues, so pre-existing unrelated breakage does not hide
# the location result (the same continue-on-error discipline as
# `bun run test:db:core`; applied/failed counts are printed at the end
# and compared against the recorded chain baseline).
FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d loctest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"

echo "== running location-scoped-scheduling.local.sql ==" | tee -a "$LOG"
PROOF_OK=1
if docker exec -i "$CONTAINER" psql -U postgres -d loctest -v ON_ERROR_STOP=1 < "$ROOT/tests/security/location-scoped-scheduling.local.sql" 2>&1 | tee -a "$LOG"; then
  echo "LOCATION_SCOPED_SCHEDULING_OK" | tee -a "$LOG"
else
  echo "LOCATION_SCOPED_SCHEDULING_FAILED" | tee -a "$LOG"
  PROOF_OK=0
fi
case "$FAILED" in
  *20261215120000_location_scoped_scheduling.sql*) PROOF_OK=0 ;;
esac

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
[[ "$PROOF_OK" == "1" ]]
