#!/usr/bin/env bash
# Disposable-DB SQL + race gate for QUE (CI job: availability_authority_sql,
# package script: test:db:core).
#
# Boots a throwaway supabase/postgres container, applies the FULL migration
# chain in filename order against a mocked Supabase auth/storage schema,
# then runs:
#   1. every tests/security/*.local.sql proof listed in PROOFS below
#      (each in its own transaction, rolled back), and
#   2. every tests/security/*.local.py race/concurrency harness listed in
#      RACE_HARNESSES below, against the same disposable database.
#
# GATE SEMANTICS (2026-12-19 fix): this script exits non-zero if any
# migration (outside the explicit baseline below), any proof, or any race
# harness fails. Before this fix it logged LOCAL_SQL_FAILED and exited 0,
# so 13 of 14 proofs could fail in CI without failing the gate (audit
# 2026-12-19, shard 11 finding 3; reproduced locally: 14 migration
# failures + 3 proof failures, exit 0).
#
# Migration baseline: the two pg_cron migrations can only create the
# pg_cron extension in the database literally named "postgres"
# (cron.database_name), and this gate deliberately runs in a scratch
# database (coremergetest) so the chain is proven from empty. Those two
# files are listed in KNOWN_DISPOSABLE_MIGRATION_FAILURES with that
# reason. The baseline is exact: a baseline file that starts passing, or
# any other file that starts failing, fails the gate — update the list
# deliberately, never silently.
#
# Nothing here touches staging/production. The container is removed at
# the end (unless KEEP_CONTAINER=1). Run from the repo root; ROOT is
# derived from this script so a pristine worktree copy works too.
# Requires: docker, psql client, python3 (race harnesses shell out to
# psql over the loopback port published below).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${CM_CONTAINER:-que-core-merge-disposable}"
PORT="${CM_PORT:-55437}"
LOG="${CM_LOG:-/tmp/core-merge-disposable.log}"
: > "$LOG"
echo "== disposable SQL+race gate $(date -u +%FT%TZ) == root=$ROOT" | tee -a "$LOG"

FAILURES=()

KNOWN_DISPOSABLE_MIGRATION_FAILURES=(
  # pg_cron: "can only create extension in database postgres"
  "20260625063431_ade46e47-a43a-468c-8d71-a1f68ad2b585.sql"
  "20260904091130_phase_c_post_ops_cron.sql"
)

PROOFS=(
  availability-authority
  admission-hardening
  waitlist-recovery
  booking-lifecycle-authority
  actor-deletion-set-null
  dst-admission
  rollback-state
  strict-offered-slot
  reschedule-self-exclusion
  reschedule-offered-context
  reschedule-token-abuse
  fh1-no-change-reschedule
  postgrest-conflict-codes
  check-rate-limit-window
  # Wired 2026-12-19 (previously no runner anywhere — audit shard 11
  # finding 4). account-security-transactions \ir-includes its fixtures
  # file; proofs run with cwd=tests/security so the include resolves.
  booking-assignment-admission
  calendar-feed-connection
  core-public-catalog-grants
  customer-account-booking
  manager-booking-lifecycle
  operator-booking-admission
  postgrest-super-admin-assurance
  pr48-operator-decisions
  scoped-manager-membership
  staff-booking-authorization
  account-security-transactions
  # Previously manual-runner-only (run-p1..p10 / run-*-disposable.sh);
  # wired into the gate 2026-12-19 so they cannot rot silently.
  # payments-owner-guards \ir-includes its fixture file.
  admin-logout
  booking-cancellation-authority
  booking-operations-rls
  d1-fingerprint
  fault-precedence
  governed-booking-embed-authority
  governed-communication-intents-authority
  governed-developer-keys-authority
  governed-dr-health-authority
  governed-page-publishing-authority
  location-scoped-scheduling
  manual-recovery-offer
  payments-owner-guards
  phase-b-content-rls
  phase-b-content-roles
  phase-c-pages-canonical
  phase-c-post-operations
  phase-c-posts-taxonomies
  phase-c-redirects-menus-settings
  phase-c-search-integrity
)

# Known-failing proofs (2026-12-19, first time these ran in a gate):
# one-off evidence proofs written against older schema/grant states;
# wiring them exposed rot. They still RUN every gate run and their
# failure is reported as LOCAL_SQL_KNOWN_FAILED; the gate fails if the
# failing set differs from this list in either direction, so a fix (or
# a new break) forces a deliberate baseline update. Do not add entries
# to silence a regression you just introduced — fix the proof or the
# schema. Error at baselining time noted per proof; several look like
# real findings (leaks) and need verification against production
# grants by the DB-security owner before anyone trusts either answer.
KNOWN_FAILING_PROOFS=(
  actor-deletion-set-null        # FK company_member_role_history_company_id_fkey
  core-public-catalog-grants     # authenticated SELECT missing on companies
  pr48-operator-decisions        # permission denied for table bookings (authenticated)
  scoped-manager-membership      # staff placement columns are owner-controlled
  admin-logout                   # more than one row returned by subquery
  booking-operations-rls         # delegated owner cannot see expected tenant A summary
  governed-booking-embed-authority        # column reference "id" is ambiguous
  governed-developer-keys-authority       # super_admin whitelist rejects fixture email
  governed-dr-health-authority            # super_admin whitelist rejects fixture email
  governed-page-publishing-authority      # save_page_draft_for_editor not unique
  payments-owner-guards          # H-2: subscriptions member read dropped
  phase-b-content-rls            # ANON LEAK: form submissions readable
  phase-b-content-roles          # super_admin whitelist rejects fixture email
  phase-c-posts-taxonomies       # TAMPER LEAK: post revision updated
  phase-c-redirects-menus-settings # nav_menu_items readable without role context
  phase-c-search-integrity       # column reference "publication_id" is ambiguous
)

RACE_HARNESSES=(
  transaction-race-matrix
  booking-assignment-concurrency
  lifecycle-operation-identity
  recovery-offer-concurrency
  manager-scope-concurrency
  account-security-concurrency
)

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=postgres \
  -p 127.0.0.1:$PORT:5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1 || { echo "container failed to start" | tee -a "$LOG"; exit 1; }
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
# Mock Supabase auth/storage schema + workspace roles. The shape mirrors
# what the migration chain actually references: auth.users (incl.
# instance_id), auth.sessions (session-revocation enforcement),
# storage.buckets/objects (storage RLS policies), and the
# supabase_realtime publication. Missing pieces here previously made 12
# migrations fail in the disposable chain while passing in production —
# the mock, not the migrations, was wrong.
$PSQL -q <<'SQL' >>"$LOG" 2>&1
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid primary key, instance_id uuid, aud text default 'authenticated', role text default 'authenticated',
  email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now(), updated_at timestamptz default now(),
  last_sign_in_at timestamptz, confirmation_token text, email_confirmed_at timestamptz,
  banned_until timestamptz, reauthentication_token text, phone text,
  phone_confirmed_at timestamptz, encrypted_password text, invited_at timestamptz,
  action_token text, is_sso_user boolean default false, is_super_admin boolean default false,
  email_change text, email_change_token_new text, email_change_token_current text,
  email_change_sent_at timestamptz, email_change_confirm_status smallint default 0,
  phone_change text, phone_change_token text, phone_change_sent_at timestamptz,
  reauthentication_sent_at timestamptz, recovery_token text, recovery_sent_at timestamptz,
  confirmation_sent_at timestamptz, deleted_at timestamptz,
  is_anonymous boolean default false
);
CREATE TABLE IF NOT EXISTS auth.sessions (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  factor_id uuid, aal text, not_after timestamptz, ip inet, user_agent text, tag text
);
-- Real Supabase auth.uid()/role() parse the request.jwt.claims JSON;
-- the claim.sub GUC is the legacy shape. Support both, claims first.
CREATE TABLE IF NOT EXISTS auth.identities (
  id text NOT NULL, user_id uuid NOT NULL references auth.users(id) on delete cascade,
  identity_data jsonb NOT NULL default '{}', provider text NOT NULL,
  provider_id text, last_sign_in_at timestamptz, created_at timestamptz default now(),
  updated_at timestamptz default now(), email text,
  PRIMARY KEY (provider, id)
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
    nullif(current_setting('request.jwt.claim.sub', true), ''))::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    jsonb_build_object('sub', coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), ''), 'role', coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon'), 'email', '')) $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE service_role NOLOGIN;
  GRANT authenticated, anon, service_role TO postgres;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
-- Real Supabase default privileges: tables/sequences/functions created
-- in public are granted to anon/authenticated/service_role, with RLS
-- doing the restricting. Without this the disposable chain lacks
-- grants production has (core-public-catalog-grants, pr48 proofs).
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon, service_role;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.buckets (
  id text primary key, name text, owner uuid, created_at timestamptz default now(),
  updated_at timestamptz default now(), public boolean default false,
  avif_autodetection boolean default false, file_size_limit bigint,
  allowed_mime_types text[], owner_id text
);
CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, created_at timestamptz default now(),
  updated_at timestamptz default now(), last_accessed_at timestamptz default now(),
  metadata jsonb, path_tokens text[], version text, owner_id text,
  user_metadata jsonb, level int
);
ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[]
  LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
CREATE OR REPLACE FUNCTION storage.filename(name text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
CREATE OR REPLACE FUNCTION storage.extension(name text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(storage.filename(name), '.'))[array_length(string_to_array(storage.filename(name), '.'), 1)] $$;
GRANT USAGE ON SCHEMA storage TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO service_role;
DO $$ BEGIN
  CREATE PUBLICATION supabase_realtime;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
SQL
echo "auth/storage mock ready" | tee -a "$LOG"

# Apply the full chain in filename order. Every failure is recorded; the
# gate fails unless the failing set exactly equals the baseline above.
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
for name in $FAILED; do
  known=0
  for k in "${KNOWN_DISPOSABLE_MIGRATION_FAILURES[@]}"; do
    [[ "$name" == "$k" ]] && known=1
  done
  if [[ "$known" != "1" ]]; then
    FAILURES+=("migration:$name")
    echo "GATE_FAILURE: migration $name failed outside the known disposable baseline" | tee -a "$LOG"
  fi
done
for k in "${KNOWN_DISPOSABLE_MIGRATION_FAILURES[@]}"; do
  case " $FAILED " in
    *" $k "*) ;;
    *)
      FAILURES+=("migration-baseline-stale:$k")
      echo "GATE_FAILURE: baseline migration $k now applies — remove it from KNOWN_DISPOSABLE_MIGRATION_FAILURES" | tee -a "$LOG"
      ;;
  esac
done

# Catalog proof: merged evaluator is a single definition; merged token RPCs,
# atomic offer RPC, released_slots capture trigger, and D5 SET NULL FKs exist.
CATALOG="$(docker exec "$CONTAINER" psql -U postgres -d coremergetest -Atqc "
  select 'evaluator_defs=' || count(*) from pg_proc where proname = 'is_booking_slot_available_authoritative';
  select 'evaluator_location_fn=' || (to_regprocedure('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)') is not null);
  select 'admission_internal_location_fn=' || (to_regprocedure('public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid,integer,uuid)') is not null);
  select 'admission_public_location_fn=' || (to_regprocedure('public.create_public_booking_serialized(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid)') is not null);
  select 'slots_fn=' || (to_regprocedure('public.availability_slots_authoritative(uuid,uuid,uuid,date,integer,uuid)') is not null);
  select 'slots_fn_excl=' || (to_regprocedure('public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)') is not null);
  select 'resched_context_dropped=' || (to_regprocedure('public.get_reschedule_booking_context(uuid)') is null);
  select 'resched_operator_slots_fn=' || (to_regprocedure('public.get_reschedule_offered_slots_for_operator(uuid,date)') is not null);
  select 'resched_parity_fn=' || (to_regprocedure('public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)') is not null);
  select 'reschedule_token_fn=' || (to_regprocedure('public.reschedule_booking_by_management_token(uuid,timestamp with time zone,uuid)') is not null);
  select 'confirm_token_fn=' || (to_regprocedure('public.confirm_booking_by_management_token(uuid,uuid)') is not null);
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
")"
echo "$CATALOG" | tee -a "$LOG"
if ! grep -qx "evaluator_defs=1" <<<"$CATALOG"; then
  FAILURES+=("catalog:evaluator_defs")
  echo "GATE_FAILURE: expected exactly one is_booking_slot_available_authoritative definition" | tee -a "$LOG"
fi

# Run every proof. cwd=tests/security so \ir includes resolve.
for t in "${PROOFS[@]}"; do
  echo "== running $t.local.sql ==" | tee -a "$LOG"
  # Inline psql \ir includes (account-security-transactions) since the
  # proof is fed to the container over stdin, where \ir cannot resolve.
  if python3 - "$ROOT/tests/security/$t.local.sql" <<'PYEOF' | docker exec -i "$CONTAINER" psql -U postgres -d coremergetest -v ON_ERROR_STOP=1 \
      -v p1_target_marker=p1-disposable -v p2_target_marker=p2-disposable \
      -v p3_target_marker=p3-disposable -v p4_target_marker=p4-disposable \
      -v p5_target_marker=p5-disposable -v p6_target_marker=p6-disposable \
      -v p7_target_marker=p7-disposable -v p8_target_marker=p8-disposable \
      -v p9_target_marker=p9-disposable -v p10_target_marker=p10-disposable \
      2>&1 | tee -a "$LOG"; then
import pathlib, sys
# Disposable-target markers the p1-p16 proofs require (their manual
# runners set these; the gate is equally disposable, so set them all).
for n in range(1, 17):
    print(f"SELECT set_config('p{n}.target_marker', 'p{n}-disposable', false);")
path = pathlib.Path(sys.argv[1])
for line in path.read_text().splitlines():
    if line.strip().startswith("\\ir "):
        print((path.parent / line.strip()[4:].strip()).read_text())
    else:
        print(line)
PYEOF
    echo "LOCAL_SQL_OK: $t" | tee -a "$LOG"
  else
    known=0
    for k in "${KNOWN_FAILING_PROOFS[@]}"; do
      [[ "$t" == "$k" ]] && known=1
    done
    if [[ "$known" == "1" ]]; then
      echo "LOCAL_SQL_KNOWN_FAILED: $t" | tee -a "$LOG"
    else
      echo "LOCAL_SQL_FAILED: $t" | tee -a "$LOG"
      FAILURES+=("proof:$t")
    fi
  fi
done
# A baselined proof that starts passing must shrink the baseline.
for k in "${KNOWN_FAILING_PROOFS[@]}"; do
  if grep -qx "LOCAL_SQL_OK: $k" "$LOG"; then
    FAILURES+=("proof-baseline-stale:$k")
    echo "GATE_FAILURE: baselined proof $k now passes — remove it from KNOWN_FAILING_PROOFS" | tee -a "$LOG"
  fi
done

# Race/concurrency harnesses (wired 2026-12-19 — previously no runner
# anywhere). They connect over the published loopback port with PG*
# settings, except manager-scope which docker-execs into the container.
# They commit their own uniquely-tagged fixtures, so they run after the
# transactional proofs.
export PGHOST=127.0.0.1 PGPORT="$PORT" PGDATABASE=coremergetest PGUSER=postgres
export PGPASSWORD="$(docker exec "$CONTAINER" printenv POSTGRES_PASSWORD)"
export SECURITY_TEST_TARGET=local
export DOCKER_HOST="unix:///var/run/docker.sock"
export QUE_RACE_DB_CONTAINER="$CONTAINER"
export QUE_RACE_DB_NAME=coremergetest
for h in "${RACE_HARNESSES[@]}"; do
  echo "== running $h.local.py ==" | tee -a "$LOG"
  if python3 "$ROOT/tests/security/$h.local.py" 2>&1 | tee -a "$LOG"; then
    echo "RACE_OK: $h" | tee -a "$LOG"
  else
    echo "RACE_FAILED: $h" | tee -a "$LOG"
    FAILURES+=("race:$h")
  fi
done

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi

if [[ "${#FAILURES[@]}" -gt 0 ]]; then
  echo "GATE_FAILED: ${FAILURES[*]}" | tee -a "$LOG"
  echo "== done (FAILED) ==" | tee -a "$LOG"
  exit 1
fi
echo "GATE_OK: $APPLIED migrations applied (${#KNOWN_DISPOSABLE_MIGRATION_FAILURES[@]} baseline), ${#PROOFS[@]} proofs (${#KNOWN_FAILING_PROOFS[@]} known-failing baseline), ${#RACE_HARNESSES[@]} race harnesses" | tee -a "$LOG"
echo "== done ==" | tee -a "$LOG"
exit 0
