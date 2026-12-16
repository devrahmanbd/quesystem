-- P3 local-only schedule authority evidence. The runner executes this against
-- a disposable Docker database and the transaction rolls back every seed row.
--
-- Coverage (2026-11-25, availability-authority restore 20261125040000):
--   block 1 (original P3): NY spring-forward slot generation, cross-tenant
--   isolation, iCal busy block, time off, closed override, holiday, schedule
--   version.
--   block 2 (restore): the LIVE function bodies call the evaluator (admission
--   + reschedule, via pg_get_functiondef — not a string match on one old
--   migration file); single-mode; business hours; the decided events rule
--   (holiday/time-off/busy block events, hours do not); reschedule through
--   the evaluator incl. same-time moves; Toronto DST fall-back (repeated
--   hour offered exactly once, first occurrence) and spring-forward;
--   overlapping availability rows emit no duplicate slots; buffer-vs-time-off
--   admission; party-size capacity headroom; daily/weekly caps; the
--   companies.timezone CHECK; schedule-version bump on company changes;
--   provider-busy and feed staleness (7-day rule).
BEGIN;
SET LOCAL statement_timeout = '20s';

DO $$
DECLARE
  dst_date date;
  company_a uuid := '61000000-0000-0000-0000-000000000001';
  company_b uuid := '61000000-0000-0000-0000-000000000002';
  owner_a uuid := '62000000-0000-0000-0000-000000000001';
  owner_b uuid := '62000000-0000-0000-0000-000000000002';
  staff_a uuid := '63000000-0000-0000-0000-000000000001';
  staff_b uuid := '63000000-0000-0000-0000-000000000002';
  service_a uuid := '64000000-0000-0000-0000-000000000001';
  service_b uuid := '64000000-0000-0000-0000-000000000002';
  first_slot timestamptz;
  slots_a integer;
  slots_cross_tenant integer;
  test_start timestamptz;
  busy_start timestamptz;
  busy_end timestamptz;
BEGIN
  -- Select the next spring-forward local date so this remains a reusable DST
  -- regression rather than a test tied to a past calendar year.
  SELECT d::date INTO dst_date
  FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  -- Noon is under 12h after midnight only on a spring-forward day (11h);
  -- a normal day spans exactly 43200s and a fall-back day 46800s. The old
  -- 84600 threshold matched every day, so the spec tested tomorrow.
  WHERE EXTRACT(EPOCH FROM (
    ((d::date + time '12:00') AT TIME ZONE 'America/New_York')
    - ((d::date + time '00:00') AT TIME ZONE 'America/New_York')
  )) < 43200
  ORDER BY d
  LIMIT 1;
  IF dst_date IS NULL THEN
    RAISE EXCEPTION 'could not find an upcoming America/New_York spring-forward date';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (owner_a, 'authenticated', 'authenticated', 'p3-owner-a@example.invalid', '{}', '{}', now(), now()),
    (owner_b, 'authenticated', 'authenticated', 'p3-owner-b@example.invalid', '{}', '{}', now(), now());

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES
    (company_a, owner_a, 'p3-authority-a', 'P3 authority tenant A', 'America/New_York', true),
    (company_b, owner_b, 'p3-authority-b', 'P3 authority tenant B', 'America/New_York', true);

  INSERT INTO public.staff_members (id, company_id, display_name)
  VALUES
    (staff_a, company_a, 'P3 staff A'),
    (staff_b, company_b, 'P3 staff B');

  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode
  ) VALUES
    (service_a, company_a, 'P3 service A', 30, 15, 15, 2, true, 2, 0, 1000, true, 'single'),
    (service_b, company_b, 'P3 service B', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single');

  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  VALUES
    (staff_a, EXTRACT(DOW FROM dst_date)::smallint, time '01:00', time '16:00'),
    (staff_b, EXTRACT(DOW FROM dst_date)::smallint, time '01:00', time '16:00');

  -- The evaluator must emit real local times only; 02:00 never exists on the
  -- selected spring-forward date. The 15-minute slot cadence is intentional.
  SELECT count(*), min(start_at)
  INTO slots_a, first_slot
  FROM public.availability_slots_authoritative(company_a, service_a, staff_a, dst_date, 1);
  IF slots_a = 0 OR first_slot IS NULL THEN
    RAISE EXCEPTION 'P3 evaluator produced no regular availability for tenant A';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative(company_a, service_a, staff_a, dst_date, 1) slot
    WHERE to_char(slot.start_at AT TIME ZONE 'America/New_York', 'HH24:MI') = '02:00'
  ) THEN
    RAISE EXCEPTION 'P3 evaluator emitted a nonexistent DST local time';
  END IF;

  -- IDs are tenant-bound: a tenant-A service and tenant-B staff cannot produce
  -- availability or leak tenant-B schedule facts through a response.
  SELECT count(*) INTO slots_cross_tenant
  FROM public.availability_slots_authoritative(company_a, service_a, staff_b, dst_date, 1);
  IF slots_cross_tenant <> 0 THEN
    RAISE EXCEPTION 'P3 evaluator crossed a tenant boundary for staff selection';
  END IF;

  test_start := (
    dst_date::timestamp + time '12:00'
  ) AT TIME ZONE 'America/New_York';
  busy_start := test_start - interval '15 minutes';
  busy_end := test_start + interval '45 minutes';
  -- Evaluator fixture: only busy_blocks are read here. The opaque v1 sentinel
  -- satisfies the envelope trigger without pretending to be decryptable credentials.
  INSERT INTO public.external_calendar_feeds (
    company_id, staff_id, label, kind, url, connection_ciphertext, busy_blocks
  ) VALUES (
    company_a, staff_a, 'P3 private feed', 'ical', NULL, 'v1:test-fixture',
    jsonb_build_array(jsonb_build_object('start', busy_start::text, 'end', busy_end::text, 'title', 'private meeting'))
  );
  IF public.is_booking_slot_available_authoritative(company_a, service_a, ARRAY[staff_a], test_start, 1) THEN
    RAISE EXCEPTION 'P3 evaluator ignored an external calendar busy block';
  END IF;

  INSERT INTO public.staff_time_off (staff_id, starts_at, ends_at, reason)
  VALUES (staff_a, test_start + interval '2 hours', test_start + interval '3 hours', 'P3 test time off');
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a], test_start + interval '2 hours 15 minutes', 1
  ) THEN
    RAISE EXCEPTION 'P3 evaluator ignored time off';
  END IF;

  INSERT INTO public.staff_hour_overrides (company_id, staff_id, override_date, is_closed)
  VALUES (company_a, staff_a, dst_date + 1, true);
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a], ((dst_date + 1)::timestamp + time '12:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'P3 evaluator ignored a closed date override';
  END IF;

  INSERT INTO public.company_holidays (company_id, holiday_date, label)
  VALUES (company_a, dst_date + 2, 'P3 holiday');
  IF EXISTS (
    SELECT 1 FROM public.availability_slots_authoritative(company_a, service_a, staff_a, dst_date + 2, 1)
  ) THEN
    RAISE EXCEPTION 'P3 evaluator emitted slots on a company holiday';
  END IF;

  -- The schedule-version trigger changes after external busy state and other
  -- source-rule mutations, allowing callers to detect a stale prior read.
  IF COALESCE((SELECT version FROM public.company_schedule_versions WHERE company_id = company_a), 0) < 2 THEN
    RAISE EXCEPTION 'P3 schedule version did not advance after rule mutations';
  END IF;
END $$;

-- ─── Block 2: availability-authority restore (20261125040000) ───────────────
DO $$
DECLARE
  fb_date date;   -- next Toronto fall-back date (25-hour day)
  sf_date date;   -- next Toronto spring-forward date (23-hour day)
  dst_date date;  -- next America/New_York spring-forward date (as in block 1)
  company_c uuid := '61000000-0000-0000-0000-000000000003';
  company_d uuid := '61000000-0000-0000-0000-000000000004';
  owner_c uuid := '62000000-0000-0000-0000-000000000003';
  staff_c uuid := '63000000-0000-0000-0000-000000000003';
  staff_d uuid := '63000000-0000-0000-0000-000000000004';
  service_c uuid := '64000000-0000-0000-0000-000000000003';
  service_daily uuid := '64000000-0000-0000-0000-000000000004';
  service_weekly uuid := '64000000-0000-0000-0000-000000000005';
  service_event uuid := '64000000-0000-0000-0000-000000000006';
  company_a uuid := '61000000-0000-0000-0000-000000000001';
  company_b uuid := '61000000-0000-0000-0000-000000000002';
  staff_a uuid := '63000000-0000-0000-0000-000000000001';
  service_a uuid := '64000000-0000-0000-0000-000000000001';
  slot_1300 timestamptz;
  slot_1515 timestamptz;
  booking_1300 uuid;
  booking_token uuid;
  admission_def text;
  reschedule_def text;
  evaluator_def text;
  slots_fb integer;
  slots_fb_distinct integer;
  slots_fb_0130 integer;
  slots_fb_01xx integer;
  slots_sf integer;
  slots_sf_distinct integer;
  version_before integer;
  version_after integer;
BEGIN
  -- G1, migration-order-aware: assert on the LIVE function bodies, not on
  -- any one migration file. (The P3 file still contains the evaluator call
  -- while Phase 22 dropped it from the live function — that is the bug.)
  -- Admission hardening (20261125050000) split admission into a public
  -- wrapper (abuse checks, then delegates) and an internal function
  -- (the body): the evaluator call now lives in the internal function,
  -- and the wrapper must delegate to it.
  admission_def := pg_get_functiondef('public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid,integer,uuid)'::regprocedure);
  IF position('is_booking_slot_available_authoritative' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'live admission function does not call the evaluator';
  END IF;
  admission_def := pg_get_functiondef('public.create_public_booking_serialized(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid)'::regprocedure);
  IF position('create_public_booking_serialized_internal' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'live admission wrapper does not delegate to the internal function';
  END IF;
  reschedule_def := pg_get_functiondef('public.reschedule_booking_by_management_token(uuid,timestamp with time zone,integer)'::regprocedure);
  IF position('is_booking_slot_available_authoritative' IN reschedule_def) = 0 THEN
    RAISE EXCEPTION 'live reschedule function does not call the evaluator';
  END IF;
  evaluator_def := pg_get_functiondef('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)'::regprocedure);
  IF position('assigned_staff_ids' IN evaluator_def) = 0 THEN
    RAISE EXCEPTION 'live evaluator does not enforce single-mode';
  END IF;
  IF position('company_business_hours' IN evaluator_def) = 0 THEN
    RAISE EXCEPTION 'live evaluator does not read business hours';
  END IF;

  -- Next Toronto DST dates (dynamic so the test survives the calendar year).
  SELECT d::date INTO fb_date
  FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (
    ((d::date + time '12:00') AT TIME ZONE 'America/Toronto')
    - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto')
  )) > 43200
  ORDER BY d LIMIT 1;
  SELECT d::date INTO sf_date
  FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (
    ((d::date + time '12:00') AT TIME ZONE 'America/Toronto')
    - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto')
  )) < 43200
  ORDER BY d LIMIT 1;
  IF fb_date IS NULL OR sf_date IS NULL THEN
    RAISE EXCEPTION 'could not find upcoming America/Toronto DST dates';
  END IF;
  SELECT d::date INTO dst_date
  FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (
    ((d::date + time '12:00') AT TIME ZONE 'America/New_York')
    - ((d::date + time '00:00') AT TIME ZONE 'America/New_York')
  )) < 43200
  ORDER BY d LIMIT 1;
  IF dst_date IS NULL THEN
    RAISE EXCEPTION 'could not find an upcoming America/New_York spring-forward date';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (owner_c, 'authenticated', 'authenticated', 'p3-owner-c@example.invalid', '{}', '{}', now(), now());

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES (company_c, owner_c, 'p3-authority-c', 'P3 authority tenant C', 'America/Toronto', true);

  INSERT INTO public.staff_members (id, company_id, display_name)
  VALUES
    (staff_c, company_c, 'P3 staff C'),
    (staff_d, company_c, 'P3 staff D (unassigned)');

  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode, assigned_staff_ids
  ) VALUES
    (service_c, company_c, 'P3 service C', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_c]),
    (service_daily, company_a, 'P3 daily-cap service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[]::uuid[]),
    (service_weekly, company_a, 'P3 weekly-cap service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[]::uuid[]),
    (service_event, company_a, 'P3 event service', 60, 0, 0, 2, true, 2, 0, 1000, true, 'single', ARRAY[staff_a]);

  -- Both DST dates are Sundays, so one weekday-0 window covers both.
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  VALUES
    (staff_c, 0, time '00:00', time '23:45'),
    (staff_d, 0, time '00:00', time '23:45');

  -- ── DST fall-back (America/Toronto): the repeated hour is offered exactly
  -- once — the FIRST occurrence (PostgreSQL's AT TIME ZONE rule). Window
  -- 00:00–23:45, 30-minute service, 15-minute cadence: 94 candidates
  -- (00:00–23:15 inclusive). No duplicate start_at instants.
  SELECT count(*), count(DISTINCT start_at) INTO slots_fb, slots_fb_distinct
  FROM public.availability_slots_authoritative(company_c, service_c, staff_c, fb_date, 1);
  IF slots_fb <> 94 OR slots_fb_distinct <> 94 THEN
    RAISE EXCEPTION 'fall-back day slot count wrong: % slots, % distinct (expected 94/94)', slots_fb, slots_fb_distinct;
  END IF;
  SELECT count(*) INTO slots_fb_0130
  FROM public.availability_slots_authoritative(company_c, service_c, staff_c, fb_date, 1) slot
  WHERE to_char(slot.start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '01:30';
  IF slots_fb_0130 <> 1 THEN
    RAISE EXCEPTION 'fall-back repeated hour must yield exactly one 01:30 slot, got %', slots_fb_0130;
  END IF;
  SELECT count(*) INTO slots_fb_01xx
  FROM public.availability_slots_authoritative(company_c, service_c, staff_c, fb_date, 1) slot
  WHERE to_char(slot.start_at AT TIME ZONE 'America/Toronto', 'HH24') = '01';
  IF slots_fb_01xx <> 4 THEN
    RAISE EXCEPTION 'fall-back repeated hour must yield 4 slots (01:00-01:45, first occurrence), got %', slots_fb_01xx;
  END IF;

  -- ── DST spring-forward (America/Toronto): 02:00–02:45 never exist.
  -- 94 candidates minus 4 nonexistent = 90 slots.
  SELECT count(*), count(DISTINCT start_at) INTO slots_sf, slots_sf_distinct
  FROM public.availability_slots_authoritative(company_c, service_c, staff_c, sf_date, 1);
  IF slots_sf <> 90 OR slots_sf_distinct <> 90 THEN
    RAISE EXCEPTION 'spring-forward day slot count wrong: % slots, % distinct (expected 90/90)', slots_sf, slots_sf_distinct;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative(company_c, service_c, staff_c, sf_date, 1) slot
    WHERE to_char(slot.start_at AT TIME ZONE 'America/Toronto', 'HH24') = '02'
  ) THEN
    RAISE EXCEPTION 'spring-forward evaluator emitted a nonexistent 02:xx local time';
  END IF;

  -- ── G5 single-mode: staff_d has hours but is not assigned to the service.
  SELECT count(*) INTO slots_fb
  FROM public.availability_slots_authoritative(company_c, service_c, staff_d, fb_date, 1);
  IF slots_fb <> 0 THEN
    RAISE EXCEPTION 'single-mode slot discovery offered an unassigned staff member';
  END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(
      company_c, service_c, staff_d, ARRAY[staff_d],
      ((fb_date::timestamp + time '10:00') AT TIME ZONE 'America/Toronto'),
      'Single-mode probe', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
    RAISE EXCEPTION 'single-mode admission accepted an unassigned staff member';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;

  -- ── G2 business hours: company_c closes the shop outside 09:00–12:00 on
  -- Sundays. The evaluator (not the window generator) enforces the bound.
  INSERT INTO public.company_business_hours (company_id, weekday, start_time, end_time)
  VALUES (company_c, 0, time '09:00', time '12:00');
  IF public.is_booking_slot_available_authoritative(
    company_c, service_c, ARRAY[staff_c],
    ((fb_date::timestamp + time '08:00') AT TIME ZONE 'America/Toronto'), 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored business hours (08:00 outside 09:00-12:00)';
  END IF;
  IF NOT public.is_booking_slot_available_authoritative(
    company_c, service_c, ARRAY[staff_c],
    ((fb_date::timestamp + time '10:00') AT TIME ZONE 'America/Toronto'), 1
  ) THEN
    RAISE EXCEPTION 'evaluator refused a slot inside business hours';
  END IF;
  DELETE FROM public.company_business_hours WHERE company_id = company_c;

  -- ── G12 companies.timezone CHECK: an invalid zone cannot be stored.
  BEGIN
    INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
    VALUES (company_d, owner_c, 'p3-bad-timezone', 'Bad zone', 'Mars/Olympus', true);
    RAISE EXCEPTION 'companies.timezone CHECK accepted an invalid zone';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Invalid IANA timezone%' THEN RAISE; END IF;
  END;

  -- ── G16 schedule version bumps on company timezone changes.
  SELECT COALESCE(version, 0) INTO version_before
  FROM public.company_schedule_versions WHERE company_id = company_b;
  UPDATE public.companies SET timezone = 'America/Toronto' WHERE id = company_b;
  SELECT COALESCE(version, 0) INTO version_after
  FROM public.company_schedule_versions WHERE company_id = company_b;
  IF version_after <> version_before + 1 THEN
    RAISE EXCEPTION 'schedule version did not bump on company timezone change (% -> %)', version_before, version_after;
  END IF;

  -- ── G9 buffer-vs-time-off admission (company_a/service_a, buffers 15/15,
  -- time off 14:00–15:00 on dst_date from block 1). A 13:30 booking's
  -- occupied window ends 14:15, inside time off: the evaluator refuses and
  -- admission must refuse too. A 13:00 booking (occupied ends 13:45) is fine.
  slot_1300 := (dst_date::timestamp + time '13:00') AT TIME ZONE 'America/New_York';
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a],
    (dst_date::timestamp + time '13:30') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored time off overlapping the buffer';
  END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(
      company_a, service_a, staff_a, ARRAY[staff_a],
      (dst_date::timestamp + time '13:30') AT TIME ZONE 'America/New_York',
      'Buffer probe', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
    RAISE EXCEPTION 'admission accepted a booking whose buffer overlaps time off';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;
  -- Control: 13:00 admits, and its id/token drive the reschedule tests.
  SELECT (public.create_public_booking_serialized(
    company_a, service_a, staff_a, ARRAY[staff_a], slot_1300,
    'Control booking', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL
  ) ->> 'id')::uuid INTO booking_1300;
  SELECT management_token INTO booking_token FROM public.bookings WHERE id = booking_1300;
  IF booking_token IS NULL THEN
    RAISE EXCEPTION 'admitted booking has no management token';
  END IF;

  -- ── Capacity headroom (service_a: capacity 2, party 1 booked at 13:00):
  -- a second party-1 fits, a party-2 does not.
  IF NOT public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a], slot_1300, 1
  ) THEN
    RAISE EXCEPTION 'evaluator refused a party-1 that fits capacity headroom';
  END IF;
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a], slot_1300, 2
  ) THEN
    RAISE EXCEPTION 'evaluator admitted a party-2 over capacity headroom';
  END IF;

  -- ── G1 admission refuses an out-of-hours direct RPC. Staff_a's Sunday
  -- window is 01:00-16:00 (block 1 seed), so 00:30 (occupied 00:15-01:15)
  -- starts before opening; 03:00 would be IN hours and must admit.
  BEGIN
    PERFORM public.create_public_booking_serialized(
      company_a, service_a, staff_a, ARRAY[staff_a],
      (dst_date::timestamp + time '00:30') AT TIME ZONE 'America/New_York',
      'Out-of-hours probe', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
    RAISE EXCEPTION 'admission accepted an out-of-hours direct-RPC booking';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;

  -- ── Daily / weekly caps (company_a). The evaluator counts weeks
  -- Monday-start, so a Sunday booking's week is the Monday BEFORE it:
  -- dst_date - 1 is the Saturday of the SAME Monday week (dst_date + 3
  -- would be the next week and must NOT be capped). Availability for that
  -- Saturday is added so the cap (not the hours) decides.
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  VALUES (staff_a, EXTRACT(DOW FROM dst_date - 1)::smallint, time '01:00', time '16:00');
  UPDATE public.services SET daily_booking_cap = 1 WHERE id = service_daily;
  UPDATE public.services SET weekly_booking_cap = 1 WHERE id = service_weekly;
  PERFORM public.create_public_booking_serialized(
    company_a, service_daily, staff_a, ARRAY[staff_a],
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York',
    'Daily cap booking', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
  IF public.is_booking_slot_available_authoritative(
    company_a, service_daily, ARRAY[staff_a],
    (dst_date::timestamp + time '11:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored the daily booking cap';
  END IF;
  PERFORM public.create_public_booking_serialized(
    company_a, service_weekly, staff_a, ARRAY[staff_a],
    (dst_date::timestamp + time '11:00') AT TIME ZONE 'America/New_York',
    'Weekly cap booking', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
  IF public.is_booking_slot_available_authoritative(
    company_a, service_weekly, ARRAY[staff_a],
    ((dst_date - 1)::timestamp + time '10:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored the weekly booking cap';
  END IF;

  -- ── G8 events rule: an event respects holidays, time off, and busy blocks
  -- (hard closures) but not staff hours. Event: dst_date + 4, 12:00–13:00 NY.
  UPDATE public.services
  SET is_event = true,
      event_start_at = ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York',
      event_end_at = ((dst_date + 4)::timestamp + time '13:00') AT TIME ZONE 'America/New_York'
  WHERE id = service_event;
  IF NOT public.is_booking_slot_available_authoritative(
    company_a, service_event, ARRAY[staff_a],
    ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator refused a free event';
  END IF;
  INSERT INTO public.company_holidays (company_id, holiday_date, label)
  VALUES (company_a, dst_date + 4, 'P3 event holiday');
  IF public.is_booking_slot_available_authoritative(
    company_a, service_event, ARRAY[staff_a],
    ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator offered an event on a company holiday';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.availability_slots_authoritative(
      company_a, service_event, staff_a, dst_date + 4, 1)
  ) THEN
    RAISE EXCEPTION 'slot discovery offered an event on a company holiday';
  END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(
      company_a, service_event, staff_a, ARRAY[staff_a],
      ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York',
      'Holiday event probe', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
    RAISE EXCEPTION 'admission accepted an event on a company holiday';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;
  DELETE FROM public.company_holidays WHERE company_id = company_a AND holiday_date = dst_date + 4;
  INSERT INTO public.staff_time_off (staff_id, starts_at, ends_at, reason)
  VALUES (staff_a,
    ((dst_date + 4)::timestamp + time '12:30') AT TIME ZONE 'America/New_York',
    ((dst_date + 4)::timestamp + time '13:30') AT TIME ZONE 'America/New_York',
    'P3 event time off');
  IF public.is_booking_slot_available_authoritative(
    company_a, service_event, ARRAY[staff_a],
    ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator offered an event during staff time off';
  END IF;
  DELETE FROM public.staff_time_off WHERE staff_id = staff_a AND reason = 'P3 event time off';
  INSERT INTO public.staff_calendar_busy_blocks
    (company_id, staff_id, provider, source_event_id, starts_at, ends_at, title)
  VALUES (company_a, staff_a, 'google', 'p3-event-busy',
    ((dst_date + 4)::timestamp + time '12:30') AT TIME ZONE 'America/New_York',
    ((dst_date + 4)::timestamp + time '13:30') AT TIME ZONE 'America/New_York',
    'P3 event busy');
  IF public.is_booking_slot_available_authoritative(
    company_a, service_event, ARRAY[staff_a],
    ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator offered an event over a provider busy block';
  END IF;
  DELETE FROM public.staff_calendar_busy_blocks WHERE source_event_id = 'p3-event-busy';
  -- Control: the event admits once the closures are gone.
  PERFORM public.create_public_booking_serialized(
    company_a, service_event, staff_a, ARRAY[staff_a],
    ((dst_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/New_York',
    'Event booking', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);

  -- ── G1 reschedule through the evaluator (booking_1300, 13:00 dst_date).
  -- 15:15 is the free slot: occupied [15:00, 16:00) touches neither the
  -- 14:00–15:00 time off (boundary-exclusive) nor the 16:00 hours end.
  slot_1515 := (dst_date::timestamp + time '15:15') AT TIME ZONE 'America/New_York';
  -- (00:30 is before the 01:00-16:00 Sunday window; 03:00 would be in hours.)
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(
      booking_token,
      (dst_date::timestamp + time '00:30') AT TIME ZONE 'America/New_York');
    RAISE EXCEPTION 'reschedule moved a booking out of hours';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(
      booking_token,
      (dst_date::timestamp + time '14:30') AT TIME ZONE 'America/New_York');
    RAISE EXCEPTION 'reschedule moved a booking into time off';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%no longer available%' THEN RAISE; END IF;
  END;
  PERFORM public.reschedule_booking_by_management_token(booking_token, slot_1515);
  IF (SELECT scheduled_at FROM public.bookings WHERE id = booking_1300) <> slot_1515 THEN
    RAISE EXCEPTION 'reschedule to a valid slot did not move the booking';
  END IF;
  -- Moving to the same time must not refuse itself (exclude works).
  PERFORM public.reschedule_booking_by_management_token(booking_token, slot_1515);

  -- ── Staleness rule: provider blocks count only while fresh (7 days).
  INSERT INTO public.staff_calendar_busy_blocks
    (company_id, staff_id, provider, source_event_id, starts_at, ends_at, title)
  VALUES (company_a, staff_a, 'google', 'p3-stale-busy',
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York',
    (dst_date::timestamp + time '11:00') AT TIME ZONE 'America/New_York',
    'P3 stale busy');
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a],
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored a fresh provider busy block';
  END IF;
  UPDATE public.staff_calendar_busy_blocks
  SET synced_at = now() - interval '8 days' WHERE source_event_id = 'p3-stale-busy';
  IF NOT public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a],
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator still blocked on an 8-day-old provider busy block';
  END IF;
  DELETE FROM public.staff_calendar_busy_blocks WHERE source_event_id = 'p3-stale-busy';

  -- ── Staleness rule, feeds: an 8-day-old feed sync stops blocking; a feed
  -- with unknown sync age (last_sync_at NULL) keeps blocking (fail closed).
  -- The evaluator uses the busy-block fixture and sync age, not credentials.
  INSERT INTO public.external_calendar_feeds
    (company_id, staff_id, label, kind, url, connection_ciphertext, busy_blocks, last_sync_at)
  VALUES (company_a, staff_a, 'P3 stale feed', 'ical', NULL, 'v1:test-fixture',
    jsonb_build_array(jsonb_build_object(
      'start', ((dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York')::text,
      'end', ((dst_date::timestamp + time '11:00') AT TIME ZONE 'America/New_York')::text,
      'title', 'stale meeting')),
    now() - interval '8 days');
  IF NOT public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a],
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator still blocked on an 8-day-old feed sync';
  END IF;
  UPDATE public.external_calendar_feeds SET last_sync_at = NULL
  WHERE label = 'P3 stale feed';
  IF public.is_booking_slot_available_authoritative(
    company_a, service_a, ARRAY[staff_a],
    (dst_date::timestamp + time '10:00') AT TIME ZONE 'America/New_York', 1
  ) THEN
    RAISE EXCEPTION 'evaluator ignored a feed block of unknown sync age';
  END IF;
  DELETE FROM public.external_calendar_feeds WHERE label = 'P3 stale feed';

  -- ── G14 overlapping base-hours rows emit no duplicate slots (direct DB
  -- rows bypass the TS upsert overlap guard). staff_a already has
  -- 01:00–16:00 on the dst_date weekday; add an overlapping 10:00–12:00 row.
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  VALUES (staff_a, EXTRACT(DOW FROM dst_date)::smallint, time '10:00', time '12:00');
  SELECT count(*), count(DISTINCT start_at) INTO slots_fb, slots_fb_distinct
  FROM public.availability_slots_authoritative(company_a, service_a, staff_a, dst_date, 1);
  IF slots_fb <> slots_fb_distinct THEN
    RAISE EXCEPTION 'overlapping availability rows emitted duplicate slots (% vs % distinct)', slots_fb, slots_fb_distinct;
  END IF;
END $$;

ROLLBACK;
SELECT 'P3_LOCAL_AVAILABILITY_AUTHORITY_OK' AS result;
