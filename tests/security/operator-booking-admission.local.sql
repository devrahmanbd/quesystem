\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '30s';

INSERT INTO auth.users (id, email)
VALUES ('b3100000-0000-0000-0000-000000000001', 'operator-owner@example.invalid'),
       ('b3100000-0000-0000-0000-000000000002', 'operator-outsider@example.invalid'),
       ('b3100000-0000-0000-0000-000000000003', 'operator-staff@example.invalid');
INSERT INTO auth.sessions (id, user_id)
VALUES ('b3110000-0000-0000-0000-000000000001', 'b3100000-0000-0000-0000-000000000001'),
       ('b3110000-0000-0000-0000-000000000002', 'b3100000-0000-0000-0000-000000000002'),
       ('b3110000-0000-0000-0000-000000000003', 'b3100000-0000-0000-0000-000000000003');

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES ('b3200000-0000-0000-0000-000000000001', 'b3100000-0000-0000-0000-000000000001',
        'operator-admission-tenant', 'Operator admission tenant', 'UTC', true);
INSERT INTO public.staff_members (id, company_id, user_id, display_name)
VALUES ('b3300000-0000-0000-0000-000000000001', 'b3200000-0000-0000-0000-000000000001',
        'b3100000-0000-0000-0000-000000000001', 'Bookable owner'),
       ('b3300000-0000-0000-0000-000000000003', 'b3200000-0000-0000-0000-000000000001',
        'b3100000-0000-0000-0000-000000000003', 'Bookable staff');
INSERT INTO public.user_roles (user_id, role)
VALUES ('b3100000-0000-0000-0000-000000000003', 'staff') ON CONFLICT DO NOTHING;
INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('b3200000-0000-0000-0000-000000000001', 'b3100000-0000-0000-0000-000000000003', 'staff');
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT st.id, weekday, '09:00'::time, '17:00'::time
FROM public.staff_members st CROSS JOIN generate_series(0, 6) weekday
WHERE st.company_id = 'b3200000-0000-0000-0000-000000000001';
INSERT INTO public.services (id, company_id, name, duration_minutes, assignment_mode, booking_questions)
VALUES ('b3400000-0000-0000-0000-000000000001', 'b3200000-0000-0000-0000-000000000001',
        'Consultation', 30, 'single',
        '[{"key":"topic","label":"Topic","required":true},{"id":"details","label":"Details","required":true,"visibleIf":{"questionId":"topic","equals":"Other"}}]');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b3100000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b3110000-0000-0000-0000-000000000001"}', true);

DO $$
DECLARE
  company_id uuid := 'b3200000-0000-0000-0000-000000000001';
  service_id uuid := 'b3400000-0000-0000-0000-000000000001';
  staff_id uuid := 'b3300000-0000-0000-0000-000000000001';
  operation_id uuid := 'b3500000-0000-0000-0000-000000000001';
  offered_at timestamptz := (current_date + 5 + time '10:00') AT TIME ZONE 'UTC';
  receipt jsonb;
BEGIN
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at,
      'Customer', NULL, NULL, NULL, 1, '{"topic":"Other"}', operation_id);
    RAISE EXCEPTION 'A visible required booking question was not enforced';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'operator_booking_required_questions' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id,
      offered_at + interval '2 minutes', 'Customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', operation_id);
    RAISE EXCEPTION 'An unoffered instant was admitted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN
    IF SQLERRM <> 'operator_booking_slot_conflict' THEN RAISE; END IF;
  END;
  receipt := public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at,
    'Customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', operation_id);
  IF receipt->>'id' IS NULL OR receipt IS DISTINCT FROM public.admit_booking_for_operator(
    company_id, service_id, staff_id, offered_at,
    'Customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', operation_id
  ) THEN
    RAISE EXCEPTION 'Admission did not replay the same booking';
  END IF;
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at,
      'Different customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', operation_id);
    RAISE EXCEPTION 'The same operation id admitted a different request';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN
    IF SQLERRM <> 'operator_booking_operation_conflict' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at,
      'Different customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', gen_random_uuid());
    RAISE EXCEPTION 'A second booking took an occupied slot';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN
    IF SQLERRM <> 'operator_booking_slot_conflict' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', 'b3100000-0000-0000-0000-000000000003', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b3110000-0000-0000-0000-000000000003"}', true);
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at + interval '2 hours',
      'Staff customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', gen_random_uuid());
    RAISE EXCEPTION 'Staff admitted a booking for an unrelated professional';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  receipt := public.admit_booking_for_operator(
    company_id, service_id, 'b3300000-0000-0000-0000-000000000003', offered_at,
    'Staff customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', gen_random_uuid());
  IF receipt->>'id' IS NULL THEN RAISE EXCEPTION 'Staff could not book their own offered slot'; END IF;

  PERFORM set_config('request.jwt.claim.sub', 'b3100000-0000-0000-0000-000000000002', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b3110000-0000-0000-0000-000000000002"}', true);
  BEGIN
    PERFORM public.admit_booking_for_operator(company_id, service_id, staff_id, offered_at,
      'Customer', NULL, NULL, NULL, 1, '{"topic":"Consultation"}', operation_id);
    RAISE EXCEPTION 'An unrelated authenticated identity could admit a booking';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
DO $$
BEGIN
  IF (
    SELECT count(*) FROM public.audit_log
    WHERE action = 'booking.operator_admission'
      AND actor_id = 'b3100000-0000-0000-0000-000000000001'
      AND metadata->'created' = 'true'::jsonb
  ) <> 1 THEN
    RAISE EXCEPTION 'Admission replay must retain one creation receipt';
  END IF;
  IF (
    SELECT count(*) FROM public.bookings
    WHERE company_id = 'b3200000-0000-0000-0000-000000000001'
      AND staff_id = 'b3300000-0000-0000-0000-000000000001'
      AND question_answers = '{"topic":"Consultation"}'
      AND status = 'pending' AND confirm_deadline IS NOT NULL
  ) <> 1 THEN
    RAISE EXCEPTION 'The booking and its question answers were not persisted';
  END IF;
END;
$$;

ROLLBACK;
