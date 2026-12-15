\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL TIME ZONE 'UTC';

INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT ('be100000-0000-4000-8000-00000000000' || n)::uuid,
  'manager-lifecycle-' || n || '@example.invalid', now()
FROM generate_series(1, 4) AS n;
INSERT INTO auth.sessions (id, user_id) VALUES
  ('be110000-0000-4000-8000-000000000003', 'be100000-0000-4000-8000-000000000003'),
  ('be110000-0000-4000-8000-000000000004', 'be100000-0000-4000-8000-000000000004');
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published) VALUES
  ('be200000-0000-4000-8000-000000000001', 'be100000-0000-4000-8000-000000000001',
    'manager-lifecycle-a', 'Manager lifecycle A', 'UTC', true),
  ('be200000-0000-4000-8000-000000000002', 'be100000-0000-4000-8000-000000000002',
    'manager-lifecycle-b', 'Manager lifecycle B', 'UTC', true);
INSERT INTO public.locations (id, company_id, name) VALUES
  ('be300000-0000-4000-8000-000000000001', 'be200000-0000-4000-8000-000000000001', 'Assigned branch'),
  ('be300000-0000-4000-8000-000000000002', 'be200000-0000-4000-8000-000000000001', 'Other branch');
INSERT INTO public.company_members (company_id, user_id, role, manager_scope, manager_location_id) VALUES
  ('be200000-0000-4000-8000-000000000001', 'be100000-0000-4000-8000-000000000003',
    'manager', 'location', 'be300000-0000-4000-8000-000000000001'),
  ('be200000-0000-4000-8000-000000000001', 'be100000-0000-4000-8000-000000000004',
    'manager', 'company', NULL);
INSERT INTO public.staff_members (id, company_id, display_name) VALUES
  ('be400000-0000-4000-8000-000000000001', 'be200000-0000-4000-8000-000000000001', 'Manager lifecycle staff');
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT 'be400000-0000-4000-8000-000000000001', n, '09:00', '17:00' FROM generate_series(0, 6) AS n;
INSERT INTO public.services (id, company_id, name, duration_minutes, assignment_mode, min_notice_minutes)
VALUES ('be500000-0000-4000-8000-000000000001', 'be200000-0000-4000-8000-000000000001',
  'Manager lifecycle service', 30, 'single', 0);

-- The location comes from the recorded booking. Both same-company denials
-- deliberately share the in-scope booking's service and staff.
INSERT INTO public.bookings (id, company_id, location_id, service_id, staff_id, customer_name, scheduled_at, status)
SELECT ('be600000-0000-4000-8000-00000000000' || n)::uuid,
  'be200000-0000-4000-8000-000000000001',
  CASE n WHEN 2 THEN 'be300000-0000-4000-8000-000000000002'::uuid
         WHEN 3 THEN NULL ELSE 'be300000-0000-4000-8000-000000000001'::uuid END,
  'be500000-0000-4000-8000-000000000001', 'be400000-0000-4000-8000-000000000001',
  'Manager lifecycle fixture', (current_date + 4 + make_time(9 + n, 0, 0)) AT TIME ZONE 'UTC',
  'pending'::public.booking_status
FROM generate_series(1, 3) AS n;
INSERT INTO public.bookings (id, company_id, customer_name, scheduled_at, status) VALUES
  ('be600000-0000-4000-8000-000000000004', 'be200000-0000-4000-8000-000000000002',
    'Different company fixture', now() + interval '4 days', 'pending');

-- Exercise location-aware offer/admission parity when PR #59 is installed.
DO $$
BEGIN
  IF to_regclass('public.location_business_hours') IS NOT NULL THEN
    INSERT INTO public.location_business_hours (company_id, location_id, weekday, start_time, end_time)
    SELECT 'be200000-0000-4000-8000-000000000001','be300000-0000-4000-8000-000000000001',
      n, '13:00', '17:00' FROM generate_series(0,6) n;
    INSERT INTO public.location_business_hours (company_id, location_id, weekday, start_time, end_time)
    SELECT 'be200000-0000-4000-8000-000000000001','be300000-0000-4000-8000-000000000002',
      n, '09:00', '12:00' FROM generate_series(0,6) n;
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'be100000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"be110000-0000-4000-8000-000000000003"}', true);

DO $$
DECLARE
  company uuid := 'be200000-0000-4000-8000-000000000001';
  booking uuid := 'be600000-0000-4000-8000-000000000001';
  confirm_op uuid := 'be700000-0000-4000-8000-000000000001';
  move_op uuid := 'be700000-0000-4000-8000-000000000002';
  cancel_op uuid := 'be700000-0000-4000-8000-000000000003';
  denied uuid;
  offered jsonb;
  target timestamptz;
  result record;
  work_id uuid;
BEGIN
  IF public.is_company_member(company, auth.uid())
     OR public.has_permission(auth.uid(), 'bookings.edit', company)
     OR public.has_permission(auth.uid(), 'bookings.cancel', company)
     OR has_function_privilege(current_user, 'public.lock_manager_booking_scope(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Manager obtained generic or internal authorization';
  END IF;

  FOR i IN 2..4 LOOP
    denied := ('be600000-0000-4000-8000-00000000000' || i)::uuid;
    IF public.get_reschedule_offered_slots_for_operator(denied, current_date + 5) IS NOT NULL THEN
      RAISE EXCEPTION 'Out-of-scope slot discovery: %', denied;
    END IF;
    BEGIN
      PERFORM public.transition_booking_for_operator(denied, 1, 'confirmed', gen_random_uuid());
      RAISE EXCEPTION 'Out-of-scope transition: %', denied;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.cancel_booking_for_authorized_operator(denied, 1, gen_random_uuid(), 'Reason');
      RAISE EXCEPTION 'Out-of-scope cancellation: %', denied;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.reschedule_booking_for_operator(denied, 1, now() + interval '5 days', gen_random_uuid());
      RAISE EXCEPTION 'Out-of-scope reschedule: %', denied;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;

  SELECT * INTO result FROM public.transition_booking_for_operator(booking, 1, 'confirmed', confirm_op);
  IF (result.status, result.operation_version) IS DISTINCT FROM ('confirmed'::public.booking_status, 2) THEN
    RAISE EXCEPTION 'Location Manager could not confirm';
  END IF;
  SELECT * INTO result FROM public.transition_booking_for_operator(booking, 1, 'confirmed', confirm_op);
  IF result.operation_version IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Transition replay changed version'; END IF;
  IF public.search_manager_booking_schedule(company, current_date + 4, current_date + 4, 0, NULL, NULL, NULL)
       #>> '{rows,0,operation_version}' IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'Manager schedule did not project the persisted version';
  END IF;

  offered := public.get_reschedule_offered_slots_for_operator(booking, current_date + 5);
  target := (offered #>> '{slots,0}')::timestamptz;
  IF target IS NULL THEN RAISE EXCEPTION 'No authorized offered slot'; END IF;
  IF to_regclass('public.location_business_hours') IS NOT NULL THEN
    IF target::time <> time '13:00' OR EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(offered->'slots') AS slots(start_at)
      WHERE start_at::timestamptz::time < time '13:00'
    ) THEN RAISE EXCEPTION 'Manager offer did not use the recorded booking location'; END IF;
    BEGIN
      PERFORM public.reschedule_booking_for_operator(booking, 2, current_date + 5 + time '10:00', move_op);
      RAISE EXCEPTION 'Manager moved the booking into hours only offered at another branch';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM NOT IN ('slot_not_offered', 'That time is no longer available.') THEN RAISE; END IF;
    END;
  END IF;
  BEGIN
    PERFORM public.reschedule_booking_for_operator(booking, 1, target, move_op);
    RAISE EXCEPTION 'Stale reschedule succeeded';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  BEGIN
    PERFORM public.reschedule_booking_for_operator(booking, 2, target + interval '1 second', move_op);
    RAISE EXCEPTION 'Un-offered time was admitted';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'slot_not_offered' THEN RAISE; END IF;
  END;
  SELECT * INTO result FROM public.reschedule_booking_for_operator(booking, 2, target, move_op);
  IF (result.status, result.operation_version, result.scheduled_at)
       IS DISTINCT FROM ('pending'::public.booking_status, 3, target) THEN
    RAISE EXCEPTION 'Offered reschedule did not persist its outcome';
  END IF;
  SELECT * INTO result FROM public.reschedule_booking_for_operator(booking, 2, target, move_op);
  IF result.operation_version IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'Reschedule replay changed version'; END IF;

  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(booking, 3, cancel_op, '   ');
    RAISE EXCEPTION 'Empty cancellation reason succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(booking, 2, cancel_op, 'Reason');
    RAISE EXCEPTION 'Stale cancellation succeeded';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  SELECT * INTO result FROM public.cancel_booking_for_authorized_operator(booking, 3, cancel_op, ' Provider closed ');
  work_id := result.cancellation_work_id;
  IF (result.status, result.operation_version, result.cancel_reason)
       IS DISTINCT FROM ('cancelled'::public.booking_status, 4, 'Provider closed'::text)
       OR work_id IS NULL THEN
    RAISE EXCEPTION 'Cancellation did not persist its outcome and work';
  END IF;
  SELECT * INTO result FROM public.cancel_booking_for_authorized_operator(booking, 3, cancel_op, ' Provider closed ');
  IF (result.operation_version, result.cancellation_work_id) IS DISTINCT FROM (4, work_id) THEN
    RAISE EXCEPTION 'Cancellation replay did not reuse its durable work';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub', 'be100000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"be110000-0000-4000-8000-000000000004"}', true);
DO $$
DECLARE
  other_branch uuid := 'be600000-0000-4000-8000-000000000002';
  null_branch uuid := 'be600000-0000-4000-8000-000000000003';
  foreign_booking uuid := 'be600000-0000-4000-8000-000000000004';
  target timestamptz;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.transition_booking_for_operator(other_branch, 1, 'confirmed', gen_random_uuid())
    WHERE status = 'confirmed' AND operation_version = 2) THEN
    RAISE EXCEPTION 'Company Manager could not confirm at another company branch';
  END IF;
  target := (public.get_reschedule_offered_slots_for_operator(null_branch, current_date + 5) #>> '{slots,0}')::timestamptz;
  IF target IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.reschedule_booking_for_operator(null_branch, 1, target, gen_random_uuid())
    WHERE scheduled_at = target AND operation_version = 2
  ) THEN
    RAISE EXCEPTION 'Company Manager could not discover and move the NULL-location booking';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cancel_booking_for_authorized_operator(null_branch, 2, gen_random_uuid(), 'Reason')
    WHERE status = 'cancelled' AND cancellation_work_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Company Manager could not cancel the NULL-location booking';
  END IF;
  IF public.get_reschedule_offered_slots_for_operator(foreign_booking, current_date + 5) IS NOT NULL THEN
    RAISE EXCEPTION 'Company Manager discovered foreign slots';
  END IF;
  BEGIN
    PERFORM public.transition_booking_for_operator(foreign_booking, 1, 'confirmed', gen_random_uuid());
    RAISE EXCEPTION 'Company Manager transitioned a foreign booking';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.reschedule_booking_for_operator(foreign_booking, 1, target, gen_random_uuid());
    RAISE EXCEPTION 'Company Manager moved a foreign booking';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(foreign_booking, 1, gen_random_uuid(), 'Reason');
    RAISE EXCEPTION 'Company Manager cancelled a foreign booking';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
DO $$
DECLARE
  booking uuid := 'be600000-0000-4000-8000-000000000001';
  manager uuid := 'be100000-0000-4000-8000-000000000003';
BEGIN
  IF (SELECT jsonb_agg(jsonb_build_array(previous_status, next_status, previous_version, next_version)
      ORDER BY previous_version)
      FROM public.booking_lifecycle_events WHERE booking_id = booking AND actor_id = manager
        AND actor_kind = 'operator' AND company_id = 'be200000-0000-4000-8000-000000000001')
     IS DISTINCT FROM '[["pending","confirmed",1,2],["confirmed","pending",2,3],["pending","cancelled",3,4]]'::jsonb
     OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = booking) <> 3 THEN
    RAISE EXCEPTION 'Incorrect or duplicated booking lifecycle history';
  END IF;
  IF (SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id = booking) <> 1
     OR NOT EXISTS (
       SELECT 1 FROM public.booking_cancellation_work w
       JOIN public.booking_lifecycle_events e ON e.id = w.lifecycle_event_id
       WHERE w.booking_id = booking AND w.requested_by = manager
         AND e.operation_id = w.operation_id AND e.next_status = 'cancelled'
         AND w.cancellation_reason = 'Provider closed'
     ) THEN
    RAISE EXCEPTION 'Incorrect or duplicated cancellation work';
  END IF;
END;
$$;

DELETE FROM public.company_members WHERE user_id = 'be100000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'be100000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"be110000-0000-4000-8000-000000000003"}', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator('be600000-0000-4000-8000-000000000001',
      1, 'confirmed', 'be700000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Removed Manager replayed a former authorized operation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

ROLLBACK;
