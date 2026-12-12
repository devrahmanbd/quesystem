\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '30s';

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  ('b4100000-0000-0000-0000-000000000001', 'manager-inviter@example.invalid', now()),
  ('b4100000-0000-0000-0000-000000000002', 'intended-manager@example.invalid', now()),
  ('b4100000-0000-0000-0000-000000000003', 'unrelated-user@example.invalid', now()),
  ('b4100000-0000-0000-0000-000000000004', 'intended-staff@example.invalid', now());
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b4110000-0000-0000-0000-000000000001', 'b4100000-0000-0000-0000-000000000001'),
  ('b4110000-0000-0000-0000-000000000002', 'b4100000-0000-0000-0000-000000000002'),
  ('b4110000-0000-0000-0000-000000000003', 'b4100000-0000-0000-0000-000000000003'),
  ('b4110000-0000-0000-0000-000000000004', 'b4100000-0000-0000-0000-000000000004');
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published) VALUES
  ('b4200000-0000-0000-0000-000000000001', 'b4100000-0000-0000-0000-000000000001', 'manager-scope-a', 'Inviting company', 'UTC', true),
  ('b4200000-0000-0000-0000-000000000002', 'b4100000-0000-0000-0000-000000000003', 'manager-scope-b', 'Unrelated company', 'UTC', true);
INSERT INTO public.locations (id, company_id, name) VALUES
  ('b4300000-0000-0000-0000-000000000001', 'b4200000-0000-0000-0000-000000000001', 'Assigned branch'),
  ('b4300000-0000-0000-0000-000000000002', 'b4200000-0000-0000-0000-000000000002', 'Unrelated branch'),
  ('b4300000-0000-0000-0000-000000000003', 'b4200000-0000-0000-0000-000000000001', 'Other company branch');
INSERT INTO public.bookings (company_id, location_id, customer_name, scheduled_at, status) VALUES
  ('b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000001', 'Assigned appointment',
    (current_date + 5 + time '10:00') AT TIME ZONE 'UTC', 'pending'),
  ('b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000003', 'Unrelated appointment',
    (current_date + 5 + time '10:00') AT TIME ZONE 'UTC', 'confirmed');
INSERT INTO public.staff_members (id, company_id, location_id, display_name) VALUES
  ('b4400000-0000-0000-0000-000000000001', 'b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000001', 'Assigned professional'),
  ('b4400000-0000-0000-0000-000000000002', 'b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000003', 'Unrelated professional');
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time) VALUES
  ('b4400000-0000-0000-0000-000000000001', 1, '09:00', '17:00'),
  ('b4400000-0000-0000-0000-000000000002', 1, '08:00', '12:00');
INSERT INTO public.services (id, company_id, location_id, name) VALUES
  ('b4500000-0000-0000-0000-000000000001', 'b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000001', 'Assigned service'),
  ('b4500000-0000-0000-0000-000000000002', 'b4200000-0000-0000-0000-000000000001', 'b4300000-0000-0000-0000-000000000003', 'Unrelated service'),
  ('b4500000-0000-0000-0000-000000000003', 'b4200000-0000-0000-0000-000000000001', NULL, 'Shared company service');
INSERT INTO public.invite_tokens (company_id, token_hash, email, role, issued_by, expires_at)
VALUES ('b4200000-0000-0000-0000-000000000001', repeat('d', 64), 'intended-staff@example.invalid',
        'staff', 'b4100000-0000-0000-0000-000000000001', now() + interval '1 day');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b4100000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b4110000-0000-0000-0000-000000000001"}', true);
DO $$
BEGIN
  IF public.issue_manager_invitation('intended-manager@example.invalid', repeat('a', 64),
       'b4300000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Owner issued a manager invitation for a foreign location';
  END IF;
  IF NOT public.issue_manager_invitation('intended-manager@example.invalid', repeat('a', 64),
       'b4300000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Owner could not issue the scoped invitation';
  END IF;
  IF public.issue_manager_invitation('intended-staff@example.invalid', repeat('e', 64), NULL) THEN
    RAISE EXCEPTION 'Manager issuance replaced an existing Staff invitation';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', 'b4100000-0000-0000-0000-000000000003', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b4110000-0000-0000-0000-000000000003"}', true);
  IF public.accept_account_invitation(repeat('a', 64)) THEN
    RAISE EXCEPTION 'An unrelated verified email accepted the invitation';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', 'b4100000-0000-0000-0000-000000000002', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b4110000-0000-0000-0000-000000000002"}', true);
  IF NOT public.accept_account_invitation(repeat('a', 64)) THEN
    RAISE EXCEPTION 'The invited Manager could not accept';
  END IF;
  IF public.accept_account_invitation(repeat('a', 64)) THEN
    RAISE EXCEPTION 'A consumed Manager invitation was accepted twice';
  END IF;
  IF public.issue_manager_invitation('unexpected-invite@example.invalid', repeat('b', 64), NULL) THEN
    RAISE EXCEPTION 'A Manager issued an Owner-only invitation';
  END IF;
  UPDATE public.companies SET name = 'Forbidden change'
    WHERE id = 'b4200000-0000-0000-0000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'Manager updated Owner-only business settings'; END IF;
  IF public.is_company_member('b4200000-0000-0000-0000-000000000001', auth.uid())
     OR public.has_permission(auth.uid(), 'bookings.edit', 'b4200000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Scoped membership conferred generic tenant-wide rights';
  END IF;
  IF (
    SELECT count(*) FROM public.get_my_manager_scope()
    WHERE company_id = 'b4200000-0000-0000-0000-000000000001'
      AND location_id = 'b4300000-0000-0000-0000-000000000001'
      AND scope = 'location'
  ) <> 1 THEN
    RAISE EXCEPTION 'Manager did not receive the recorded scope';
  END IF;

  IF public.get_manager_overview('b4200000-0000-0000-0000-000000000001', current_date + 5)->>'total' IS DISTINCT FROM '1'
     OR public.get_manager_overview('b4200000-0000-0000-0000-000000000001', current_date + 5)#>>'{bookings,0,customer_name}' IS DISTINCT FROM 'Assigned appointment' THEN
    RAISE EXCEPTION 'Manager overview did not constrain rows and totals to the assigned branch';
  END IF;
  BEGIN
    PERFORM public.get_manager_overview('b4200000-0000-0000-0000-000000000002', current_date + 5);
    RAISE EXCEPTION 'Manager selected an unrelated company overview';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF public.list_manager_booking_schedule(
       'b4200000-0000-0000-0000-000000000001', current_date + 3, current_date + 9, 0, NULL
     )->>'total' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'Manager schedule counted an unrelated branch';
  END IF;
  IF public.list_manager_booking_schedule(
       'b4200000-0000-0000-0000-000000000001', current_date + 3, current_date + 9, 0, 'confirmed'
     )->>'total' IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'Status filtering exposed another branch';
  END IF;
  BEGIN
    PERFORM public.list_manager_booking_schedule(
      'b4200000-0000-0000-0000-000000000002', current_date + 3, current_date + 9, 0, NULL);
    RAISE EXCEPTION 'An unrelated company schedule was accessible';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF public.get_manager_directory('b4200000-0000-0000-0000-000000000001')#>>'{team,0,name}' IS DISTINCT FROM 'Assigned professional'
     OR jsonb_array_length(public.get_manager_directory('b4200000-0000-0000-0000-000000000001')->'team') IS DISTINCT FROM 1
     OR jsonb_array_length(public.get_manager_directory('b4200000-0000-0000-0000-000000000001')->'services') IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Manager received unrelated directory records or lost company-wide services';
  END IF;

  IF public.get_manager_customer_bookings('b4200000-0000-0000-0000-000000000001')->>'total' IS DISTINCT FROM '1'
     OR public.get_manager_customer_bookings('b4200000-0000-0000-0000-000000000001')#>>'{rows,0,customer_name}' IS DISTINCT FROM 'Assigned appointment' THEN
    RAISE EXCEPTION 'Manager customer history included the other branch';
  END IF;
  IF public.get_manager_availability_inputs(
       'b4200000-0000-0000-0000-000000000001', 'b4400000-0000-0000-0000-000000000001'
     )#>>'{weekly,0,start}' IS DISTINCT FROM '09:00:00' THEN
    RAISE EXCEPTION 'Manager could not read the assigned professional weekly schedule';
  END IF;
  BEGIN
    PERFORM public.get_manager_availability_inputs(
      'b4200000-0000-0000-0000-000000000001', 'b4400000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'Manager could read an unrelated professional schedule';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF jsonb_array_length(public.get_manager_booking_options('b4200000-0000-0000-0000-000000000001')->'professionals') IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Manager operator form received unrelated professionals';
  END IF;

  DECLARE
    service_id uuid := 'b4500000-0000-0000-0000-000000000001';
    receipt jsonb;
    start_at timestamptz := (current_date + ((8 - extract(dow FROM current_date)::int) % 7 + 7) + time '12:00') AT TIME ZONE 'UTC';
    operation_id uuid := gen_random_uuid();
  BEGIN
    BEGIN
      PERFORM public.admit_booking_for_operator(
        'b4200000-0000-0000-0000-000000000001', service_id,
        'b4400000-0000-0000-0000-000000000002', start_at, 'Wrong branch', NULL, NULL, NULL, 1, '{}', gen_random_uuid());
      RAISE EXCEPTION 'Manager admitted for a professional from another branch';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    receipt := public.admit_booking_for_operator(
      'b4200000-0000-0000-0000-000000000001', service_id,
      'b4400000-0000-0000-0000-000000000001', start_at, 'Manager booking', NULL, NULL, NULL, 1, '{}', operation_id);
    IF receipt->>'id' IS NULL OR receipt IS DISTINCT FROM public.admit_booking_for_operator(
      'b4200000-0000-0000-0000-000000000001', service_id,
      'b4400000-0000-0000-0000-000000000001', start_at, 'Manager booking', NULL, NULL, NULL, 1, '{}', operation_id
    ) THEN RAISE EXCEPTION 'Manager could not admit and replay within assigned scope'; END IF;
    IF public.list_manager_booking_schedule(
      'b4200000-0000-0000-0000-000000000001', start_at::date, start_at::date, 0, NULL
    )#>>'{rows,0,id}' IS DISTINCT FROM receipt->>'id' THEN
      RAISE EXCEPTION 'Manager booking was not recorded in assigned branch';
    END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', 'b4100000-0000-0000-0000-000000000004', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b4110000-0000-0000-0000-000000000004"}', true);
  IF NOT public.accept_account_invitation(repeat('d', 64)) THEN
    RAISE EXCEPTION 'Existing Staff invitation failed';
  END IF;
  IF NOT public.is_company_member('b4200000-0000-0000-0000-000000000001', auth.uid()) THEN
    RAISE EXCEPTION 'Staff lost standard company membership';
  END IF;
END;
$$;

RESET ROLE;
-- I-5 (20261212160000): location deletion is blocked while a manager is
-- scoped to it; silent NULL demotion is no longer possible.
DO $$ BEGIN
  BEGIN
    DELETE FROM public.locations WHERE id = 'b4300000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Deleting a scoped location was not blocked';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b4100000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b4110000-0000-0000-0000-000000000002"}', true);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.get_my_manager_scope()
                 WHERE location_id = 'b4300000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Blocked location deletion changed the Manager scope';
  END IF;
END;
$$;
ROLLBACK;
