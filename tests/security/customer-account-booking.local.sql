\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '20s';

INSERT INTO auth.users (id, email) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'account-owner-a@example.invalid'),
  ('b1000000-0000-4000-8000-000000000002', 'account-owner-b@example.invalid'),
  ('b1000000-0000-4000-8000-000000000003', 'linked-a@example.invalid'),
  ('b1000000-0000-4000-8000-000000000004', 'linked-b@example.invalid'),
  ('b1000000-0000-4000-8000-000000000005', 'unlinked@example.invalid');

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published) VALUES
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001',
    'account-test-a', 'Account test A', 'Asia/Dhaka', true),
  ('b2000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002',
    'account-test-b', 'Account test B', 'UTC', true);

INSERT INTO public.customer_accounts (id, company_id, user_id, email) VALUES
  ('b3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001',
    'b1000000-0000-4000-8000-000000000003', 'linked-a@example.invalid'),
  ('b3000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001',
    'b1000000-0000-4000-8000-000000000004', 'linked-b@example.invalid'),
  ('b3000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000002',
    'b1000000-0000-4000-8000-000000000003', 'linked-a@example.invalid');

INSERT INTO public.staff_members (id, company_id, display_name) VALUES
  ('b4000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'Primary assignee'),
  ('b4000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 'Second assignee');

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT sm.id, weekday, '09:00', '18:00'
FROM public.staff_members sm CROSS JOIN generate_series(0, 6) weekday
WHERE sm.company_id = 'b2000000-0000-4000-8000-000000000001';

INSERT INTO public.services (
  id, company_id, name, duration_minutes, assignment_mode, assigned_staff_ids,
  capacity, min_notice_minutes, cancellation_window_hours, allow_self_cancel, allow_self_reschedule
) VALUES (
  'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001',
  'Collective test service', 30, 'collective',
  ARRAY['b4000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000002']::uuid[],
  1, 0, 24, true, true
);

INSERT INTO public.bookings (
  id, company_id, customer_account_id, customer_name, customer_email, status, scheduled_at
) VALUES
  ('b6000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001',
    'b3000000-0000-4000-8000-000000000002', 'Other customer', 'linked-b@example.invalid', 'pending', now() + interval '5 days'),
  ('b6000000-0000-4000-8000-000000000003', 'b2000000-0000-4000-8000-000000000002',
    'b3000000-0000-4000-8000-000000000003', 'Same account other tenant', 'linked-a@example.invalid', 'pending', now() + interval '5 days'),
  ('b6000000-0000-4000-8000-000000000004', 'b2000000-0000-4000-8000-000000000001',
    NULL, 'Unlinked legacy booking', 'unlinked@example.invalid', 'pending', now() + interval '5 days');

INSERT INTO public.bookings (
  id, company_id, service_id, staff_id, assigned_staff_ids, customer_account_id,
  customer_name, customer_email, status, scheduled_at, confirm_deadline
)
SELECT seed.id, s.company_id, s.id, s.assigned_staff_ids[1], s.assigned_staff_ids,
       'b3000000-0000-4000-8000-000000000001', 'Linked customer', 'linked-a@example.invalid',
       status::public.booking_status,
       (((now() AT TIME ZONE 'Asia/Dhaka')::date + days) + time '10:00') AT TIME ZONE 'Asia/Dhaka',
       now() + make_interval(hours => deadline)
FROM public.services s CROSS JOIN (VALUES
  ('b6000000-0000-4000-8000-000000000001'::uuid, 'pending', 5, 24),
  ('b6000000-0000-4000-8000-000000000005'::uuid, 'pending', 7, -1),
  ('b6000000-0000-4000-8000-000000000006'::uuid, 'completed', 9, 24),
  ('b6000000-0000-4000-8000-000000000007'::uuid, 'confirmed', 0, 24)
) seed(id, status, days, deadline)
WHERE s.id = 'b5000000-0000-4000-8000-000000000001';

-- The second assignee's all-day absence removes the slot from the offered set.
INSERT INTO public.staff_time_off (staff_id, starts_at, ends_at)
SELECT 'b4000000-0000-4000-8000-000000000002',
       (((now() AT TIME ZONE 'Asia/Dhaka')::date + 5) + time '09:00') AT TIME ZONE 'Asia/Dhaka',
       (((now() AT TIME ZONE 'Asia/Dhaka')::date + 5) + time '09:30') AT TIME ZONE 'Asia/Dhaka';

SET LOCAL ROLE anon;
DO $$
BEGIN
  PERFORM public.list_customer_account_bookings('account-test-a', 0);
  RAISE EXCEPTION 'Anonymous account history succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claims', '{"email":"unlinked@example.invalid"}', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.list_customer_account_bookings('account-test-a', 0))
    OR EXISTS (SELECT 1 FROM public.bookings WHERE id = 'b6000000-0000-4000-8000-000000000004')
  THEN RAISE EXCEPTION 'Unlinked customer retained email-based access'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"email":"linked-a@example.invalid"}', true);
DO $$
DECLARE
  slug text := 'account-test-a';
  booking uuid := 'b6000000-0000-4000-8000-000000000001';
  denied uuid;
  snapshot jsonb;
  next_start timestamptz;
  appointment_day date := (now() AT TIME ZONE 'Asia/Dhaka')::date + 5;
  blocked_start timestamptz := (appointment_day + time '09:00') AT TIME ZONE 'Asia/Dhaka';
BEGIN
  SELECT row INTO STRICT snapshot FROM public.list_customer_account_bookings(slug, 0) row
  WHERE row->>'id' = booking::text;
  IF snapshot->'actions' <> '["confirm","reschedule","cancel"]'
    OR snapshot->'staffNames' <> '["Primary assignee","Second assignee"]'
    OR snapshot - ARRAY['id','serviceName','staffNames','scheduledAt','status','version',
                         'confirmDeadline','timezone','actions','lateCancellation'] <> '{}'::jsonb
  THEN RAISE EXCEPTION 'Unexpected customer projection %', snapshot; END IF;

  FOREACH denied IN ARRAY ARRAY[
    'b6000000-0000-4000-8000-000000000002'::uuid, -- customer in the same tenant
    'b6000000-0000-4000-8000-000000000003'::uuid  -- own account in a different tenant
  ] LOOP
    BEGIN
      PERFORM public.change_customer_account_booking(slug, denied, 1, 'confirm');
      RAISE EXCEPTION 'Foreign booking mutation succeeded';
    EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL;
    END;
    BEGIN
      PERFORM public.get_customer_account_reschedule_slots(slug, denied, 1, appointment_day);
      RAISE EXCEPTION 'Foreign booking availability succeeded';
    EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL;
    END;
  END LOOP;

  BEGIN
    PERFORM public.change_customer_account_booking(slug, 'b6000000-0000-4000-8000-000000000005', 1, 'confirm');
    RAISE EXCEPTION 'Expired booking confirmed';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
  END;
  BEGIN
    PERFORM public.change_customer_account_booking(slug, 'b6000000-0000-4000-8000-000000000006', 1, 'cancel', NULL, 'Policy test');
    RAISE EXCEPTION 'Completed booking cancelled';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
  END;
  BEGIN
    PERFORM public.change_customer_account_booking(slug, 'b6000000-0000-4000-8000-000000000007', 1, 'cancel', NULL, 'Policy test');
    RAISE EXCEPTION 'Cutoff bypassed';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
  END;

  -- The compatibility RPC must reject the same terminal booking with
  -- an otherwise valid version and future start.
  BEGIN
    PERFORM public.reschedule_booking_for_session_customer(
      'b6000000-0000-4000-8000-000000000006', 1,
      (appointment_day + time '10:15') AT TIME ZONE 'Asia/Dhaka'
    );
    RAISE EXCEPTION 'Terminal booking accepted';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'Booking cannot be rescheduled.' THEN RAISE; END IF;
  END;

  PERFORM public.confirm_booking_for_session_customer(
    'b6000000-0000-4000-8000-000000000007', 1
  );

  snapshot := public.change_customer_account_booking(slug, booking, 1, 'confirm');
  IF snapshot->>'status' <> 'confirmed' OR (snapshot->>'version')::int <> 2 THEN
    RAISE EXCEPTION 'Confirmation did not persist %', snapshot;
  END IF;

  BEGIN
    PERFORM public.change_customer_account_booking(slug, booking, 1, 'confirm');
    RAISE EXCEPTION 'Stale confirmation succeeded';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;

  IF EXISTS (
    SELECT 1 FROM public.get_customer_account_reschedule_slots(slug, booking, 2, appointment_day)
    WHERE start_at IN (blocked_start, (snapshot->>'scheduledAt')::timestamptz)
  ) THEN RAISE EXCEPTION 'Picker offered a blocked time or the current start'; END IF;

  BEGIN
    PERFORM public.change_customer_account_booking(slug, booking, 2, 'reschedule', blocked_start);
    RAISE EXCEPTION 'Mutation accepted a blocked time';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  SELECT start_at INTO STRICT next_start
  FROM public.get_customer_account_reschedule_slots(slug, booking, 2, appointment_day)
  WHERE start_at = (appointment_day + time '10:15') AT TIME ZONE 'Asia/Dhaka';
  snapshot := public.change_customer_account_booking(slug, booking, 2, 'reschedule', next_start);
  IF snapshot->>'status' <> 'pending' OR (snapshot->>'version')::int <> 3
    OR (snapshot->>'scheduledAt')::timestamptz <> next_start
    OR (snapshot->>'confirmDeadline')::timestamptz <> next_start - interval '24 hours'
  THEN RAISE EXCEPTION 'Reschedule state, version or deadline is wrong %', snapshot; END IF;

  BEGIN
    PERFORM public.change_customer_account_booking(slug, booking, 3, 'cancel', NULL, '   ');
    RAISE EXCEPTION 'Cancellation accepted a blank reason';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
  END;
  snapshot := public.change_customer_account_booking(slug, booking, 3, 'cancel', NULL, 'Schedule changed');
  IF snapshot->>'status' <> 'cancelled' OR (snapshot->>'version')::int <> 4
    OR snapshot->'actions' <> '[]'::jsonb
  THEN RAISE EXCEPTION 'Cancellation did not persist %', snapshot; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.list_customer_account_bookings(slug, 0) row WHERE row = snapshot
  ) THEN RAISE EXCEPTION 'Reload did not return the persisted cancellation'; END IF;

  BEGIN
    PERFORM public.record_booking_lifecycle_event(
      booking, 'b2000000-0000-4000-8000-000000000001', 'system', 'cancelled', 'confirmed', 4, 5
    );
    RAISE EXCEPTION 'Customer can insert a lifecycle audit entry';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
DO $$
DECLARE booking uuid := 'b6000000-0000-4000-8000-000000000001';
BEGIN
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = booking) <> 3
    OR (SELECT array_agg(e.next_version ORDER BY e.next_version) FROM public.booking_lifecycle_events e
        WHERE e.booking_id = booking AND actor_kind = 'customer_account'
          AND actor_id = 'b1000000-0000-4000-8000-000000000003') IS DISTINCT FROM ARRAY[2,3,4]
  THEN RAISE EXCEPTION 'Customer event attribution or replay protection failed'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE booking_id = 'b6000000-0000-4000-8000-000000000007'
      AND actor_kind = 'customer_session' AND next_version = 2
  ) THEN RAISE EXCEPTION 'Q1 session actor did not persist alongside the account actor'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id = booking AND cancel_reason = 'Schedule changed') THEN
    RAISE EXCEPTION 'Cancellation did not capture the released slot and reason';
  END IF;
END $$;

DELETE FROM public.customer_accounts WHERE id = 'b3000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.list_customer_account_bookings('account-test-a', 0))
    OR EXISTS (SELECT 1 FROM public.bookings WHERE id = 'b6000000-0000-4000-8000-000000000001')
  THEN RAISE EXCEPTION 'History was accessible after unlink'; END IF;
  PERFORM public.change_customer_account_booking(
    'account-test-a', 'b6000000-0000-4000-8000-000000000001', 4, 'confirm'
  );
  RAISE EXCEPTION 'Mutation succeeded after unlink';
EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL;
END $$;

ROLLBACK;
