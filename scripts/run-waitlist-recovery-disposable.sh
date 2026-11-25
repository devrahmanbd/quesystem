#!/usr/bin/env bash
# Disposable-DB verification for the waitlist-recovery migration
# (20261125051000). Boots a throwaway supabase/postgres container,
# applies the FULL migration chain in filename order, and runs
# tests/security/waitlist-recovery.local.sql. Nothing here touches
# staging/production. The container is removed at the end (unless
# KEEP_CONTAINER=1). Run from the repo root on the server.
#
# Adapted from scripts/run-availability-authority-disposable.sh (same
# harness quirks: the init-complete marker wait, the mock auth schema,
# per-file failure recording). The chain has pre-existing environment
# failures (11 in the availability round: storage/realtime/auth
# provisioning gaps); this script reports them but judges the run by
# the waitlist migration + the .local.sql.
set -uo pipefail
ROOT="/opt/quesystem2-muse-waitlist"
CONTAINER="${WL_CONTAINER:-wl-disposable}"
PORT="${WL_PORT:-55434}"
LOG="/tmp/wl-disposable.log"
: > "$LOG"
echo "== disposable waitlist-recovery run $(date -u +%FT%TZ) ==" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=postgres \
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

docker exec $CONTAINER psql -U postgres -d postgres -qc "CREATE DATABASE wltest;" >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d wltest -v ON_ERROR_STOP=0"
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
# waitlist result. A file is re-applied only if it failed.
FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d wltest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"

docker exec "$CONTAINER" psql -U postgres -d wltest -Atqc "
  select 'released_slots=' || (to_regclass('public.released_slots') is not null)
  || ' offer_rpc=' || (to_regprocedure('public.offer_waitlist_slot(uuid,uuid,uuid,text,text,text,text,text,jsonb,timestamp with time zone)') is not null)
  || ' trigger=' || (EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'bookings_capture_released_slot'))
  || ' waitlist_check=' || (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'waitlist_status_check');
" | tee -a "$LOG"

echo "== running waitlist-recovery.local.sql ==" | tee -a "$LOG"
if docker exec -i "$CONTAINER" psql -U postgres -d wltest -v ON_ERROR_STOP=1 < "$ROOT/tests/security/waitlist-recovery.local.sql" 2>&1 | tee -a "$LOG"; then
  echo "LOCAL_SQL_OK" | tee -a "$LOG"
else
  echo "LOCAL_SQL_FAILED" | tee -a "$LOG"
fi

# Backfill proof (outside the rolled-back .local.sql): a booking cancelled
# BEFORE the migration would never fire the capture trigger (an INSERT
# with status='cancelled' does not). Re-running the migration's backfill
# statement must record it.
echo "== backfill proof ==" | tee -a "$LOG"
docker exec -i "$CONTAINER" psql -U postgres -d wltest -v ON_ERROR_STOP=1 -q <<'SQL' | tee -a "$LOG"
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('72000000-0000-0000-0000-0000000000bf', 'authenticated', 'authenticated', 'wl-backfill-owner@example.invalid', '{}', '{}', now(), now());
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES ('71000000-0000-0000-0000-0000000000bf', '72000000-0000-0000-0000-0000000000bf', 'wl-backfill', 'WL backfill tenant', 'America/Toronto', true);
INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('73000000-0000-0000-0000-0000000000bf', '71000000-0000-0000-0000-0000000000bf', 'WL backfill staff');
INSERT INTO public.services (
  id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
  is_active, assignment_mode
)
VALUES ('74000000-0000-0000-0000-0000000000bf', '71000000-0000-0000-0000-0000000000bf', 'WL backfill service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single');
INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email, cancel_reason, updated_at)
VALUES ('75000000-0000-0000-0000-0000000000bf', '71000000-0000-0000-0000-0000000000bf', '74000000-0000-0000-0000-0000000000bf', '73000000-0000-0000-0000-0000000000bf', now() + interval '3 days', 'cancelled', 'Bea', 'bea@example.invalid', 'Confirmation deadline passed', now() - interval '2 hours');
-- No row yet: the trigger only fires on UPDATE OF status.
SELECT 'backfill_before=' || count(*) FROM public.released_slots WHERE booking_id = '75000000-0000-0000-0000-0000000000bf';
INSERT INTO public.released_slots
  (company_id, booking_id, service_id, staff_id, scheduled_at, released_at, cancel_reason)
SELECT company_id, id, service_id, staff_id, scheduled_at, COALESCE(updated_at, now()), cancel_reason
FROM public.bookings
WHERE status = 'cancelled' AND service_id IS NOT NULL AND staff_id IS NOT NULL AND scheduled_at > now()
ON CONFLICT (booking_id) DO NOTHING;
SELECT 'backfill_after=' || count(*) FROM public.released_slots WHERE booking_id = '75000000-0000-0000-0000-0000000000bf';
-- And the backfill is idempotent: a second run adds nothing.
INSERT INTO public.released_slots
  (company_id, booking_id, service_id, staff_id, scheduled_at, released_at, cancel_reason)
SELECT company_id, id, service_id, staff_id, scheduled_at, COALESCE(updated_at, now()), cancel_reason
FROM public.bookings
WHERE status = 'cancelled' AND service_id IS NOT NULL AND staff_id IS NOT NULL AND scheduled_at > now()
ON CONFLICT (booking_id) DO NOTHING;
SELECT 'backfill_second_run=' || count(*) FROM public.released_slots WHERE booking_id = '75000000-0000-0000-0000-0000000000bf';
SQL

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
