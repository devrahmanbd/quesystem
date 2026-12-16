-- Admission hardening evidence (2026-11-25, migration 20261125050000).
-- The runner (scripts/run-admission-hardening-disposable.sh) applies the
-- FULL migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- Coverage (one probe per audit fix, live behaviour not string matching
-- wherever the behaviour is observable in SQL):
--   A1  direct anon INSERT fails (insufficient_privilege); the RPC still
--       admits as anon; the grants/policies catalog agrees.
--   A2  reschedule recomputes confirm_deadline from the new time.
--   A3  reschedule/confirm enforce _expected_version (PT409); confirm
--       replays already-confirmed without a version check.
--   A4  plan quota: a cancelled booking frees quota; the second live
--       booking at the cap is refused.
--   A6  blocklisted email refused by direct RPC; the 11th booking for
--       one email in an hour is rate-limited by direct RPC.
--   A7/A8 collective + multi-staff overlap: a collective booking hides
--       from no single-booking check (assigned_staff_ids widening), and
--       a multi-staff non-collective booking is refused when ANY member
--       is busy. The per-staff lock loop itself is a def inspection
--       (a true race needs two concurrent sessions).
--   A9  series RPC: parent + siblings admitted and linked at insert;
--       a blocked sibling is reported rejected (not silently dropped);
--       a series retry with the same parent key creates nothing new.
--   A10 replay fingerprint (party/customer), no_show does not replay,
--       keys older than 24h expire.
--   A11 a different-key duplicate collapses to the original booking.
--   A12 count_service_bookings excludes no_show.
--   A13 waitlist.party_size exists with default 1.
--   A16 the slot lock is taken for both dates the occupied window spans
--       (def inspection — see the note at the probe: with the current
--       evaluator hours rule a midnight-crossing occupied window cannot
--       be admitted at all, so the widening is defence in depth for
--       future overnight windows; the lock keys are proven here).
BEGIN;
SET LOCAL statement_timeout = '20s';

DO $$
DECLARE
  test_date date := current_date + 7;
  company_h uuid := '61000000-0000-0000-0000-000000000101';
  company_q uuid := '61000000-0000-0000-0000-000000000102';
  owner_h uuid := '62000000-0000-0000-0000-000000000101';
  owner_q uuid := '62000000-0000-0000-0000-000000000102';
  staff_1 uuid := '63000000-0000-0000-0000-000000000101';
  staff_2 uuid := '63000000-0000-0000-0000-000000000102';
  staff_q uuid := '63000000-0000-0000-0000-000000000103';
  svc_single uuid := '64000000-0000-0000-0000-000000000101';
  svc_group uuid := '64000000-0000-0000-0000-000000000102';
  svc_collective uuid := '64000000-0000-0000-0000-000000000103';
  svc_plan uuid := '64000000-0000-0000-0000-000000000104';
  plan_q uuid := '65000000-0000-0000-0000-000000000101';
  slot_1200 timestamptz;
  rpc_result jsonb;
  booking_id uuid;
  booking_token uuid;
  booking_version integer;
  new_deadline timestamptz;
  cnt integer;
  cnt_before integer;
  cnt_after integer;
  admitted integer;
  rejected integer;
  admission_def text;
  wrapper_def text;
  evaluator_def text;
  reschedule_def text;
  confirm_def text;
  err text;
BEGIN
  -- ── Def inspections (the locks / keys themselves) ─────────────────────
  admission_def := pg_get_functiondef('public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid,integer,uuid)'::regprocedure);
  wrapper_def := pg_get_functiondef('public.create_public_booking_serialized(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,uuid)'::regprocedure);
  evaluator_def := pg_get_functiondef('public.is_booking_slot_available_authoritative(uuid,uuid,uuid[],timestamp with time zone,integer,uuid,uuid)'::regprocedure);
  reschedule_def := pg_get_functiondef('public.reschedule_booking_by_management_token(uuid,timestamp with time zone,integer)'::regprocedure);
  confirm_def := pg_get_functiondef('public.confirm_booking_by_management_token(uuid,integer)'::regprocedure);
  IF position('is_booking_slot_available_authoritative' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'internal admission function does not call the evaluator';
  END IF;
  IF position('que_check_booking_abuse' IN wrapper_def) = 0 THEN
    RAISE EXCEPTION 'public admission wrapper does not run the abuse check';
  END IF;
  IF position('create_public_booking_serialized_internal' IN wrapper_def) = 0 THEN
    RAISE EXCEPTION 'public admission wrapper does not delegate to the internal function';
  END IF;
  IF position('to_char(now(), ''YYYY-MM'')' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'A4: quota lock is not keyed on the created month';
  END IF;
  IF position('occupied_start::date' IN admission_def) = 0
     OR position('occupied_end::date' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'A16: slot locks do not cover both occupied dates';
  END IF;
  IF position('FOREACH staff_id_item IN ARRAY target_staff' IN admission_def) = 0 THEN
    RAISE EXCEPTION 'A7: slot locks are not taken per target staff id';
  END IF;
  IF position('staff_id_item = ANY(COALESCE(b.assigned_staff_ids' IN evaluator_def) = 0 THEN
    RAISE EXCEPTION 'A8: evaluator does not check assigned_staff_ids in overlap';
  END IF;
  IF position('confirm_deadline = new_deadline' IN reschedule_def) = 0 THEN
    RAISE EXCEPTION 'A2: reschedule does not recompute the confirm deadline';
  END IF;
  IF position('_expected_version' IN reschedule_def) = 0
     OR position('_expected_version' IN confirm_def) = 0 THEN
    RAISE EXCEPTION 'A3: reschedule/confirm take no expected version';
  END IF;
  IF position('FOR UPDATE' IN confirm_def) = 0 THEN
    RAISE EXCEPTION 'A3: confirm does not lock the booking row';
  END IF;
  IF to_regprocedure('public.create_public_booking_series(uuid,uuid,uuid,uuid[],timestamp with time zone,text,text,text,text,integer,jsonb,uuid,text,timestamp with time zone,integer,integer,uuid)') IS NULL THEN
    RAISE EXCEPTION 'A9: series RPC does not exist';
  END IF;
  -- A1 catalog: no INSERT privilege for anon/authenticated, no insert
  -- policies left, service_role keeps its maintenance grant.
  IF has_table_privilege('anon', 'public.bookings', 'INSERT') THEN
    RAISE EXCEPTION 'A1: anon still holds INSERT on bookings';
  END IF;
  IF has_table_privilege('authenticated', 'public.bookings', 'INSERT') THEN
    RAISE EXCEPTION 'A1: authenticated still holds INSERT on bookings';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.bookings', 'INSERT') THEN
    RAISE EXCEPTION 'A1: service_role lost its INSERT grant (maintenance path)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bookings'
             AND policyname IN ('bookings public create', 'bookings anon create')) THEN
    RAISE EXCEPTION 'A1: a bookings insert policy is still present';
  END IF;

  -- ── Seed ─────────────────────────────────────────────────────────────
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (owner_h, 'authenticated', 'authenticated', 'adm-owner-h@example.invalid', '{}', '{}', now(), now()),
    (owner_q, 'authenticated', 'authenticated', 'adm-owner-q@example.invalid', '{}', '{}', now(), now());

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
  VALUES
    (company_h, owner_h, 'adm-harness-h', 'Admission harness H', 'America/Toronto', true),
    (company_q, owner_q, 'adm-harness-q', 'Admission harness Q', 'America/Toronto', true);

  INSERT INTO public.staff_members (id, company_id, display_name)
  VALUES
    (staff_1, company_h, 'Adm staff 1'),
    (staff_2, company_h, 'Adm staff 2'),
    (staff_q, company_q, 'Adm staff Q');

  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode, assigned_staff_ids
  ) VALUES
    (svc_single, company_h, 'Adm single', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_1, staff_2]),
    (svc_group, company_h, 'Adm group', 60, 0, 0, 4, true, 4, 0, 1000, true, 'single', ARRAY[]::uuid[]),
    (svc_collective, company_h, 'Adm collective', 30, 0, 0, 1, false, 1, 0, 1000, true, 'collective', ARRAY[staff_1, staff_2]),
    (svc_plan, company_q, 'Adm plan service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_q]);

  -- Every weekday, all day: no probe fails on hours; the evaluator's
  -- other rules (overlap, caps, quota) are what the probes exercise.
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT s, w, time '00:00', time '23:59'
  FROM unnest(ARRAY[staff_1, staff_2, staff_q]) AS s,
       generate_series(0, 6) AS w;

  INSERT INTO public.plans (id, code, name, max_bookings_per_month)
  VALUES (plan_q, 'adm-test', 'Admission test plan', 1);
  INSERT INTO public.subscriptions (company_id, plan_id, status)
  VALUES (company_q, plan_q, 'active');

  INSERT INTO public.tenant_blocklists (tenant_id, scope, entry_type, entry_value, created_by)
  VALUES (company_h, 'global', 'email', 'blocked@example.invalid', 'admission-test');

  -- ── A1: direct INSERT fails, the RPC still admits as anon ─────────────
  slot_1200 := ((test_date + 1)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SET LOCAL ROLE anon;
  BEGIN
    INSERT INTO public.bookings (company_id, service_id, staff_id, customer_name, scheduled_at, party_size, status)
    VALUES (company_h, svc_single, staff_1, 'Anon Direct', slot_1200, 1, 'pending');
    RAISE EXCEPTION 'A1: anon direct INSERT into bookings succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    -- expected: creation is RPC-only
  END;
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Anon RPC', 'adm-a1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  RESET ROLE;
  IF rpc_result IS NULL OR rpc_result->>'id' IS NULL THEN
    RAISE EXCEPTION 'A1: anon RPC admission failed';
  END IF;

  -- ── A6: blocklisted email refused by direct RPC ────────────────────────
  slot_1200 := ((test_date + 2)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
      'Blocked', 'blocked@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A6: blocklisted email was admitted by direct RPC';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('Booking could not be completed' IN err) = 0 THEN
      RAISE EXCEPTION 'A6: blocklist refusal carried the wrong message: %', err;
    END IF;
  END;

  -- ── A6: per-email rate cap (11th booking in the hour is refused) ──────
  FOR i IN 1..11 LOOP
    slot_1200 := ((test_date + 30 + i)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
    BEGIN
      SELECT public.create_public_booking_serialized(
        company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
        'Ratey', 'adm-rate@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
        slot_1200 - interval '24 hours'
      ) INTO rpc_result;
      IF i = 11 THEN
        RAISE EXCEPTION 'A6: 11th booking for one email in an hour was admitted';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
      IF i < 11 THEN
        RAISE EXCEPTION 'A6: booking % of 11 for one email failed early: %', i, err;
      END IF;
      IF position('Too many booking attempts' IN err) = 0 THEN
        RAISE EXCEPTION 'A6: 11th booking failed with the wrong message: %', err;
      END IF;
    END;
  END LOOP;

  -- ── A4: cancelled bookings do not consume plan quota ───────────────────
  slot_1200 := ((test_date + 3)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_q, svc_plan, staff_q, ARRAY[staff_q], slot_1200,
    'Quota One', 'adm-q1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  booking_id := (rpc_result->>'id')::uuid;
  UPDATE public.bookings SET status = 'cancelled' WHERE id = booking_id;
  slot_1200 := ((test_date + 4)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_q, svc_plan, staff_q, ARRAY[staff_q], slot_1200,
    'Quota Two', 'adm-q2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  IF rpc_result->>'id' IS NULL THEN
    RAISE EXCEPTION 'A4: a booking after a cancellation was refused (cancelled still consumes quota)';
  END IF;
  slot_1200 := ((test_date + 5)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_q, svc_plan, staff_q, ARRAY[staff_q], slot_1200,
      'Quota Three', 'adm-q3@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A4: a second live booking over a max-1 plan was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('Plan limit reached' IN err) = 0 THEN
      RAISE EXCEPTION 'A4: over-cap refusal carried the wrong message: %', err;
    END IF;
  END;
END $$;

DO $$
DECLARE
  test_date date := current_date + 7;
  company_h uuid := '61000000-0000-0000-0000-000000000101';
  staff_1 uuid := '63000000-0000-0000-0000-000000000101';
  staff_2 uuid := '63000000-0000-0000-0000-000000000102';
  svc_single uuid := '64000000-0000-0000-0000-000000000101';
  svc_group uuid := '64000000-0000-0000-0000-000000000102';
  svc_collective uuid := '64000000-0000-0000-0000-000000000103';
  slot_1200 timestamptz;
  slot_2 timestamptz;
  rpc_result jsonb;
  booking_id uuid;
  booking_token uuid;
  booking_version integer;
  cnt_before integer;
  cnt_after integer;
  new_deadline timestamptz;
  err text;
BEGIN
  -- ── A2/A3: reschedule recomputes the deadline and enforces versions ───
  slot_1200 := ((test_date + 50)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  slot_2 := ((test_date + 51)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Resched Rae', 'adm-r1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-r1-key',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  booking_id := (rpc_result->>'id')::uuid;
  SELECT management_token, operation_version INTO booking_token, booking_version
  FROM public.bookings WHERE id = booking_id;
  IF booking_version <> 1 THEN
    RAISE EXCEPTION 'A3: a fresh booking does not start at operation_version 1 (got %)', booking_version;
  END IF;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(booking_token, slot_2, booking_version + 99)
    INTO rpc_result;
    RAISE EXCEPTION 'A3: reschedule with a wrong expected version succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('booking_reschedule_conflict' IN err) = 0 THEN
      RAISE EXCEPTION 'A3: reschedule conflict carried the wrong message: %', err;
    END IF;
  END;
  SELECT public.reschedule_booking_by_management_token(booking_token, slot_2, booking_version)
  INTO rpc_result;
  IF (rpc_result->>'ok')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'A2/A3: reschedule with the correct version failed';
  END IF;
  new_deadline := (rpc_result->>'confirm_deadline')::timestamptz;
  IF new_deadline <> slot_2 - interval '24 hours' THEN
    RAISE EXCEPTION 'A2: rescheduled deadline is % (expected %)', new_deadline, slot_2 - interval '24 hours';
  END IF;
  IF (rpc_result->>'operation_version')::integer <> booking_version + 1 THEN
    RAISE EXCEPTION 'A3: reschedule did not bump operation_version (got %)', rpc_result->>'operation_version';
  END IF;
  SELECT operation_version INTO booking_version FROM public.bookings WHERE id = booking_id;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(booking_token, slot_1200, booking_version - 1)
    INTO rpc_result;
    RAISE EXCEPTION 'A3: reschedule with a stale version succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('booking_reschedule_conflict' IN err) = 0 THEN
      RAISE EXCEPTION 'A3: stale reschedule carried the wrong message: %', err;
    END IF;
  END;

  -- ── A3: confirm enforces versions and replays idempotently ────────────
  BEGIN
    SELECT public.confirm_booking_by_management_token(booking_token, booking_version + 99)
    INTO rpc_result;
    RAISE EXCEPTION 'A3: confirm with a wrong expected version succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('booking_confirm_conflict' IN err) = 0 THEN
      RAISE EXCEPTION 'A3: confirm conflict carried the wrong message: %', err;
    END IF;
  END;
  SELECT public.confirm_booking_by_management_token(booking_token, booking_version)
  INTO rpc_result;
  IF (rpc_result->>'already_confirmed')::boolean IS NOT FALSE THEN
    RAISE EXCEPTION 'A3: first confirm reported already_confirmed';
  END IF;
  SELECT public.confirm_booking_by_management_token(booking_token, NULL)
  INTO rpc_result;
  IF (rpc_result->>'already_confirmed')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'A3: second confirm did not replay as already_confirmed';
  END IF;

  -- ── A7/A8: a collective booking hides from no single-booking check ─────
  slot_1200 := ((test_date + 6)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_collective, staff_1, ARRAY[staff_1, staff_2], slot_1200,
    'Collective Cal', 'adm-c1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  IF rpc_result->>'id' IS NULL THEN
    RAISE EXCEPTION 'A7 setup: collective booking was refused';
  END IF;
  -- A single booking on staff_2 (the collective's non-primary member)
  -- must now be refused: the collective occupies staff_2 through
  -- assigned_staff_ids even though its staff_id is staff_1. The old
  -- evaluator read only target_staff[1] and admitted this.
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_single, staff_2, ARRAY[staff_2], slot_1200,
      'Single Sam', 'adm-c2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A8: a single booking over a collective team member was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('no longer available' IN err) = 0 THEN
      RAISE EXCEPTION 'A8: collective-overlap refusal carried the wrong message: %', err;
    END IF;
  END;
  -- The reverse direction still holds: a collective over a booked member
  -- is refused.
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_collective, staff_2, ARRAY[staff_1, staff_2], slot_1200,
      'Collective Two', 'adm-c3@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A7: a second collective over the same team was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('no longer available' IN err) = 0 THEN
      RAISE EXCEPTION 'A7: second-collective refusal carried the wrong message: %', err;
    END IF;
  END;

  -- ── A8: multi-staff non-collective admission checks EVERY member ──────
  slot_1200 := ((test_date + 8)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_2, ARRAY[staff_2], slot_1200,
    'Busy Bea', 'adm-c4@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_single, staff_1, ARRAY[staff_1, staff_2], slot_1200,
      'Multi Max', 'adm-c5@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A8: a multi-staff booking over a busy member was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('no longer available' IN err) = 0 THEN
      RAISE EXCEPTION 'A8: multi-staff refusal carried the wrong message: %', err;
    END IF;
  END;

  -- ── A9: series admission, per-sibling outcomes, atomic linkage ────────
  slot_1200 := ((test_date + 60)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  -- Block the middle sibling first (same service/staff, capacity 1).
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1],
    slot_1200 + interval '7 days',
    'Blocker', 'adm-s0@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
    slot_1200 + interval '7 days' - interval '24 hours'
  ) INTO rpc_result;
  SELECT public.create_public_booking_series(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Series Sue', 'adm-s1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-series-1',
    slot_1200 - interval '24 hours', 2, 7
  ) INTO rpc_result;
  IF rpc_result->>'id' IS NULL THEN
    RAISE EXCEPTION 'A9: series parent was not admitted';
  END IF;
  IF (rpc_result->'recurrence'->>'admitted')::integer <> 1
     OR (rpc_result->'recurrence'->>'rejected')::integer <> 1 THEN
    RAISE EXCEPTION 'A9: series outcome is not 1 admitted / 1 rejected: %', rpc_result->'recurrence';
  END IF;
  IF (rpc_result->'recurrence'->'siblings'->0->>'status') <> 'rejected'
     OR position('no longer available' IN (rpc_result->'recurrence'->'siblings'->0->>'reason')) = 0 THEN
    RAISE EXCEPTION 'A9: blocked sibling was not reported rejected with a reason: %', rpc_result->'recurrence';
  END IF;
  IF (rpc_result->'recurrence'->'siblings'->1->>'status') <> 'admitted' THEN
    RAISE EXCEPTION 'A9: free sibling was not admitted: %', rpc_result->'recurrence';
  END IF;
  booking_id := (rpc_result->>'id')::uuid;
  SELECT count(*) INTO booking_version FROM public.bookings
  WHERE recurrence_parent_id = booking_id;
  IF booking_version <> 1 THEN
    RAISE EXCEPTION 'A9: expected exactly 1 admitted sibling linked to the parent (got %)', booking_version;
  END IF;
  SELECT recurrence_index INTO booking_version FROM public.bookings
  WHERE recurrence_parent_id = booking_id;
  IF booking_version <> 2 THEN
    RAISE EXCEPTION 'A9: admitted sibling has recurrence_index % (expected 2)', booking_version;
  END IF;
  -- A series retry with the same parent key creates nothing new.
  SELECT count(*) INTO cnt_before FROM public.bookings
  WHERE customer_email = 'adm-s1@example.invalid' AND status NOT IN ('cancelled', 'no_show');
  SELECT public.create_public_booking_series(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Series Sue', 'adm-s1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-series-1',
    slot_1200 - interval '24 hours', 2, 7
  ) INTO rpc_result;
  IF (rpc_result->>'id')::uuid <> booking_id THEN
    RAISE EXCEPTION 'A9: series retry did not replay the parent';
  END IF;
  SELECT count(*) INTO cnt_after FROM public.bookings
  WHERE customer_email = 'adm-s1@example.invalid' AND status NOT IN ('cancelled', 'no_show');
  IF cnt_after <> cnt_before THEN
    RAISE EXCEPTION 'A9: series retry created duplicate bookings (% vs %)', cnt_after, cnt_before;
  END IF;
END $$;

DO $$
DECLARE
  test_date date := current_date + 7;
  company_h uuid := '61000000-0000-0000-0000-000000000101';
  staff_1 uuid := '63000000-0000-0000-0000-000000000101';
  staff_2 uuid := '63000000-0000-0000-0000-000000000102';
  svc_single uuid := '64000000-0000-0000-0000-000000000101';
  svc_group uuid := '64000000-0000-0000-0000-000000000102';
  slot_1200 timestamptz;
  rpc_result jsonb;
  first_id uuid;
  second_id uuid;
  cnt integer;
  cnt_before integer;
  cnt_after integer;
  err text;
BEGIN
  -- ── A10: replay fingerprint, no_show, TTL ─────────────────────────────
  -- The fingerprint variants run on svc_group (capacity 4): a party-2
  -- replay against the capacity-1 single service would trip the static
  -- capacity check first, which is also a true error — the fingerprint
  -- check is only reachable where party 2 is legal.
  slot_1200 := ((test_date + 9)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
    'Fiona', 'adm-fp@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-fp-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  -- Same key, different party size: a different booking, not a replay.
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
      'Fiona', 'adm-fp@example.invalid', NULL, NULL, 2, '{}'::jsonb, NULL, 'adm-fp-1',
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A10: replay with a different party size was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('already used for a different booking' IN err) = 0 THEN
      RAISE EXCEPTION 'A10: fingerprint refusal carried the wrong message: %', err;
    END IF;
  END;
  -- Same key, same party, different phone: also a different booking.
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
      'Fiona', 'adm-fp@example.invalid', '+10000000000', NULL, 1, '{}'::jsonb, NULL, 'adm-fp-1',
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A10: replay with a different phone was admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('already used for a different booking' IN err) = 0 THEN
      RAISE EXCEPTION 'A10: phone-fingerprint refusal carried the wrong message: %', err;
    END IF;
  END;
  -- Identical replay returns the same id.
  SELECT public.create_public_booking_serialized(
    company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
    'Fiona', 'adm-fp@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-fp-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  IF (rpc_result->>'id')::uuid <> first_id THEN
    RAISE EXCEPTION 'A10: identical replay did not return the original booking';
  END IF;
  -- A no_show original does not replay: the retry books anew.
  slot_1200 := ((test_date + 10)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'NoShow Ned', 'adm-ns@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-ns-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  UPDATE public.bookings SET status = 'no_show' WHERE id = first_id;
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'NoShow Ned', 'adm-ns@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-ns-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  second_id := (rpc_result->>'id')::uuid;
  IF second_id = first_id THEN
    RAISE EXCEPTION 'A10: a no_show booking replayed';
  END IF;
  -- The re-booking takes the derived key (the unique
  -- (company_id, idempotency_key) forbids re-inserting 'adm-ns-1').
  SELECT idempotency_key INTO err FROM public.bookings WHERE id = second_id;
  IF err <> 'adm-ns-1:retry' THEN
    RAISE EXCEPTION 'A10: no_show re-booking kept the wrong key: %', err;
  END IF;
  -- A third call with the same key replays the re-booking (chain walk),
  -- it does not insert a third row.
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'NoShow Ned', 'adm-ns@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-ns-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  IF (rpc_result->>'id')::uuid <> second_id THEN
    RAISE EXCEPTION 'A10: a retry after a no_show re-booking did not replay it';
  END IF;
  -- A key older than 24h expires instead of replaying or re-booking.
  slot_1200 := ((test_date + 11)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Ttl Tess', 'adm-ttl@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-ttl-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  UPDATE public.bookings SET created_at = now() - interval '25 hours' WHERE id = first_id;
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
      'Ttl Tess', 'adm-ttl@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-ttl-1',
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    RAISE EXCEPTION 'A10: an expired idempotency key was honoured';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('Idempotency key expired' IN err) = 0 THEN
      RAISE EXCEPTION 'A10: expired-key refusal carried the wrong message: %', err;
    END IF;
  END;

  -- ── A11: a different-key duplicate collapses to the original ──────────
  slot_1200 := ((test_date + 12)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Carol', 'adm-dup@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-d1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  SELECT public.create_public_booking_serialized(
    company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
    'Carol', 'adm-dup@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-d2',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  IF (rpc_result->>'id')::uuid <> first_id THEN
    RAISE EXCEPTION 'A11: a different-key duplicate created a second booking';
  END IF;
  SELECT count(*) INTO cnt FROM public.bookings
  WHERE company_id = company_h AND service_id = svc_single AND scheduled_at = slot_1200
    AND status NOT IN ('cancelled', 'no_show');
  IF cnt <> 1 THEN
    RAISE EXCEPTION 'A11: duplicate collapse left % live bookings (expected 1)', cnt;
  END IF;
  -- A different customer name at the same slot is a different booking
  -- (group service, so capacity allows it).
  slot_1200 := ((test_date + 13)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
    'Dave', 'adm-dup2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-d3',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  SELECT public.create_public_booking_serialized(
    company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
    'Dana', 'adm-dup2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-d4',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  second_id := (rpc_result->>'id')::uuid;
  IF second_id = first_id THEN
    RAISE EXCEPTION 'A11: a different-name booking collapsed into the original';
  END IF;

  -- ── A12: cap counts exclude no_show ────────────────────────────────────
  slot_1200 := ((test_date + 14)::timestamp + time '12:00') AT TIME ZONE 'America/Toronto';
  SELECT public.create_public_booking_serialized(
    company_h, svc_group, staff_1, ARRAY[staff_1], slot_1200,
    'Cap Cal', 'adm-cap@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'adm-cap-1',
    slot_1200 - interval '24 hours'
  ) INTO rpc_result;
  first_id := (rpc_result->>'id')::uuid;
  UPDATE public.bookings SET status = 'no_show' WHERE id = first_id;
  SELECT public.count_service_bookings(
    svc_group, slot_1200::date::timestamptz, (slot_1200::date + 1)::timestamptz
  ) INTO cnt;
  IF cnt <> 0 THEN
    RAISE EXCEPTION 'A12: count_service_bookings counted a no_show booking (% )', cnt;
  END IF;

  -- ── A13: waitlist party_size ───────────────────────────────────────────
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'waitlist' AND column_name = 'party_size'
  ) THEN
    RAISE EXCEPTION 'A13: waitlist.party_size does not exist';
  END IF;
  INSERT INTO public.waitlist (company_id, service_id, customer_name, customer_email)
  VALUES (company_h, svc_group, 'Waiter', 'adm-wl@example.invalid');
  SELECT party_size INTO cnt FROM public.waitlist
  WHERE customer_email = 'adm-wl@example.invalid';
  IF cnt <> 1 THEN
    RAISE EXCEPTION 'A13: waitlist.party_size default is % (expected 1)', cnt;
  END IF;

  -- ── A16 note ───────────────────────────────────────────────────────────
  -- The slot locks for both occupied dates are proven by the def
  -- inspection in block 1 (occupied_start::date + occupied_end::date in
  -- the internal admission function and in reschedule). No functional
  -- midnight race is constructible here: the evaluator's hours rule
  -- requires the occupied window to fit inside the scheduled date's
  -- hours, so a midnight-crossing occupied window cannot be admitted
  -- today — the widening is defence in depth for future overnight
  -- windows. This probe pins the current boundary: a 23:30 booking
  -- whose occupied window ends at 24:00 does not fit the seeded
  -- 00:00–23:59 hours row and is refused by the evaluator.
  slot_1200 := ((test_date + 15)::timestamp + time '23:30') AT TIME ZONE 'America/Toronto';
  BEGIN
    SELECT public.create_public_booking_serialized(
      company_h, svc_single, staff_1, ARRAY[staff_1], slot_1200,
      'Midnight Mia', 'adm-mid@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, NULL,
      slot_1200 - interval '24 hours'
    ) INTO rpc_result;
    -- The 23:30 booking ends at 24:00, outside the 00:00-23:59 hours row,
    -- so the evaluator refuses it; that refusal (not admission) is the
    -- expected outcome with the current hours rule.
    RAISE EXCEPTION 'A16 note: a midnight-crossing booking was admitted (hours rule changed?)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT;
    IF position('no longer available' IN err) = 0 THEN
      RAISE EXCEPTION 'A16 note: midnight booking failed with an unexpected message: %', err;
    END IF;
  END;
END $$;

ROLLBACK;
SELECT 'ADMISSION_HARDENING_LOCAL_OK' AS result;
