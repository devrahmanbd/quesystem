\set ON_ERROR_STOP on

-- Disposable-only Phase 4 database authority evidence. The runner sets an
-- explicit session marker and accepts a loopback-only P4_LOCAL_DATABASE_URL.
-- Never run this fixture against production, shared staging, or real customers.
BEGIN;
SET LOCAL statement_timeout = '15s';
SELECT set_config('app.security_test_target', :'p4_target_marker', true);

DO $$
BEGIN
  IF current_setting('app.security_test_target', true) IS DISTINCT FROM 'p4-disposable' THEN
    RAISE EXCEPTION 'refusing Phase 4 security fixture without p4-disposable target marker';
  END IF;
END;
$$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('51000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p4-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('51000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p4-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('51000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p4-staff-a@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', 'p4-cancel-a', 'P4 cancellation tenant A', false),
  ('52000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000002', 'p4-cancel-b', 'P4 cancellation tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000003', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('51000000-0000-0000-0000-000000000001', 'owner'),
  ('51000000-0000-0000-0000-000000000002', 'owner'),
  ('51000000-0000-0000-0000-000000000003', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.bookings (id, company_id, customer_name, customer_email, scheduled_at, status, created_at, updated_at)
VALUES
  ('53000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 'P4 pending customer', 'p4-pending@example.invalid', now() + interval '1 day', 'pending', now(), now()),
  ('53000000-0000-0000-0000-000000000002', '52000000-0000-0000-0000-000000000001', 'P4 confirmed customer', 'p4-confirmed@example.invalid', now() + interval '1 day', 'confirmed', now(), now()),
  ('53000000-0000-0000-0000-000000000003', '52000000-0000-0000-0000-000000000001', 'P4 stale customer', 'p4-stale@example.invalid', now() + interval '1 day', 'pending', now(), now()),
  ('53000000-0000-0000-0000-000000000004', '52000000-0000-0000-0000-000000000002', 'P4 foreign customer', 'p4-foreign@example.invalid', now() + interval '1 day', 'pending', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000001', true);

-- An authorized owner can cancel a pending booking. The state/version, immutable
-- event, and durable handling record are exact and side effects stay disabled.
DO $$
DECLARE cancellation_row record;
BEGIN
  SELECT * INTO cancellation_row
  FROM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000001', 1, '54000000-0000-0000-0000-000000000001', 'Customer requested cancellation'
  );

  IF cancellation_row.status <> 'cancelled' OR cancellation_row.operation_version <> 2
    OR cancellation_row.cancellation_work_status <> 'skipped' THEN
    RAISE EXCEPTION 'pending owner cancellation did not return the expected state, version, and skipped work record';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events
      WHERE booking_id = cancellation_row.id
        AND previous_status = 'pending'::public.booking_status
        AND next_status = 'cancelled'::public.booking_status
        AND previous_version = 1
        AND next_version = 2) <> 1 THEN
    RAISE EXCEPTION 'pending owner cancellation did not create the exact lifecycle event';
  END IF;
  IF (SELECT count(*) FROM public.booking_cancellation_work
      WHERE id = cancellation_row.cancellation_work_id
        AND booking_id = cancellation_row.id
        AND status = 'skipped'
        AND skip_reason = 'delivery_disabled') <> 1 THEN
    RAISE EXCEPTION 'pending owner cancellation did not create an exact delivery-disabled work record';
  END IF;
END;
$$;

-- The same actor and booking can replay an ambiguous double-submit safely only
-- when the operation UUID is reused; no second event or work row is created.
DO $$
DECLARE replay_row record;
BEGIN
  SELECT * INTO replay_row
  FROM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000001', 1, '54000000-0000-0000-0000-000000000001', 'Customer requested cancellation'
  );
  IF replay_row.status <> 'cancelled' OR replay_row.operation_version <> 2
    OR replay_row.cancellation_work_status <> 'skipped'
    OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = replay_row.id) <> 1
    OR (SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id = replay_row.id) <> 1 THEN
    RAISE EXCEPTION 'same cancellation operation was not safely idempotent';
  END IF;
END;
$$;

-- Confirmed bookings are independently cancellable through the same dedicated
-- authority path and preserve their actual prior state in the audit event.
DO $$
DECLARE cancellation_row record;
BEGIN
  SELECT * INTO cancellation_row
  FROM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000002', 1, '54000000-0000-0000-0000-000000000002', 'Operator cannot fulfil the appointment'
  );
  IF cancellation_row.status <> 'cancelled' OR cancellation_row.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_lifecycle_events
        WHERE booking_id = cancellation_row.id
          AND previous_status = 'confirmed'::public.booking_status
          AND next_status = 'cancelled'::public.booking_status
          AND previous_version = 1
          AND next_version = 2) <> 1 THEN
    RAISE EXCEPTION 'confirmed owner cancellation did not preserve the expected lifecycle event';
  END IF;
END;
$$;

-- Move a third booking through the generic non-cancellation command, then prove
-- an older cancellation version cannot overwrite it.
SELECT * FROM public.transition_booking_for_operator(
  '53000000-0000-0000-0000-000000000003', 1, 'confirmed', '54000000-0000-0000-0000-000000000003'
);
DO $$
DECLARE v_state text;
BEGIN
  PERFORM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000003', 1, '54000000-0000-0000-0000-000000000004', 'Stale cancellation attempt'
  );
  RAISE EXCEPTION 'stale cancellation version unexpectedly succeeded';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
  IF v_state <> 'PT409' THEN RAISE; END IF;
END;
$$;

-- A terminal booking cannot be cancelled again even with its new version.
DO $$
BEGIN
  PERFORM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000001', 2, '54000000-0000-0000-0000-000000000005', 'Second cancellation attempt'
  );
  RAISE EXCEPTION 'terminal cancellation unexpectedly succeeded';
EXCEPTION WHEN invalid_parameter_value THEN NULL;
END;
$$;

-- Direct authenticated table updates or deletes cannot bypass the RPC.
DO $$
BEGIN
  UPDATE public.bookings SET status = 'cancelled' WHERE id = '53000000-0000-0000-0000-000000000003';
  RAISE EXCEPTION 'direct booking update unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;
DO $$
BEGIN
  DELETE FROM public.bookings WHERE id = '53000000-0000-0000-0000-000000000003';
  RAISE EXCEPTION 'direct booking delete unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

-- The owner of tenant A has the same global role as tenant B, yet must not
-- cancel tenant B's booking.
DO $$
BEGIN
  PERFORM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000004', 1, '54000000-0000-0000-0000-000000000006', 'Cross-tenant cancellation attempt'
  );
  RAISE EXCEPTION 'cross-tenant cancellation unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000003', true);

-- A real tenant member with the built-in staff role has no cancellation grant;
-- company membership alone is not an authorization bypass.
DO $$
BEGIN
  PERFORM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000003', 2, '54000000-0000-0000-0000-000000000007', 'Unauthorized staff cancellation attempt'
  );
  RAISE EXCEPTION 'staff without bookings.cancel unexpectedly cancelled a booking';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000002', true);

-- A foreign actor cannot turn owner A's operation UUID into a read path or use
-- it for its own booking. The unique operation identity fails before mutation.
DO $$
BEGIN
  PERFORM public.cancel_booking_for_authorized_operator(
    '53000000-0000-0000-0000-000000000004', 1, '54000000-0000-0000-0000-000000000001', 'Foreign operation collision'
  );
  RAISE EXCEPTION 'foreign cancellation operation identifier unexpectedly succeeded';
EXCEPTION WHEN unique_violation THEN NULL;
END;
$$;

-- Tenant B cannot read tenant A's cancellation audit or handling record,
-- including the operational reason stored in the restricted work table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE company_id = '52000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'tenant B can read tenant A lifecycle cancellation audit records';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.booking_cancellation_work
    WHERE company_id = '52000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'tenant B can read tenant A cancellation handling records';
  END IF;
END;
$$;

RESET ROLE;
ROLLBACK;

SELECT 'P4_LOCAL_BOOKING_CANCELLATION_AUTHORITY_OK' AS result;
