-- P3 local-only schedule authority evidence. The runner executes this against
-- a disposable Docker database and the transaction rolls back every seed row.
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
  INSERT INTO public.external_calendar_feeds (
    company_id, staff_id, label, kind, url, busy_blocks
  ) VALUES (
    company_a, staff_a, 'P3 private feed', 'ical', 'https://calendar.invalid/p3.ics',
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

ROLLBACK;
SELECT 'P3_LOCAL_AVAILABILITY_AUTHORITY_OK' AS result;
