#!/usr/bin/env bash
# Disposable-DB CONCURRENCY verification for QUE Core (Phase 01 assurance).
# The .local.sql proofs run inside one transaction and therefore cannot
# race: admission-hardening A7/A8 and waitlist-recovery F5 both fall back
# to "def inspection" for the lock itself. This runner closes that gap
# with real parallel sessions against a throwaway supabase/postgres
# container: it applies the FULL migration chain (same baseline as
# test:db:core), commits seed fixtures, releases N psql workers from a
# shared advisory-lock starting gun, and asserts the outcomes.
#
#   R1  20 parallel admissions for one slot (distinct keys/customers):
#       exactly 1 admitted, 19 refused, exactly 1 booking row.
#   R2  2 parallel waitlist offers for one released slot (different
#       entries): exactly 1 offered, the loser slot_already_offered,
#       exactly 1 reminder row, winner notified / loser waiting.
#   R3  6 parallel IDENTICAL submissions (same idempotency key and
#       fingerprint): every caller returns the same booking id and
#       exactly 1 booking row exists.
#
# Nothing here touches staging/production. The container is removed at
# the end (unless KEEP_CONTAINER=1). Run from the repo root on the server.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${AC_CONTAINER:-assurance-concurrency-disposable}"
LOG="/tmp/assurance-concurrency-disposable.log"
WORK="/tmp/assurance-concurrency-workers"
: > "$LOG"
rm -rf "$WORK"; mkdir -p "$WORK"
echo "== disposable assurance-concurrency run $(date -u +%FT%TZ) == root=$ROOT" | tee -a "$LOG"

docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=assurancepw \
  -e POSTGRES_DB=postgres \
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
docker exec "$CONTAINER" pg_isready -U postgres || { echo "DB never became ready" | tee -a "$LOG"; exit 1; }

docker exec "$CONTAINER" psql -U postgres -d postgres -qc "CREATE DATABASE assurancetest;" >>"$LOG" 2>&1
PSQL="docker exec -i $CONTAINER psql -U postgres -d assurancetest -v ON_ERROR_STOP=0"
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

FAILED=""
APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$CONTAINER" psql -U postgres -d assurancetest -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    echo "FAILED: $name" | tee -a "$LOG"
  fi
done
echo "applied: $APPLIED files" | tee -a "$LOG"
echo "failed files:$FAILED" | tee -a "$LOG"

# ── Seed (committed — workers run in their own transactions) ─────────
$PSQL -q <<'SQL' >>"$LOG" 2>&1
CREATE TABLE public.race_results (race text, worker int, outcome text, detail text);
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('95000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'race-owner@example.invalid', '{}', '{}', now(), now());
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES ('95100000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-000000000001', 'race-tenant', 'Race tenant', 'America/Toronto', true);
INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('95200000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', 'Race staff');
INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES ('95300000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', 'Race service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single',
  ARRAY['95200000-0000-0000-0000-000000000001'::uuid]);
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '95200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;
-- R2 fixtures: a booking that gets cancelled (the capture trigger then
-- records a released slot), plus two waiting waitlist entries.
INSERT INTO public.bookings (id, company_id, service_id, staff_id, scheduled_at, status, customer_name, customer_email, customer_phone)
VALUES ('95400000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001',
  '95200000-0000-0000-0000-000000000001', ((current_date + 31)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto',
  'pending', 'Race Freed', 'race-freed@example.invalid', '+12125550161');
UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Confirmation deadline passed', updated_at = now()
WHERE id = '95400000-0000-0000-0000-000000000001';
INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email, customer_phone, notify_token, status)
VALUES
  ('95600000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', NULL, 'Race Walt 1', 'race-w1@example.invalid', '+12125550162', 'racetoken00000000000000000000001', 'waiting'),
  ('95600000-0000-0000-0000-000000000002', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', NULL, 'Race Walt 2', 'race-w2@example.invalid', '+12125550163', 'racetoken00000000000000000000002', 'waiting');
SQL
echo "seed committed" | tee -a "$LOG"

COMPANY='95100000-0000-0000-0000-000000000001'
SERVICE='95300000-0000-0000-0000-000000000001'
STAFF='95200000-0000-0000-0000-000000000001'
SLOT1="((current_date + 30)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto'"
SLOT3="((current_date + 32)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto'"

gen_admission_worker () {
  local file=$1 race=$2 idx=$3 slot=$4 email=$5 key=$6
  cat > "$file" <<SQL
SELECT pg_advisory_lock_shared(987654321);
DO \$\$
DECLARE res jsonb; err text;
BEGIN
  BEGIN
    SELECT public.create_public_booking_serialized(
      '$COMPANY', '$SERVICE', '$STAFF', ARRAY['$STAFF'::uuid],
      $slot, 'Racer', '$email', NULL, NULL, 1, '{}'::jsonb, NULL, '$key',
      ($slot) - interval '24 hours') INTO res;
    INSERT INTO public.race_results VALUES ('$race', $idx, 'returned', res->>'id');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    INSERT INTO public.race_results VALUES ('$race', $idx, 'error', err);
  END;
END \$\$;
SQL
}

gen_offer_worker () {
  local file=$1 idx=$2 entry=$3 email=$4 phone=$5
  cat > "$file" <<SQL
SELECT pg_advisory_lock_shared(987654321);
DO \$\$
DECLARE r jsonb;
BEGIN
  r := public.offer_waitlist_slot(
    '$entry', '95400000-0000-0000-0000-000000000001', '$COMPANY', 'sms', '$phone', '$email',
    'twilio', 'race-r2-key-$idx', '{}'::jsonb, now() + interval '15 minutes');
  INSERT INTO public.race_results VALUES ('r2', $idx, 'returned', r::text);
END \$\$;
SQL
}

run_race () {
  # Starting gun: a background session holds the exclusive advisory lock
  # for 8s; workers block on the shared lock and are released together.
  docker exec -i "$CONTAINER" psql -U postgres -d assurancetest -q \
    -c "SELECT pg_advisory_lock(987654321); SELECT pg_sleep(8);" >/dev/null 2>&1 &
  sleep 2
  local pids=""
  for f in "$@"; do
    docker exec -i "$CONTAINER" psql -U postgres -d assurancetest -q < "$f" >/dev/null 2>&1 &
    pids="$pids $!"
  done
  # shellcheck disable=SC2086
  wait $pids
  sleep 1
}

echo "== R1: 20 parallel admissions, one slot ==" | tee -a "$LOG"
for i in $(seq 1 20); do
  gen_admission_worker "$WORK/r1-$i.sql" r1 "$i" "$SLOT1" "racer$i@example.invalid" "race-r1-$i"
done
run_race "$WORK"/r1-*.sql

echo "== R2: 2 parallel offers, one released slot ==" | tee -a "$LOG"
gen_offer_worker "$WORK/r2-1.sql" 1 '95600000-0000-0000-0000-000000000001' 'race-w1@example.invalid' '+12125550162'
gen_offer_worker "$WORK/r2-2.sql" 2 '95600000-0000-0000-0000-000000000002' 'race-w2@example.invalid' '+12125550163'
run_race "$WORK"/r2-*.sql

echo "== R3: 6 parallel identical submissions, one key ==" | tee -a "$LOG"
for i in $(seq 1 6); do
  gen_admission_worker "$WORK/r3-$i.sql" r3 "$i" "$SLOT3" "race-same@example.invalid" "race-r3-shared"
done
run_race "$WORK"/r3-*.sql

# ── Assertions ────────────────────────────────────────────────────────
echo "== assertions ==" | tee -a "$LOG"
if docker exec -i "$CONTAINER" psql -U postgres -d assurancetest -v ON_ERROR_STOP=1 <<'SQL' 2>&1 | tee -a "$LOG"
DO $$
DECLARE n int; d int;
BEGIN
  -- R1
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r1' AND outcome = 'returned';
  IF n <> 1 THEN RAISE EXCEPTION 'R1: expected exactly 1 admitted, got %', n; END IF;
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r1' AND outcome = 'error';
  IF n <> 19 THEN RAISE EXCEPTION 'R1: expected 19 refused, got %', n; END IF;
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r1' AND outcome = 'error'
    AND position('no longer available' IN detail) = 0;
  IF n <> 0 THEN RAISE EXCEPTION 'R1: % refusals carried an unexpected message', n; END IF;
  SELECT count(*) INTO n FROM public.bookings
  WHERE company_id = '95100000-0000-0000-0000-000000000001'
    AND scheduled_at = ((current_date + 30)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  IF n <> 1 THEN RAISE EXCEPTION 'R1: expected exactly 1 booking row at the slot, got %', n; END IF;
  RAISE NOTICE 'R1 PASS: 20-way race -> 1 admitted, 19 refused, 1 row';

  -- R2
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r2' AND (detail::jsonb->>'offered')::boolean;
  IF n <> 1 THEN RAISE EXCEPTION 'R2: expected exactly 1 successful offer, got %', n; END IF;
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r2'
    AND NOT (detail::jsonb->>'offered')::boolean AND detail::jsonb->>'reason' = 'slot_already_offered';
  IF n <> 1 THEN RAISE EXCEPTION 'R2: expected exactly 1 slot_already_offered loser, got %', n; END IF;
  SELECT count(*) INTO n FROM public.reminders
  WHERE booking_id = '95400000-0000-0000-0000-000000000001' AND wave_key = 'waitlist_offer';
  IF n <> 1 THEN RAISE EXCEPTION 'R2: expected exactly 1 offer reminder row, got %', n; END IF;
  SELECT count(*) INTO n FROM public.waitlist
  WHERE id IN ('95600000-0000-0000-0000-000000000001', '95600000-0000-0000-0000-000000000002') AND status = 'notified';
  IF n <> 1 THEN RAISE EXCEPTION 'R2: expected exactly 1 notified entry, got %', n; END IF;
  SELECT count(*) INTO n FROM public.waitlist
  WHERE id IN ('95600000-0000-0000-0000-000000000001', '95600000-0000-0000-0000-000000000002') AND status = 'waiting';
  IF n <> 1 THEN RAISE EXCEPTION 'R2: expected the losing entry to stay waiting, got % waiting', n; END IF;
  IF (SELECT status FROM public.released_slots WHERE booking_id = '95400000-0000-0000-0000-000000000001') <> 'offered' THEN
    RAISE EXCEPTION 'R2: released slot not marked offered';
  END IF;
  RAISE NOTICE 'R2 PASS: 2-way offer race -> 1 offered, 1 slot_already_offered, 1 reminder';

  -- R3
  SELECT count(*), count(DISTINCT detail) INTO n, d FROM public.race_results WHERE race = 'r3' AND outcome = 'returned';
  IF n <> 6 OR d <> 1 THEN
    RAISE EXCEPTION 'R3: expected 6 returns of 1 booking id, got % returns / % distinct ids', n, d;
  END IF;
  SELECT count(*) INTO n FROM public.race_results WHERE race = 'r3' AND outcome = 'error';
  IF n <> 0 THEN RAISE EXCEPTION 'R3: % identical concurrent submissions errored instead of replaying', n; END IF;
  SELECT count(*) INTO n FROM public.bookings WHERE idempotency_key = 'race-r3-shared';
  IF n <> 1 THEN RAISE EXCEPTION 'R3: expected exactly 1 booking for the shared key, got %', n; END IF;
  RAISE NOTICE 'R3 PASS: 6 identical concurrent submissions -> 1 booking, all callers returned its id';
END $$;
SQL
then
  echo "CONCURRENCY_OK" | tee -a "$LOG"
else
  echo "CONCURRENCY_FAILED" | tee -a "$LOG"
fi

if [[ "${KEEP_CONTAINER:-0}" != "1" ]]; then
  docker rm -f "$CONTAINER" >>"$LOG" 2>&1 || true
  echo "container removed" | tee -a "$LOG"
fi
echo "== done ==" | tee -a "$LOG"
grep -q "CONCURRENCY_OK" "$LOG"
