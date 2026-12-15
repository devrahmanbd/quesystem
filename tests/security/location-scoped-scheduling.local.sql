-- Location-scoped scheduling proof (20261215120000).
-- Runner: scripts/run-location-scoped-scheduling-disposable.sh
-- (full migration chain on a throwaway supabase/postgres, loopback).
-- Transaction rolls back every seed row.
--
-- LS-1  single-location equivalence (explicit = derived offered set,
--       evaluator grid, stamp, taken-slot rejection)
-- LS-2  two locations, different business hours: offered sets differ
-- LS-3  slot offered for A is not admitted for B (and vice versa);
--       stamp correctness
-- LS-4  same staff both locations: person overlap blocks across
--       locations; non-overlapping booking at the other location ok
-- LS-5  staff single-location (home assignment constrains)
-- LS-6  service location assignment + staff/service conflict
-- LS-7  per-location staff weekly hours (scoped rows replace unscoped)
-- LS-8  location closed day replaces company template; deleting the
--       row restores the company fallback
-- LS-9  foreign / inactive explicit location refuses (no oracle)
-- LS-10 reschedule parity: picker + token mutation stay at the
--       booking's location, self-exclusion preserved
-- LS-11 operator admission: resolved location reaches the core,
--       audit receipt carries it, cross-location operator booking
--       refuses as slot conflict

BEGIN;
SET LOCAL statement_timeout = '30s';

INSERT INTO auth.users (id, email) VALUES
  ('c1100000-0000-0000-0000-000000000001', 'ls-single-owner@example.invalid'),
  ('c1100000-0000-0000-0000-000000000002', 'ls-multi-owner@example.invalid');
INSERT INTO auth.sessions (id, user_id) VALUES
  ('c1110000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-000000000001'),
  ('c1110000-0000-0000-0000-000000000002', 'c1100000-0000-0000-0000-000000000002');

-- Single-location company S; multi-location company M (A + B + inactive D).
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published) VALUES
  ('c1200000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-000000000001', 'ls-single', 'LS single', 'UTC', true),
  ('c1200000-0000-0000-0000-000000000002', 'c1100000-0000-0000-0000-000000000002', 'ls-multi', 'LS multi', 'UTC', true);
INSERT INTO public.locations (id, company_id, name, is_active) VALUES
  ('c1300000-0000-0000-0000-000000000001', 'c1200000-0000-0000-0000-000000000001', 'Only site', true),
  ('c1300000-0000-0000-0000-00000000000a', 'c1200000-0000-0000-0000-000000000002', 'Site A', true),
  ('c1300000-0000-0000-0000-00000000000b', 'c1200000-0000-0000-0000-000000000002', 'Site B', true),
  ('c1300000-0000-0000-0000-00000000000d', 'c1200000-0000-0000-0000-000000000002', 'Closed site', false);

-- Staff: SS home=only site; F floating; SA home=A; SB home=B; G floating
-- with location-scoped weekly hours only.
INSERT INTO public.staff_members (id, company_id, display_name, location_id) VALUES
  ('c1400000-0000-0000-0000-000000000001', 'c1200000-0000-0000-0000-000000000001', 'Single staff', 'c1300000-0000-0000-0000-000000000001'),
  ('c1400000-0000-0000-0000-00000000000f', 'c1200000-0000-0000-0000-000000000002', 'Floating staff', NULL),
  ('c1400000-0000-0000-0000-00000000000a', 'c1200000-0000-0000-0000-000000000002', 'Staff A', 'c1300000-0000-0000-0000-00000000000a'),
  ('c1400000-0000-0000-0000-00000000000b', 'c1200000-0000-0000-0000-000000000002', 'Staff B', 'c1300000-0000-0000-0000-00000000000b'),
  ('c1400000-0000-0000-0000-000000000006', 'c1200000-0000-0000-0000-000000000002', 'Scoped-hours staff', NULL);

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity, allow_group,
  max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, location_id) VALUES
  ('c1500000-0000-0000-0000-000000000001', 'c1200000-0000-0000-0000-000000000001', 'Single service', 30, 1, false, 1, 0, 365, true, 'single', 'c1300000-0000-0000-0000-000000000001'),
  ('c1500000-0000-0000-0000-00000000000f', 'c1200000-0000-0000-0000-000000000002', 'Floating service', 30, 1, false, 1, 0, 365, true, 'single', NULL),
  ('c1500000-0000-0000-0000-00000000000a', 'c1200000-0000-0000-0000-000000000002', 'Service A', 30, 1, false, 1, 0, 365, true, 'single', 'c1300000-0000-0000-0000-00000000000a');

-- Unscoped weekly hours 09:00-17:00 for everyone except G.
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT st.id, weekday, '09:00'::time, '17:00'::time
FROM public.staff_members st CROSS JOIN generate_series(0, 6) weekday
WHERE st.id <> 'c1400000-0000-0000-0000-000000000006';
-- G: A mornings, B afternoons, no unscoped rows.
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time, location_id)
SELECT 'c1400000-0000-0000-0000-000000000006', weekday, '09:00'::time, '12:00'::time,
       'c1300000-0000-0000-0000-00000000000a'
FROM generate_series(0, 6) weekday;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time, location_id)
SELECT 'c1400000-0000-0000-0000-000000000006', weekday, '13:00'::time, '17:00'::time,
       'c1300000-0000-0000-0000-00000000000b'
FROM generate_series(0, 6) weekday;

-- Company hours 09:00-17:00 both companies; A 09:00-12:00, B 13:00-17:00.
INSERT INTO public.company_business_hours (company_id, weekday, start_time, end_time)
SELECT c.id, weekday, '09:00'::time, '17:00'::time
FROM public.companies c CROSS JOIN generate_series(0, 6) weekday
WHERE c.slug IN ('ls-single', 'ls-multi');
INSERT INTO public.location_business_hours (company_id, location_id, weekday, start_time, end_time)
SELECT 'c1200000-0000-0000-0000-000000000002', 'c1300000-0000-0000-0000-00000000000a',
       weekday, '09:00'::time, '12:00'::time FROM generate_series(0, 6) weekday;
INSERT INTO public.location_business_hours (company_id, location_id, weekday, start_time, end_time)
SELECT 'c1200000-0000-0000-0000-000000000002', 'c1300000-0000-0000-0000-00000000000b',
       weekday, '13:00'::time, '17:00'::time FROM generate_series(0, 6) weekday;

DO $$
DECLARE
  d date := current_date + 14;
  -- single
  co_s uuid := 'c1200000-0000-0000-0000-000000000001';
  loc_s uuid := 'c1300000-0000-0000-0000-000000000001';
  staff_s uuid := 'c1400000-0000-0000-0000-000000000001';
  svc_s uuid := 'c1500000-0000-0000-0000-000000000001';
  -- multi
  co_m uuid := 'c1200000-0000-0000-0000-000000000002';
  loc_a uuid := 'c1300000-0000-0000-0000-00000000000a';
  loc_b uuid := 'c1300000-0000-0000-0000-00000000000b';
  loc_d uuid := 'c1300000-0000-0000-0000-00000000000d';
  staff_f uuid := 'c1400000-0000-0000-0000-00000000000f';
  staff_a uuid := 'c1400000-0000-0000-0000-00000000000a';
  staff_b uuid := 'c1400000-0000-0000-0000-00000000000b';
  staff_g uuid := 'c1400000-0000-0000-0000-000000000006';
  svc_f uuid := 'c1500000-0000-0000-0000-00000000000f';
  svc_a uuid := 'c1500000-0000-0000-0000-00000000000a';
  t timestamptz;
  n integer;
  receipt jsonb;
  booking_a uuid;
  token_a uuid;
BEGIN
  -- ── LS-1 single-location equivalence ─────────────────────────────
  IF (SELECT array_agg(start_at ORDER BY start_at)
        FROM public.availability_slots_authoritative(co_s, svc_s, staff_s, d, 1))
     IS DISTINCT FROM
     (SELECT array_agg(start_at ORDER BY start_at)
        FROM public.availability_slots_authoritative(co_s, svc_s, staff_s, d, 1, loc_s)) THEN
    RAISE EXCEPTION 'LS-1 explicit sole location changed the offered set' USING ERRCODE = 'XX000';
  END IF;
  FOREACH t IN ARRAY ARRAY[
    (d + time '08:00') AT TIME ZONE 'UTC', (d + time '09:00') AT TIME ZONE 'UTC',
    (d + time '12:00') AT TIME ZONE 'UTC', (d + time '16:30') AT TIME ZONE 'UTC',
    (d + time '17:00') AT TIME ZONE 'UTC'] LOOP
    IF public.is_booking_slot_available_authoritative(co_s, svc_s, ARRAY[staff_s], t, 1)
       IS DISTINCT FROM
       public.is_booking_slot_available_authoritative(co_s, svc_s, ARRAY[staff_s], t, 1, NULL, loc_s) THEN
      RAISE EXCEPTION 'LS-1 evaluator differs at %', t USING ERRCODE = 'XX000';
    END IF;
  END LOOP;
  receipt := public.create_public_booking_serialized(co_s, svc_s, staff_s, ARRAY[staff_s],
    (d + time '10:00') AT TIME ZONE 'UTC', 'Single Customer', 'ls1@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-1-key', NULL);
  IF receipt->>'location_id' IS DISTINCT FROM loc_s::text THEN
    RAISE EXCEPTION 'LS-1 derived stamp is not the sole location: %', receipt USING ERRCODE = 'XX000';
  END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_s, svc_s, staff_s, ARRAY[staff_s],
      (d + time '10:00') AT TIME ZONE 'UTC', 'Other Customer', 'ls1b@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-1-key-b', NULL, loc_s);
    RAISE EXCEPTION 'LS-1 taken slot was admitted twice' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;

  -- ── LS-2 offered sets differ per location ────────────────────────
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_a)
    WHERE start_at >= (d + time '12:00') AT TIME ZONE 'UTC';
  IF n <> 0 THEN RAISE EXCEPTION 'LS-2 location A offered afternoon slots' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_a);
  IF n <> 11 THEN RAISE EXCEPTION 'LS-2 location A offered % slots, expected 11 (09:00-11:30)', n USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_b)
    WHERE start_at < (d + time '13:00') AT TIME ZONE 'UTC';
  IF n <> 0 THEN RAISE EXCEPTION 'LS-2 location B offered morning slots' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_b);
  IF n <> 15 THEN RAISE EXCEPTION 'LS-2 location B offered % slots, expected 15 (13:00-16:30)', n USING ERRCODE = 'XX000'; END IF;
  -- Unscoped (floating staff + service, no choice): company template.
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1);
  IF n <> 31 THEN RAISE EXCEPTION 'LS-2 unscoped offered % slots, expected 31 (09:00-16:30)', n USING ERRCODE = 'XX000'; END IF;

  -- ── LS-3 cross-location admission refused; stamp correct ─────────
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
      (d + time '10:00') AT TIME ZONE 'UTC', 'Cross Customer', 'ls3@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-3-key', NULL, loc_b);
    RAISE EXCEPTION 'LS-3 A-morning slot admitted for B' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
      (d + time '14:00') AT TIME ZONE 'UTC', 'Cross Customer', 'ls3b@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-3-key-b', NULL, loc_a);
    RAISE EXCEPTION 'LS-3 B-afternoon slot admitted for A' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  receipt := public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
    (d + time '10:00') AT TIME ZONE 'UTC', 'A Customer', 'ls3c@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-3-key-c', NULL, loc_a);
  booking_a := (receipt->>'id')::uuid;
  IF receipt->>'location_id' IS DISTINCT FROM loc_a::text
     OR (SELECT location_id FROM public.bookings WHERE id = booking_a) IS DISTINCT FROM loc_a THEN
    RAISE EXCEPTION 'LS-3 stamp is not location A: %', receipt USING ERRCODE = 'XX000';
  END IF;
  SELECT management_token INTO token_a FROM public.bookings WHERE id = booking_a;

  -- ── LS-4 same staff both locations ───────────────────────────────
  -- Widen B to mornings so person-overlap (not hours) is the blocker.
  UPDATE public.location_business_hours SET start_time = '09:00'
    WHERE location_id = loc_b;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
      (d + time '10:00') AT TIME ZONE 'UTC', 'Overlap Customer', 'ls4@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-4-key', NULL, loc_b);
    RAISE EXCEPTION 'LS-4 overlapping cross-location booking admitted' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  receipt := public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
    (d + time '15:00') AT TIME ZONE 'UTC', 'B Customer', 'ls4b@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-4-key-b', NULL, loc_b);
  IF receipt->>'location_id' IS DISTINCT FROM loc_b::text THEN
    RAISE EXCEPTION 'LS-4 non-overlapping B booking not stamped B' USING ERRCODE = 'XX000';
  END IF;
  UPDATE public.location_business_hours SET start_time = '13:00'
    WHERE location_id = loc_b;

  -- ── LS-5 staff single-location ───────────────────────────────────
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_a, d, 1, loc_b);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-5 staff A offered slots at B' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_a, d, 1);
  IF n <> 11 THEN RAISE EXCEPTION 'LS-5 staff A derived offered % slots, expected A mornings 11', n USING ERRCODE = 'XX000'; END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_a, ARRAY[staff_a],
      (d + time '14:00') AT TIME ZONE 'UTC', 'Wrong Site', 'ls5@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-5-key', NULL, loc_b);
    RAISE EXCEPTION 'LS-5 staff A admitted at B' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  receipt := public.create_public_booking_serialized(co_m, svc_f, staff_a, ARRAY[staff_a],
    (d + time '11:00') AT TIME ZONE 'UTC', 'Right Site', 'ls5b@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-5-key-b', NULL);
  IF receipt->>'location_id' IS DISTINCT FROM loc_a::text THEN
    RAISE EXCEPTION 'LS-5 staff-home derivation did not stamp A' USING ERRCODE = 'XX000';
  END IF;

  -- ── LS-6 service location + conflict ─────────────────────────────
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_a, staff_f, d, 1, loc_b);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-6 service A offered at B' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_a, staff_b, d, 1);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-6 staff B + service A conflict offered slots' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_a, staff_b, d, 1, loc_a);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-6 staff B offered service A at A' USING ERRCODE = 'XX000'; END IF;

  -- ── LS-7 per-location staff weekly hours ─────────────────────────
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_g, d, 1, loc_a);
  IF n <> 11 THEN RAISE EXCEPTION 'LS-7 scoped staff at A offered %, expected 11', n USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_g, d, 1, loc_b);
  IF n <> 15 THEN RAISE EXCEPTION 'LS-7 scoped staff at B offered %, expected 15', n USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_g, d, 1);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-7 scoped-only staff offered unscoped slots' USING ERRCODE = 'XX000'; END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_g, ARRAY[staff_g],
      (d + time '14:00') AT TIME ZONE 'UTC', 'Scoped Wrong', 'ls7@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-7-key', NULL, loc_a);
    RAISE EXCEPTION 'LS-7 afternoon admitted at A for scoped staff' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  receipt := public.create_public_booking_serialized(co_m, svc_f, staff_g, ARRAY[staff_g],
    (d + time '14:00') AT TIME ZONE 'UTC', 'Scoped Right', 'ls7b@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-7-key-b', NULL, loc_b);
  IF receipt->>'location_id' IS DISTINCT FROM loc_b::text THEN
    RAISE EXCEPTION 'LS-7 scoped B booking not stamped B' USING ERRCODE = 'XX000';
  END IF;

  -- ── LS-8 closed day + fallback ───────────────────────────────────
  UPDATE public.location_business_hours
    SET is_closed = true, start_time = NULL, end_time = NULL
    WHERE location_id = loc_b AND weekday = EXTRACT(DOW FROM d)::smallint;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_b);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-8 closed location B offered slots' USING ERRCODE = 'XX000'; END IF;
  DELETE FROM public.location_business_hours
    WHERE location_id = loc_b AND weekday = EXTRACT(DOW FROM d)::smallint;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_b);
  IF n = 0 THEN RAISE EXCEPTION 'LS-8 deleting location row did not restore company fallback' USING ERRCODE = 'XX000'; END IF;
  -- Restore B afternoons for LS-10/11.
  INSERT INTO public.location_business_hours (company_id, location_id, weekday, start_time, end_time)
  VALUES (co_m, loc_b, EXTRACT(DOW FROM d)::smallint, '13:00', '17:00');

  -- ── LS-9 foreign / inactive explicit location ────────────────────
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_s);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-9 foreign location offered slots' USING ERRCODE = 'XX000'; END IF;
  SELECT count(*) INTO n FROM public.availability_slots_authoritative(co_m, svc_f, staff_f, d, 1, loc_d);
  IF n <> 0 THEN RAISE EXCEPTION 'LS-9 inactive location offered slots' USING ERRCODE = 'XX000'; END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(co_m, svc_f, staff_f, ARRAY[staff_f],
      (d + time '16:00') AT TIME ZONE 'UTC', 'Foreign', 'ls9@example.invalid',
      NULL, NULL, 1, '{}'::jsonb, NULL, 'ls-9-key', NULL, loc_s);
    RAISE EXCEPTION 'LS-9 foreign location admitted' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;

  -- ── LS-10 reschedule stays at booking location ───────────────────
  -- booking_a: staff F at A 10:00. Picker set = A mornings only.
  SELECT count(*) INTO n
  FROM public.reschedule_offered_slots_authoritative(co_m, svc_f, staff_f, ARRAY[staff_f], d, 1, booking_a)
  WHERE start_at >= (d + time '12:00') AT TIME ZONE 'UTC';
  IF n <> 0 THEN RAISE EXCEPTION 'LS-10 reschedule picker offered B hours for an A booking' USING ERRCODE = 'XX000'; END IF;
  -- Self-exclusion: own instant and an overlapping move are offered.
  IF NOT public.is_offered_slot_authoritative(co_m, svc_f, staff_f,
       (d + time '10:15') AT TIME ZONE 'UTC', 1, booking_a) THEN
    RAISE EXCEPTION 'LS-10 self-excluded overlapping move not offered' USING ERRCODE = 'XX000';
  END IF;
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(token_a,
      (d + time '14:00') AT TIME ZONE 'UTC');
    RAISE EXCEPTION 'LS-10 token reschedule moved A booking into B hours' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  PERFORM public.reschedule_booking_by_management_token(token_a,
    (d + time '11:30') AT TIME ZONE 'UTC');
  IF (SELECT location_id FROM public.bookings WHERE id = booking_a) IS DISTINCT FROM loc_a THEN
    RAISE EXCEPTION 'LS-10 reschedule changed the booking location' USING ERRCODE = 'XX000';
  END IF;

  RAISE NOTICE 'LS-1..LS-10 PASS';
END;
$$;

-- ── LS-11 operator admission (owner of M) ──────────────────────────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims',
  '{"role":"authenticated","session_id":"c1110000-0000-0000-0000-000000000002"}', true);
DO $$
DECLARE
  d date := current_date + 14;
  co_m uuid := 'c1200000-0000-0000-0000-000000000002';
  loc_a uuid := 'c1300000-0000-0000-0000-00000000000a';
  loc_b uuid := 'c1300000-0000-0000-0000-00000000000b';
  staff_f uuid := 'c1400000-0000-0000-0000-00000000000f';
  staff_a uuid := 'c1400000-0000-0000-0000-00000000000a';
  svc_f uuid := 'c1500000-0000-0000-0000-00000000000f';
  receipt jsonb;
BEGIN
  -- Afternoon at A (closed then) refuses as slot conflict, even
  -- though the same instant is offered at B.
  BEGIN
    PERFORM public.admit_booking_for_operator(co_m, svc_f, staff_f,
      (d + time '16:00') AT TIME ZONE 'UTC', 'Op Cross', NULL, NULL, NULL, 1,
      '{}'::jsonb, gen_random_uuid(), loc_a, false, NULL);
    RAISE EXCEPTION 'LS-11 operator admitted B-hours slot at A' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  -- Staff A at B refuses too.
  BEGIN
    PERFORM public.admit_booking_for_operator(co_m, svc_f, staff_a,
      (d + time '16:00') AT TIME ZONE 'UTC', 'Op Wrong Staff', NULL, NULL, NULL, 1,
      '{}'::jsonb, gen_random_uuid(), loc_b, false, NULL);
    RAISE EXCEPTION 'LS-11 operator admitted staff A at B' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  receipt := public.admit_booking_for_operator(co_m, svc_f, staff_f,
    (d + time '16:00') AT TIME ZONE 'UTC', 'Op Right', NULL, NULL, NULL, 1,
    '{}'::jsonb, 'c1600000-0000-0000-0000-000000000001', loc_b, false, NULL);
  IF receipt->>'location_id' IS DISTINCT FROM loc_b::text
     OR receipt->>'status' IS DISTINCT FROM 'confirmed' THEN
    RAISE EXCEPTION 'LS-11 operator receipt wrong: %', receipt USING ERRCODE = 'XX000';
  END IF;
  RAISE NOTICE 'LS-11 PASS';
END;
$$;
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.audit_log
    WHERE action = 'booking.operator_admission'
      AND metadata->>'operation_id' = 'c1600000-0000-0000-0000-000000000001'
      AND metadata->>'location_id' = 'c1300000-0000-0000-0000-00000000000b'
      AND metadata->'created' = 'true'::jsonb
  ) THEN
    RAISE EXCEPTION 'LS-11 audit receipt does not carry location B' USING ERRCODE = 'XX000';
  END IF;
  -- Internal helpers stay off every client surface (WS12).
  IF has_function_privilege('authenticated',
       'public.resolve_scheduling_location(uuid,uuid,uuid[],uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.resolve_scheduling_location(uuid,uuid,uuid[],uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated',
       'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon',
       'public.is_offered_slot_authoritative(uuid,uuid,uuid,timestamp with time zone,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'LS-11 internal location helpers are client-executable' USING ERRCODE = 'XX000';
  END IF;
  RAISE NOTICE 'LOCATION-SCOPED SCHEDULING PROOF PASS (LS-1..LS-11)';
END;
$$;

ROLLBACK;
