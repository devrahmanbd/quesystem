-- Run against a disposable database with all booking migrations applied.
BEGIN;
SET LOCAL statement_timeout = '30s';

DO $$
DECLARE
  api_role text;
  internal_fn regprocedure;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    FOREACH internal_fn IN ARRAY ARRAY[
      'public.create_public_booking_serialized_internal(uuid,uuid,uuid,uuid[],timestamptz,text,text,text,text,integer,jsonb,uuid,text,timestamptz,uuid,integer,uuid)'::regprocedure,
      'public.is_offered_slot_authoritative(uuid,uuid,uuid,timestamptz,integer,uuid,uuid)'::regprocedure,
      'public.is_offered_slot_authoritative(uuid,uuid,uuid,timestamptz,integer,uuid)'::regprocedure
    ] LOOP
      IF has_function_privilege(api_role, internal_fn, 'EXECUTE') THEN
        RAISE EXCEPTION '% can call internal booking helper %', api_role, internal_fn;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

INSERT INTO auth.users (id, email) VALUES
  ('d1100000-0000-4000-8000-000000000001', 'assignment-owner@example.invalid'),
  ('d1100000-0000-4000-8000-000000000002', 'assignment-manager@example.invalid'),
  ('d1100000-0000-4000-8000-000000000003', 'assignment-staff@example.invalid'),
  ('d1100000-0000-4000-8000-000000000004', 'assignment-outsider@example.invalid');
INSERT INTO auth.sessions (id, user_id)
SELECT id, id FROM auth.users WHERE email LIKE 'assignment-%@example.invalid';

DO $$
DECLARE
  owner_id uuid := 'd1100000-0000-4000-8000-000000000001';
  manager_id uuid := 'd1100000-0000-4000-8000-000000000002';
  staff_user uuid := 'd1100000-0000-4000-8000-000000000003';
  outsider uuid := 'd1100000-0000-4000-8000-000000000004';
  co uuid := gen_random_uuid();
  foreign_co uuid := gen_random_uuid();
  location_a uuid := gen_random_uuid();
  location_b uuid := gen_random_uuid();
  staff_a uuid := 'd1400000-0000-4000-8000-000000000001';
  staff_b uuid := 'd1400000-0000-4000-8000-000000000002';
  rr uuid := gen_random_uuid();
  collective uuid := gen_random_uuid();
  d date := current_date + 14;
  morning timestamptz := (d + time '09:00') AT TIME ZONE 'UTC';
  shared timestamptz := (d + time '11:00') AT TIME ZONE 'UTC';
  afternoon timestamptz := (d + time '14:00') AT TIME ZONE 'UTC';
  team uuid[] := ARRAY[staff_a, staff_b];
  result jsonb;
  replay jsonb;
  admitted uuid;
  request_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.companies (id, owner_id, name, slug, timezone, is_published) VALUES
    (co, owner_id, 'Assignment Test', 'assignment-test', 'UTC', true),
    (foreign_co, outsider, 'Foreign Assignment Test', 'foreign-assignment-test', 'UTC', true);
  INSERT INTO public.locations (id, company_id, name) VALUES (location_a, co, 'A'), (location_b, co, 'B');
  INSERT INTO public.staff_members (id, company_id, display_name, user_id, location_id) VALUES
    (staff_a, co, 'Morning professional', staff_user, location_a),
    (staff_b, co, 'Afternoon professional', NULL, location_a);
  INSERT INTO public.company_members (company_id, user_id, role, manager_scope, manager_location_id) VALUES
    (co, manager_id, 'manager', 'location', location_a),
    (co, staff_user, 'staff', NULL, NULL);
  INSERT INTO public.user_roles (user_id, role) VALUES (staff_user, 'staff') ON CONFLICT DO NOTHING;
  INSERT INTO public.services (id, company_id, name, duration_minutes, assignment_mode, assigned_staff_ids)
  VALUES (rr, co, 'Round robin', 30, 'round_robin', team),
         (collective, co, 'Collective', 30, 'collective', team);
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time) VALUES
    (staff_a, extract(dow from d), '09:00', '12:00'),
    (staff_b, extract(dow from d), '10:00', '16:00');

  IF (SELECT count(*) FROM public.availability_slots_authoritative(co, rr, NULL, d, 1, location_a)) <> 27
     OR EXISTS (SELECT FROM public.availability_slots_authoritative(co, rr, NULL, d, 1, location_b)) THEN
    RAISE EXCEPTION 'Any available did not return the distinct union at the assigned location';
  END IF;
  UPDATE public.staff_members SET location_id = NULL WHERE id = staff_b;
  BEGIN
    PERFORM public.create_public_booking_serialized(co, rr, NULL, NULL, afternoon, 'Ambiguous site',
      NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL);
    RAISE EXCEPTION 'Ambiguous round-robin location was accepted' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    IF SQLERRM <> 'location_required' THEN RAISE; END IF;
  END;
  UPDATE public.staff_members SET location_id = location_a WHERE id = staff_b;
  IF NOT EXISTS (SELECT FROM public.availability_slots_authoritative(co, collective, staff_a, d, 1, location_a) WHERE start_at = shared)
     OR EXISTS (SELECT FROM public.availability_slots_authoritative(co, collective, staff_a, d, 1, location_a)
                WHERE start_at IN (morning, afternoon)) THEN
    RAISE EXCEPTION 'Collective did not offer the intersection of team schedules';
  END IF;
  UPDATE public.staff_members SET is_active = false WHERE id = staff_b;
  IF EXISTS (SELECT FROM public.availability_slots_authoritative(co, rr, NULL, d, 1, location_a)
             WHERE start_at = afternoon)
     OR EXISTS (SELECT FROM public.availability_slots_authoritative(co, collective, staff_a, d, 1, location_a)) THEN
    RAISE EXCEPTION 'An inactive professional was offered';
  END IF;
  UPDATE public.staff_members SET is_active = true WHERE id = staff_b;
  result := public.create_public_booking_serialized(co, rr, NULL, NULL, afternoon, 'Public RR', NULL, NULL,
    NULL, 1, '{}'::jsonb, NULL, 'rr-assignment-replay', NULL, location_a);
  replay := public.create_public_booking_serialized(co, rr, NULL, NULL, afternoon, 'Public RR', NULL, NULL,
    NULL, 1, '{}'::jsonb, NULL, 'rr-assignment-replay', NULL, location_a);
  admitted := (result->>'id')::uuid;
  IF replay IS DISTINCT FROM result OR NOT EXISTS (
    SELECT FROM public.bookings WHERE id = admitted AND staff_id = staff_b
      AND assigned_staff_ids = ARRAY[staff_b] AND location_id = location_a
  ) THEN RAISE EXCEPTION 'Public round-robin admission or replay persisted the wrong professional'; END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(co, rr, NULL, NULL, afternoon, 'Competing RR', NULL, NULL,
      NULL, 1, '{}'::jsonb, NULL, NULL, NULL, location_a);
    RAISE EXCEPTION 'Taken round-robin slot admitted twice' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;

  INSERT INTO public.staff_time_off (staff_id, starts_at, ends_at)
    VALUES (staff_b, shared, shared + interval '30 minutes');
  BEGIN
    PERFORM public.create_public_booking_serialized(co, collective, staff_a, team, shared, 'Unavailable team',
      NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL, location_a);
    RAISE EXCEPTION 'Collective admitted after availability changed' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  DELETE FROM public.staff_time_off WHERE staff_id = staff_b;
  UPDATE public.services SET assigned_staff_ids = ARRAY[staff_a] WHERE id = collective;
  BEGIN
    PERFORM public.create_public_booking_serialized(co, collective, staff_a, team, shared, 'Changed team',
      NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL, location_a);
    RAISE EXCEPTION 'Collective admitted a stale team' USING ERRCODE = 'XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  UPDATE public.services SET assigned_staff_ids = team WHERE id = collective;

  result := public.create_public_booking_serialized(co, collective, NULL, team, morning + interval '1 hour',
    'Public collective', NULL, NULL, NULL, 1, '{}'::jsonb, NULL, NULL, NULL, location_a);
  IF NOT EXISTS (
    SELECT FROM public.bookings WHERE id = (result->>'id')::uuid AND assigned_staff_ids = team
      AND staff_id = staff_a AND location_id = location_a
  ) THEN RAISE EXCEPTION 'Public collective did not persist the complete assigned team'; END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'session_id', owner_id, 'role', 'authenticated')::text, true);
  result := public.admit_booking_for_operator(co, collective, staff_a, shared, 'Owner collective',
    NULL, NULL, NULL, 1, '{}'::jsonb, request_id, location_a, false, NULL, team);
  admitted := (result->>'id')::uuid;
  IF NOT EXISTS (
    SELECT FROM public.bookings WHERE id = admitted AND staff_id = staff_a AND assigned_staff_ids = team
      AND location_id = location_a AND status = 'confirmed'
  ) OR NOT EXISTS (
    SELECT FROM public.audit_log WHERE action = 'booking.operator_admission' AND actor_id = owner_id
      AND metadata->>'operation_id' = request_id::text
  ) OR NOT EXISTS (
    SELECT FROM public.booking_lifecycle_events event
    JOIN public.bookings booking ON booking.id = event.booking_id
    WHERE event.booking_id = admitted AND event.actor_id = owner_id
      AND event.previous_status = 'pending' AND event.next_status = 'confirmed'
      AND event.next_version = booking.operation_version
      AND event.previous_version = booking.operation_version - 1
  ) THEN RAISE EXCEPTION 'Operator collective did not preserve team, location, status and audit'; END IF;
  IF result IS DISTINCT FROM public.admit_booking_for_operator(co, collective, staff_a, shared, 'Owner collective',
    NULL, NULL, NULL, 1, '{}'::jsonb, request_id, location_a, false, NULL, team) THEN
    RAISE EXCEPTION 'Collective operator replay changed the receipt';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', manager_id, 'session_id', manager_id, 'role', 'authenticated')::text, true);
  result := public.admit_booking_for_operator(co, rr, NULL, morning, 'Manager auto',
    NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_a);
  IF NOT EXISTS (SELECT FROM public.bookings WHERE id = (result->>'id')::uuid AND staff_id = staff_a AND location_id = location_a) THEN
    RAISE EXCEPTION 'Manager Any available did not choose an available in-scope professional';
  END IF;
  BEGIN
    PERFORM public.admit_booking_for_operator(co, rr, NULL, morning, 'Cross-location manager',
      NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_b);
    RAISE EXCEPTION 'Location Manager booked another location' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admit_booking_for_operator(foreign_co, rr, NULL, morning, 'Cross-company manager',
      NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_a);
    RAISE EXCEPTION 'Location Manager booked another company' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', staff_user::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', staff_user, 'session_id', staff_user, 'role', 'authenticated')::text, true);
  result := public.admit_booking_for_operator(co, rr, NULL, morning + interval '30 minutes', 'Staff auto',
    NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_a);
  IF NOT EXISTS (SELECT FROM public.bookings WHERE id = (result->>'id')::uuid AND staff_id = staff_a) THEN
    RAISE EXCEPTION 'Staff Any available did not stay with the caller-owned professional';
  END IF;
  BEGIN
    PERFORM public.admit_booking_for_operator(co, collective, staff_a, shared, 'Staff collective',
      NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_a, false, NULL, team);
    RAISE EXCEPTION 'Staff gained collective authority over another person' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admit_booking_for_operator(co, rr, staff_b, afternoon, 'Staff other person',
      NULL, NULL, NULL, 1, '{}'::jsonb, gen_random_uuid(), location_a);
    RAISE EXCEPTION 'Staff gained round-robin authority over another person' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.staff_availability (staff_id, location_id, weekday, start_time, end_time)
    VALUES (staff_a, location_a, extract(dow FROM d), '09:00', '12:00');
    RAISE EXCEPTION 'Staff wrote an Owner-only location override' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.location_business_hours (company_id, location_id, weekday, is_closed)
    VALUES (co, location_a, extract(dow FROM d), true);
    RAISE EXCEPTION 'Staff wrote Owner-only location business hours' USING ERRCODE = 'XX000';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'session_id', owner_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.staff_availability (staff_id, location_id, weekday, start_time, end_time)
  VALUES (staff_a, location_a, extract(dow FROM d), '08:00', '12:00'),
         (staff_a, location_b, extract(dow FROM d), '09:00', '12:00');
  BEGIN
    INSERT INTO public.staff_availability (staff_id, location_id, weekday, start_time, end_time)
    VALUES (staff_a, location_a, extract(dow FROM d), '11:00', '13:00');
    RAISE EXCEPTION 'Owner wrote overlapping availability at the same location' USING ERRCODE = 'XX000';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;
  RAISE NOTICE 'Assignment-mode discovery, admission, replay, persisted teams, audit and operator boundaries passed';
END
$$;
ROLLBACK;
