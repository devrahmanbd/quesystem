#!/usr/bin/env bash
# Disposable-DB verification for manual recovery / waitlist-offer mutations
# (migration 20261215160000). Boots a throwaway supabase/postgres container
# on loopback, applies the FULL migration chain in filename order, and runs
# tests/security/manual-recovery-offer.local.sql. Nothing here touches
# staging/production. The container is removed at the end (unless
# KEEP_CONTAINER=1). Run from the repo root on the server.
#
# Adapted from scripts/run-waitlist-recovery-disposable.sh (same harness
# quirks: init-complete marker wait, mock auth schema, per-file failure
# recording). The chain has pre-existing environment failures
# (storage/realtime/auth provisioning gaps in the mock); this script
# reports them but judges the run by the manual-recovery migration + the
# .local.sql assertions.
set -uo pipefail
ROOT="${MR_ROOT:-$(pwd)}"
CONTAINER="${MR_CONTAINER:-mr-disposable}"
PORT="${MR_PORT:-55441}"
LOG="/tmp/mr-disposable.log"
: > "$LOG"
echo "== disposable manual-recovery run $(date -u +%FT%TZ) root=$ROOT ==" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=disposable-local-only \
  -e POSTGRES_DB=postgres \
  -p 127.0.0.1:$PORT:5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1
echo "container started" | tee -a "$LOG"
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
docker exec "$CONTAINER" pg_isready -U postgres </dev/null || { echo "DB never became ready" | tee -a "$LOG"; exit 1; }

docker exec "$CONTAINER" psql -U postgres -d postgres -qc "CREATE DATABASE mrtest;" </dev/null >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d mrtest -v ON_ERROR_STOP=0"
# Mock Supabase auth schema + workspace roles. auth.sessions is included
# because current_session_active() (20261204140000) reads it.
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
  id uuid primary key, user_id uuid references auth.users(id) on delete cascade,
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

FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d mrtest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"
case "$FAILED" in
  *20261215160000*) echo "MANUAL_RECOVERY_MIGRATION_FAILED" | tee -a "$LOG" ;;
esac

docker exec "$CONTAINER" psql -U postgres -d mrtest -Atqc "
  select 'audit_table=' || (to_regclass('public.recovery_action_events') is not null)
  || ' offer_rpc=' || (to_regprocedure('public.offer_released_slot_to_waitlist_for_operator(uuid,uuid,uuid)') is not null)
  || ' task_rpc=' || (to_regprocedure('public.transition_recovery_task_for_operator(uuid,text,uuid)') is not null)
  || ' board_rpc=' || (to_regprocedure('public.list_released_slots_for_recovery()') is not null);
" </dev/null | tee -a "$LOG"

echo "== running manual-recovery-offer.local.sql ==" | tee -a "$LOG"
if docker exec -i "$CONTAINER" psql -U postgres -d mrtest -v ON_ERROR_STOP=1 < "$ROOT/tests/security/manual-recovery-offer.local.sql" 2>&1 | tee -a "$LOG"; then
  echo "LOCAL_SQL_OK" | tee -a "$LOG"
  RESULT=0
else
  echo "LOCAL_SQL_FAILED" | tee -a "$LOG"
  RESULT=1
fi

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
exit $RESULT
