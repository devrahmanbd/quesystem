-- DST admission evidence (Phase 01 assurance, 2026-11-27).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- What this adds beyond availability-authority.local.sql: that proof
-- establishes what slot DISCOVERY offers on America/Toronto DST days
-- (fall-back repeated hour offered exactly once; spring-forward gap
-- hour never offered). This proof establishes what ADMISSION does with
-- those instants — the evaluator is supposed to be one authority for
-- both paths (availability-authority restore, 20261125040000).
--
--   DA-1  fall-back: the offered 01:30 instant is admittable, and the
--         booking lands on exactly that instant (agreement).
--   DA-2  fall-back NEGATIVE CONTROL: a second admission at the same
--         offered instant is refused (the DA-1 success is not a
--         rubber stamp).
--   DA-3  spring-forward: an offered post-gap slot (03:00) and a late
--         offered slot (23:00, on the 23-hour day) are admittable.
--   DA-4  DST-A FIXED (migration 20261127120000_strict_offered_slot_
--         admission.sql, owner decision 2026-11-27 Option A): the
--         NON-offered first showing of the repeated hour (offered
--         instant minus one hour; renders 01:30 local; NOT in the
--         offered set) is now REFUSED with the unoffered-slot refusal
--         ('slot_not_offered', SQLSTATE P0001). DA-5 pins the same
--         rejection for an off-grid 12:07 start on an ordinary day.
--         Both cases previously asserted the divergent ADMITTED
--         behaviour; they were flipped deliberately when the fix
--         landed, per the regression record (docs/regressions.md).
BEGIN;
DO $$
DECLARE
  owner_x uuid := '93000000-0000-0000-0000-000000000001';
  company_x uuid := '93100000-0000-0000-0000-000000000001';
  staff_x uuid := '93200000-0000-0000-0000-000000000001';
  svc_x uuid := '93300000-0000-0000-0000-000000000001';
  fb_date date; sf_date date; nm_date date;
  offered_0130 timestamptz; other_0130 timestamptz;
  offered_0300 timestamptz; offered_2300 timestamptz;
  res jsonb; err text; state text; n int; admitted boolean;
BEGIN
  -- Next Toronto DST dates (dynamic, same generator as the
  -- availability-authority proof, so this survives the calendar year).
  SELECT d::date INTO fb_date FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (((d::date + time '12:00') AT TIME ZONE 'America/Toronto') - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto'))) > 43200
  ORDER BY d LIMIT 1;
  SELECT d::date INTO sf_date FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (((d::date + time '12:00') AT TIME ZONE 'America/Toronto') - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto'))) < 43200
  ORDER BY d LIMIT 1;
  IF fb_date IS NULL OR sf_date IS NULL THEN
    RAISE EXCEPTION 'could not find upcoming America/Toronto DST dates';
  END IF;
  nm_date := sf_date + 7;  -- the following Sunday: an ordinary day

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (owner_x, 'authenticated', 'authenticated', 'dst-adm-owner@example.invalid', '{}', '{}', now(), now());
  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES (company_x, owner_x, 'dst-admission', 'DST admission tenant', 'America/Toronto', true);
  INSERT INTO public.staff_members (id, company_id, display_name) VALUES (staff_x, company_x, 'DST staff');
  INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
  VALUES (svc_x, company_x, 'DST service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_x]);
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT staff_x, w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

  -- ── DA-1: the offered fall-back 01:30 instant is admittable ──────
  SELECT count(*), min(start_at) INTO n, offered_0130
  FROM public.availability_slots_authoritative(company_x, svc_x, staff_x, fb_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '01:30';
  IF n <> 1 THEN
    RAISE EXCEPTION 'DA-1: expected exactly one offered 01:30 slot on fall-back day, got %', n;
  END IF;
  SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x], offered_0130,
    'Fall Back', 'dst-fb@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-fb-1',
    offered_0130 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'DA-1: admission refused the offered fall-back 01:30 instant: %', res;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.bookings WHERE id = (res->>'id')::uuid AND scheduled_at = offered_0130) THEN
    RAISE EXCEPTION 'DA-1: booking did not land on the offered instant';
  END IF;

  -- ── DA-2 NEGATIVE CONTROL: the same instant cannot be taken twice ─
  BEGIN
    SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x], offered_0130,
      'Fall Back Two', 'dst-fb2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-fb-2',
      offered_0130 - interval '24 hours') INTO res;
    RAISE EXCEPTION 'DA-2: second admission at the offered fall-back instant succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('no longer available' IN err) = 0 THEN
      RAISE EXCEPTION 'DA-2: refusal carried the wrong message: %', err;
    END IF;
  END;

  -- ── DA-3: spring-forward offered slots are admittable ────────────
  SELECT start_at INTO offered_0300 FROM public.availability_slots_authoritative(company_x, svc_x, staff_x, sf_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '03:00' LIMIT 1;
  IF offered_0300 IS NULL THEN
    RAISE EXCEPTION 'DA-3: evaluator offered no 03:00 slot on spring-forward day';
  END IF;
  SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x], offered_0300,
    'Spring Gap', 'dst-sf@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-sf-1',
    offered_0300 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'DA-3: admission refused the offered spring-forward 03:00 instant: %', res;
  END IF;
  SELECT start_at INTO offered_2300 FROM public.availability_slots_authoritative(company_x, svc_x, staff_x, sf_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '23:00' LIMIT 1;
  IF offered_2300 IS NULL THEN
    RAISE EXCEPTION 'DA-3: evaluator offered no 23:00 slot on spring-forward day';
  END IF;
  SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x], offered_2300,
    'Spring Late', 'dst-sflate@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-sf-2',
    offered_2300 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'DA-3: admission refused the offered spring-forward 23:00 instant: %', res;
  END IF;

  -- ── DA-4 DST-A FIXED: the non-offered first showing is REFUSED ───
  other_0130 := offered_0130 - interval '1 hour';
  IF to_char(other_0130 AT TIME ZONE 'America/Toronto', 'HH24:MI') <> '01:30' THEN
    RAISE EXCEPTION 'DA-4: probe construction wrong — other instant does not render 01:30 local';
  END IF;
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative(company_x, svc_x, staff_x, fb_date, 1)
             WHERE start_at = other_0130) THEN
    RAISE EXCEPTION 'DA-4: the first showing entered the offered set — the DST-A premise changed; revisit the fix';
  END IF;
  admitted := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x], other_0130,
      'Phantom Hour', 'dst-phantom@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-phantom-1',
      other_0130 - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF admitted THEN
    RAISE EXCEPTION 'DA-4: non-offered first-showing instant was ADMITTED — DST-A has regressed';
  END IF;
  IF state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'DA-4: expected the unoffered-slot refusal (P0001 / slot_not_offered), got state % / message %', state, err;
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE idempotency_key = 'dst-phantom-1') THEN
    RAISE EXCEPTION 'DA-4: refused admission left a booking row (or burned its idempotency key)';
  END IF;

  -- ── DA-5 DST-A FIXED: an off-grid start on an ordinary day ───────
  admitted := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.create_public_booking_serialized(company_x, svc_x, staff_x, ARRAY[staff_x],
      ((nm_date::timestamp + time '12:07') AT TIME ZONE 'America/Toronto'),
      'Off Grid', 'dst-offgrid@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'dst-offgrid-1',
      ((nm_date::timestamp + time '12:07') AT TIME ZONE 'America/Toronto') - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF admitted THEN
    RAISE EXCEPTION 'DA-5: off-grid start was ADMITTED — DST-A has regressed';
  END IF;
  IF state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'DA-5: expected the unoffered-slot refusal (P0001 / slot_not_offered), got state % / message %', state, err;
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE idempotency_key = 'dst-offgrid-1') THEN
    RAISE EXCEPTION 'DA-5: refused admission left a booking row (or burned its idempotency key)';
  END IF;

  RAISE NOTICE 'dst-admission.local.sql: all assertions passed';
END $$;
ROLLBACK;
