#!/usr/bin/env bash
# Disposable-DB verification for the QUE Core backend merge (muse-on-backend).
# Boots a throwaway supabase/postgres container, applies the FULL migration
# chain in filename order (base -> 20261125040000 availability authority ->
# 20261125050000 admission -> 20261125051000 waitlist -> 20261125052000
# lifecycle -> 20261125053000 wallet ledger -> 20261125060000 D5 actor
# deletion), then runs every round's local proof SQL:
#   availability-authority, admission-hardening, waitlist-recovery,
#   booking-lifecycle-authority, actor-deletion-set-null,
#   dst-admission, rollback-state (Phase 01 assurance additions),
#   strict-offered-slot (DST-A fix, 20261127120000),
#   fh1-no-change-reschedule (F-H1 fix, 20261127130000),
#   reschedule-self-exclusion (owner decision 2026-11-28, 20261128090000),
#   reschedule-offered-context (WS11 read contracts, 20261128100000;
#   WS12 protected-RPC hardening, 20261128110000),
#   reschedule-token-abuse (WS13 volatility + ordering fix,
#   20261128120000),
#   check-rate-limit-window (WS25 window-floor fix,
#   20261128150000; multi-transaction by design — see the file).
# Nothing here touches staging/production. The container is removed at the
# end (unless KEEP_CONTAINER=1). Run from the repo root on the server.
# ROOT is derived from this script so a pristine worktree copy works too.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${CM_CONTAINER:-core-merge-disposable}"
PORT="${CM_PORT:-55437}"
LOG="/tmp/core-merge-disposable.log"
: > "$LOG"
echo "== disposable core-merge run $(date -u +%FT%TZ) == root=$ROOT" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=postgres \
  -p 127.0.0.1:$PORT:5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1
echo "container started" | tee -a "$LOG"
# The supabase/postgres entrypoint boots a temporary server for setup and
# then restarts it; pg_isready alone can pass against the temporary server.
# Wait for the init-complete marker, which is only logged once setup is done
# and the final server is up.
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

docker exec "$CONTAINER" psql -U postgres -d postgres -qc "CREATE DATABASE coremergetest;" >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d coremergetest -v ON_ERROR_STOP=0"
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
# merge result. A file is re-applied only if it failed.
FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d coremergetest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"
if [[ -n "$FAILED" ]]; then echo "CHAIN_FAILED" | tee -a "$LOG"; fi

# Catalog proof: merged evaluator is a single definition; merged token RPCs,
# atomic offer RPC, released_slots capture trigger, and D5 SET NULL FKs exist.
docker exec "$CONTAINER" psql -U postgres -d coremergetest -Atqc "
  select 'evaluator_defs=' || count(*) from pg_proc where proname = 'is_booking_slot_available_authoritative';
  select 'evaluator_location_fn=' || (to_regprocedure('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)') is not null);
  select 'admission_internal_location_fn=' || (to_regprocedure('public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid,integer,uuid)') is not null);
  select 'admission_public_location_fn=' || (to_regprocedure('public.create_public_booking_serialized(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid)') is not null);
  select 'slots_fn=' || (to_regprocedure('public.availability_slots_authoritative(uuid,uuid,uuid,date,integer,uuid)') is not null);
  select 'slots_fn_excl=' || (to_regprocedure('public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)') is not null);
  select 'resched_context_dropped=' || (to_regprocedure('public.get_reschedule_booking_context(uuid)') is null);
  select 'resched_operator_slots_fn=' || (to_regprocedure('public.get_reschedule_offered_slots_for_operator(uuid,date)') is not null);
  select 'resched_parity_fn=' || (to_regprocedure('public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)') is not null);
  select 'resched_token_slots_fn=' || (to_regprocedure('public.reschedule_offered_slots_by_management_token(uuid,date)') is not null);
  select 'reschedule_token=' || (to_regprocedure('public.reschedule_booking_by_management_token(uuid,timestamp with time zone,integer)') is not null);
  select 'confirm_token=' || (to_regprocedure('public.confirm_booking_by_management_token(uuid,integer)') is not null);
  select 'reschedule_operator=' || (to_regprocedure('public.reschedule_booking_for_operator(uuid,integer,timestamp with time zone,uuid)') is not null);
  select 'offer_rpc=' || (to_regprocedure('public.offer_waitlist_slot(uuid,uuid,uuid,text,text,text,text,text,jsonb,timestamp with time zone)') is not null);
  select 'released_slots=' || (to_regclass('public.released_slots') is not null);
  select 'capture_trigger=' || (EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'bookings_capture_released_slot'));
  select 'set_null_fks=' || count(*) from (values
    ('booking_lifecycle_events','actor_id'),('booking_cancellation_work','requested_by'),
    ('page_lifecycle_events','actor_id'),('booking_embed_publications','created_by'),
    ('booking_embed_publications','revoked_by'),('booking_embed_publication_origins','created_by'),
    ('booking_embed_publication_origins','retired_by'),('booking_embed_lifecycle_events','actor_id'),
    ('system_updates','requested_by'),('platform_observability','updated_by'),
    ('platform_settings','updated_by')) as t(tbl,col)
  where to_regclass('public.'||tbl) is not null and exists (
    select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = ('public.'||tbl)::regclass and c.contype='f' and c.confrelid='auth.users'::regclass
    and a.attname = col and pg_get_constraintdef(c.oid) like '%ON DELETE SET NULL%');
" | tee -a "$LOG"

# Run every round's local proof SQL in dependency order. Each file runs in
# its own transaction and rolls its seed rows back.
for t in availability-authority admission-hardening waitlist-recovery booking-lifecycle-authority actor-deletion-set-null dst-admission rollback-state strict-offered-slot reschedule-self-exclusion reschedule-offered-context reschedule-token-abuse fh1-no-change-reschedule postgrest-conflict-codes check-rate-limit-window; do
  echo "== running $t.local.sql ==" | tee -a "$LOG"
  if docker exec -i "$CONTAINER" psql -U postgres -d coremergetest -v ON_ERROR_STOP=1 < "$ROOT/tests/security/$t.local.sql" 2>&1 | tee -a "$LOG"; then
    echo "LOCAL_SQL_OK: $t" | tee -a "$LOG"
  else
    echo "LOCAL_SQL_FAILED: $t" | tee -a "$LOG"
  fi
done

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
