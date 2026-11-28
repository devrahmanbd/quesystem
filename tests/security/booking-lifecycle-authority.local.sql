\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '15s';

-- These identities and records exist only inside this transaction. The runner
-- accepts an explicitly local Docker socket and rolls all fixtures back.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('11000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p2-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('11000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p2-owner-b@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('22000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'p2-lifecycle-a', 'P2 lifecycle tenant A', false),
  ('22000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000002', 'p2-lifecycle-b', 'P2 lifecycle tenant B', false);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('11000000-0000-0000-0000-000000000001', 'owner'),
  ('11000000-0000-0000-0000-000000000002', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.bookings (id, company_id, customer_name, customer_email, scheduled_at, status, created_at, updated_at)
VALUES
  ('33000000-0000-0000-0000-000000000001', '22000000-0000-0000-0000-000000000001', 'P2 Tenant A customer', 'p2-a@example.invalid', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000002', '22000000-0000-0000-0000-000000000002', 'P2 Tenant B customer', 'p2-b@example.invalid', now() + interval '1 day', 'pending', now(), now());

-- Lifecycle-transition fixtures (findings 8, 12, 13, 14, 5): a published
-- company with a service, a staff member, and all-day availability, so
-- the authoritative evaluator can pass a reschedule; plus one booking
-- per new path. Times are relative to the transaction's now().
UPDATE public.companies SET is_published = true
WHERE id = '22000000-0000-0000-0000-000000000001';

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity,
  buffer_before_min, buffer_after_min, min_notice_minutes, booking_window_days,
  cancellation_window_hours, allow_self_cancel, allow_self_reschedule,
  is_event, is_active, assignment_mode, assigned_staff_ids)
VALUES
  ('55000000-0000-0000-0000-000000000001', '22000000-0000-0000-0000-000000000001',
   'P2 lifecycle service', 30, 1, 0, 0, 0, 60, 24, true, true, false, true,
   'single', ARRAY[]::uuid[]);

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('66000000-0000-0000-0000-000000000001', '22000000-0000-0000-0000-000000000001', 'P2 Staff');

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '66000000-0000-0000-0000-000000000001', w, '00:00', '23:59'
FROM generate_series(0, 6) AS w;

INSERT INTO public.bookings (id, company_id, service_id, staff_id, customer_name, customer_email, management_token, scheduled_at, confirm_deadline, status, created_at, updated_at)
VALUES
  ('33000000-0000-0000-0000-000000000003', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Token Confirm', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000003', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000004', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Release', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000004', now() + interval '2 days', now() - interval '1 hour', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000005', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 No Show', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000005', now() - interval '3 hours', NULL, 'confirmed', now(), now()),
  ('33000000-0000-0000-0000-000000000006', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Operator Reschedule', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000006', now() + interval '2 days', now() + interval '1 day', 'confirmed', now(), now()),
  ('33000000-0000-0000-0000-000000000007', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Token Reschedule', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000007', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000008', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Email Cancel', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000008', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000009', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Token Cancel', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000009', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000010', '22000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000001', 'P2 Operator No Show', 'p2-a@example.invalid', '77000000-0000-0000-0000-000000000010', now() + interval '2 days', now() + interval '1 day', 'confirmed', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);

-- Owner A may perform exactly one valid lifecycle command for their tenant.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );

  IF transition_row.status <> 'confirmed' OR transition_row.operation_version <> 2 THEN
    RAISE EXCEPTION 'valid owner transition did not advance booking state/version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 1 THEN
    RAISE EXCEPTION 'valid owner transition did not create exactly one audit event';
  END IF;
END $$;

-- A double submit reuses the same operation without creating another event.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );
  IF transition_row.status <> 'confirmed' OR transition_row.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 1 THEN
    RAISE EXCEPTION 'same operation was not safely idempotent';
  END IF;
END $$;

-- The earlier version cannot overwrite the state after a successful command.
-- (WS15: the domain conflict is SQLSTATE PT409, not serialization_failure --
-- PostgREST retries 40001 indefinitely; see postgrest-conflict-codes.local.sql.)
DO $$
DECLARE v_state text;
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'completed', '44000000-0000-0000-0000-000000000002'
  );
  RAISE EXCEPTION 'stale lifecycle version unexpectedly succeeded';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
  IF v_state <> 'PT409' THEN RAISE; END IF;
END $$;

-- A valid completed transition advances version and writes its audit row.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 2, 'completed', '44000000-0000-0000-0000-000000000004'
  );
  IF transition_row.status <> 'completed' OR transition_row.operation_version <> 3 THEN
    RAISE EXCEPTION 'valid owner complete did not advance booking state/version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 2 THEN
    RAISE EXCEPTION 'valid owner complete did not create a second audit event';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = transition_row.id
      AND previous_status = 'confirmed' AND next_status = 'completed'
      AND previous_version = 2 AND next_version = 3
      AND actor_id = '11000000-0000-0000-0000-000000000001' AND actor_kind = 'operator'
  ) THEN
    RAISE EXCEPTION 'complete audit event does not carry the operator actor';
  END IF;
END $$;

-- A valid no-show transition advances version and writes its audit row.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000010', 1, 'no_show', '44000000-0000-0000-0000-000000000005'
  );
  IF transition_row.status <> 'no_show' OR transition_row.operation_version <> 2 THEN
    RAISE EXCEPTION 'valid owner no-show did not advance booking state/version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 1 THEN
    RAISE EXCEPTION 'valid owner no-show did not create exactly one audit event';
  END IF;
END $$;

-- Operator reschedule moves the booking, demotes confirmed -> pending,
-- recomputes the confirm deadline from the new time, and audits the move.
DO $$
DECLARE
  rescheduled record;
  new_start timestamptz := date_trunc('day', now()) + interval '3 days 10 hours';
BEGIN
  SELECT * INTO rescheduled
  FROM public.reschedule_booking_for_operator(
    '33000000-0000-0000-0000-000000000006', 1, new_start, '44000000-0000-0000-0000-000000000006'
  );
  IF rescheduled.status <> 'pending' OR rescheduled.operation_version <> 2 THEN
    RAISE EXCEPTION 'operator reschedule did not demote to pending at version 2';
  END IF;
  IF rescheduled.scheduled_at <> new_start THEN
    RAISE EXCEPTION 'operator reschedule did not move the booking';
  END IF;
  IF rescheduled.confirm_deadline <> new_start - interval '24 hours' THEN
    RAISE EXCEPTION 'operator reschedule did not recompute the confirm deadline';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = rescheduled.id
      AND previous_status = 'confirmed' AND next_status = 'pending'
      AND previous_version = 1 AND next_version = 2
      AND actor_id = '11000000-0000-0000-0000-000000000001' AND actor_kind = 'operator'
  ) THEN
    RAISE EXCEPTION 'operator reschedule did not write its audit event';
  END IF;
END $$;

-- A stale version cannot reschedule after the move.
DO $$
DECLARE
  new_start timestamptz := date_trunc('day', now()) + interval '3 days 10 hours';
  v_state text;
BEGIN
  PERFORM public.reschedule_booking_for_operator(
    '33000000-0000-0000-0000-000000000006', 1, new_start, '44000000-0000-0000-0000-000000000007'
  );
  RAISE EXCEPTION 'stale operator reschedule unexpectedly succeeded';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
  IF v_state <> 'PT409' THEN RAISE; END IF;
END $$;

-- Replaying the same operator reschedule operation returns the moved row
-- without a second version bump or a second audit event.
DO $$
DECLARE
  rescheduled record;
  new_start timestamptz := date_trunc('day', now()) + interval '3 days 10 hours';
BEGIN
  SELECT * INTO rescheduled
  FROM public.reschedule_booking_for_operator(
    '33000000-0000-0000-0000-000000000006', 1, new_start, '44000000-0000-0000-0000-000000000006'
  );
  IF rescheduled.status <> 'pending' OR rescheduled.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = rescheduled.id) <> 1 THEN
    RAISE EXCEPTION 'operator reschedule replay was not safely idempotent';
  END IF;
END $$;

-- Token confirm moves pending -> confirmed and writes a customer_token
-- audit row with no actor. Replaying it is idempotent, no second event.
DO $$
DECLARE result jsonb;
BEGIN
  SELECT public.confirm_booking_by_management_token('77000000-0000-0000-0000-000000000003') INTO result;
  IF NOT (result->>'ok')::boolean OR (result->>'already_confirmed')::boolean THEN
    RAISE EXCEPTION 'token confirm did not confirm the booking';
  END IF;
  IF (SELECT status FROM public.bookings WHERE id = '33000000-0000-0000-0000-000000000003') <> 'confirmed' THEN
    RAISE EXCEPTION 'token confirm did not change the booking status';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000003'
      AND previous_status = 'pending' AND next_status = 'confirmed'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'customer_token'
  ) THEN
    RAISE EXCEPTION 'token confirm did not write its audit event';
  END IF;
  SELECT public.confirm_booking_by_management_token('77000000-0000-0000-0000-000000000003') INTO result;
  IF NOT (result->>'already_confirmed')::boolean THEN
    RAISE EXCEPTION 'token confirm replay did not report already_confirmed';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '33000000-0000-0000-0000-000000000003') <> 1 THEN
    RAISE EXCEPTION 'token confirm replay wrote a second audit event';
  END IF;
END $$;

-- Token cancel writes a customer_token audit row with no actor.
DO $$
DECLARE result jsonb;
BEGIN
  SELECT public.cancel_booking_by_management_token('77000000-0000-0000-0000-000000000009', 'changed plans') INTO result;
  IF NOT (result->>'ok')::boolean THEN
    RAISE EXCEPTION 'token cancel did not cancel the booking';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000009'
      AND previous_status = 'pending' AND next_status = 'cancelled'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'customer_token'
  ) THEN
    RAISE EXCEPTION 'token cancel did not write its audit event';
  END IF;
END $$;

-- Email cancel writes a customer_email audit row with no actor.
DO $$
DECLARE result jsonb;
BEGIN
  SELECT public.cancel_booking_by_customer(
    '33000000-0000-0000-0000-000000000008', 'p2-a@example.invalid', 'changed plans'
  ) INTO result;
  IF NOT (result->>'ok')::boolean THEN
    RAISE EXCEPTION 'email cancel did not cancel the booking';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000008'
      AND previous_status = 'pending' AND next_status = 'cancelled'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'customer_email'
  ) THEN
    RAISE EXCEPTION 'email cancel did not write its audit event';
  END IF;
END $$;

-- Token reschedule moves the booking, recomputes the deadline from the
-- new time, and writes a customer_token audit row. The evaluator (staff
-- hours, time-off, holidays, caps) and quota were re-checked inside.
DO $$
DECLARE
  result jsonb;
  new_start timestamptz := date_trunc('day', now()) + interval '3 days 11 hours';
BEGIN
  SELECT public.reschedule_booking_by_management_token(
    '77000000-0000-0000-0000-000000000007', new_start
  ) INTO result;
  IF NOT (result->>'ok')::boolean THEN
    RAISE EXCEPTION 'token reschedule did not move the booking';
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = '33000000-0000-0000-0000-000000000007') <> new_start THEN
    RAISE EXCEPTION 'token reschedule did not move the booking time';
  END IF;
  IF (SELECT confirm_deadline FROM public.bookings WHERE id = '33000000-0000-0000-0000-000000000007') <> new_start - interval '24 hours' THEN
    RAISE EXCEPTION 'token reschedule did not recompute the confirm deadline';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000007'
      AND previous_status = 'pending' AND next_status = 'pending'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'customer_token'
  ) THEN
    RAISE EXCEPTION 'token reschedule did not write its audit event';
  END IF;
END $$;

-- Direct client table mutation is denied even for the owner.
DO $$
BEGIN
  UPDATE public.bookings SET status = 'cancelled' WHERE id = '33000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'direct booking update unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Owner A has the same global owner role as B, but must never transition B's
-- booking. This assertion protects against a global role grant becoming a
-- cross-tenant function bypass.
DO $$
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000002', 1, 'confirmed', '44000000-0000-0000-0000-000000000003'
  );
  RAISE EXCEPTION 'cross-tenant lifecycle transition unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000002', true);

-- A different tenant cannot turn owner A's operation UUID into a read path or
-- reuse it on its own booking; the command returns a conflict before mutation.
DO $$
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000002', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );
  RAISE EXCEPTION 'foreign operation identifier unexpectedly succeeded';
EXCEPTION WHEN unique_violation THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE company_id = '22000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'tenant B can read tenant A lifecycle audit records';
  END IF;
END $$;

-- A different tenant cannot reschedule owner A's booking either.
DO $$
DECLARE
  new_start timestamptz := date_trunc('day', now()) + interval '3 days 10 hours';
BEGIN
  PERFORM public.reschedule_booking_for_operator(
    '33000000-0000-0000-0000-000000000006', 2, new_start, '44000000-0000-0000-0000-000000000008'
  );
  RAISE EXCEPTION 'cross-tenant operator reschedule unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;

-- System release writes a system audit row with no actor.
DO $$
DECLARE result jsonb;
BEGIN
  SELECT public.release_unconfirmed_booking('33000000-0000-0000-0000-000000000004') INTO result;
  IF NOT (result->>'released')::boolean THEN
    RAISE EXCEPTION 'system release did not release the booking';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000004'
      AND previous_status = 'pending' AND next_status = 'cancelled'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'system'
  ) THEN
    RAISE EXCEPTION 'system release did not write its audit event';
  END IF;
END $$;

-- System no-show marks a confirmed booking whose end passed the grace,
-- writes a system audit row, and replays as marked:false.
DO $$
DECLARE result jsonb;
BEGIN
  SELECT public.mark_booking_no_show_system('33000000-0000-0000-0000-000000000005') INTO result;
  IF NOT (result->>'marked')::boolean THEN
    RAISE EXCEPTION 'system no-show did not mark the booking';
  END IF;
  IF (SELECT status FROM public.bookings WHERE id = '33000000-0000-0000-0000-000000000005') <> 'no_show' THEN
    RAISE EXCEPTION 'system no-show did not change the booking status';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = '33000000-0000-0000-0000-000000000005'
      AND previous_status = 'confirmed' AND next_status = 'no_show'
      AND previous_version = 1 AND next_version = 2
      AND actor_id IS NULL AND actor_kind = 'system'
  ) THEN
    RAISE EXCEPTION 'system no-show did not write its audit event';
  END IF;
  SELECT public.mark_booking_no_show_system('33000000-0000-0000-0000-000000000005') INTO result;
  IF (result->>'marked')::boolean THEN
    RAISE EXCEPTION 'system no-show replay marked the booking again';
  END IF;
END $$;

ROLLBACK;

SELECT 'P2_LOCAL_BOOKING_LIFECYCLE_AUTHORITY_OK' AS result;
