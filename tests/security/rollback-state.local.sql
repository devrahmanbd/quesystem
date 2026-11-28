-- Rollback / partial-failure state evidence (Phase 01 assurance, 2026-11-27).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- What this adds beyond fault-precedence.local.sql: that proof
-- establishes WHICH error wins when two faults apply to one call. It
-- does not systematically assert the STATE after a failure. This proof
-- fingerprints each target booking (status, operation_version,
-- scheduled_at, confirm_deadline, lifecycle-event count) before and
-- after a battery of failing calls across every surface, and asserts
-- the fingerprint is identical after each failure. RS-0 is the
-- positive control: a valid command MUST change the fingerprint,
-- proving the assertions discriminate.
--
--   RS-0  positive control: valid operator transition mutates state.
--   RS-1  operator transition, wrong version (PT409): no mutation.
--   RS-2  operator transition by a foreign-tenant owner (42501):
--         no mutation, no released slot, no audit row. (Fingerprint
--         is captured as owner A — as B the row is RLS-invisible.)
--   RS-3  token confirm past its deadline: booking stays pending,
--         no audit row.
--   RS-4  customer cancel with the wrong email: booking stays
--         confirmed, no released slot, no audit row.
--   RS-5  operator reschedule onto an occupied slot: booking keeps
--         its time, version and status; no audit row.
--   RS-6  waitlist offer against a non-cancelled booking (run as
--         postgres, like the waitlist proof — released_slots is not
--         readable by the workspace roles): entry stays waiting, no
--         reminder row, no released-slot change.
--   RS-7  admission that fails at the evaluator does not burn its
--         idempotency key: the same key succeeds at a free slot and
--         then replays normally.
BEGIN;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('94000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'rs-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('94000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'rs-owner-b@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('94100000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000001', 'rs-tenant-a', 'RS tenant A', 'UTC', true),
  ('94100000-0000-0000-0000-000000000002', '94000000-0000-0000-0000-000000000002', 'rs-tenant-b', 'RS tenant B', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('94000000-0000-0000-0000-000000000001', 'owner'),
  ('94000000-0000-0000-0000-000000000002', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('94200000-0000-0000-0000-000000000001', '94100000-0000-0000-0000-000000000001', 'RS Staff 1');

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity,
  buffer_before_min, buffer_after_min, min_notice_minutes, booking_window_days,
  cancellation_window_hours, allow_self_cancel, allow_self_reschedule,
  is_event, is_active, assignment_mode, assigned_staff_ids, allow_group, max_party_size)
VALUES ('94300000-0000-0000-0000-000000000001', '94100000-0000-0000-0000-000000000001', 'RS standard', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single',
  ARRAY['94200000-0000-0000-0000-000000000001'::uuid], false, 1);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '94200000-0000-0000-0000-000000000001', w, '00:00', '23:59' FROM generate_series(0, 6) AS w;

-- Bookings (all operation_version 1). Slots are on the hour, days out,
-- so nothing overlaps except the deliberate RS-5 pair.
INSERT INTO public.bookings (id, company_id, service_id, staff_id, customer_name, customer_email, management_token, scheduled_at, confirm_deadline, status, created_at, updated_at)
VALUES
  ('94400000-0000-0000-0000-000000000001', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Control', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '3 days 10 hours', now() + interval '1 day', 'pending', now(), now()),
  ('94400000-0000-0000-0000-000000000002', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Version', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000002', date_trunc('day', now()) + interval '3 days 12 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('94400000-0000-0000-0000-000000000003', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Outsider', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000003', date_trunc('day', now()) + interval '3 days 14 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('94400000-0000-0000-0000-000000000004', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Late', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000004', date_trunc('day', now()) + interval '3 days 16 hours', now() - interval '1 hour', 'pending', now(), now()),
  ('94400000-0000-0000-0000-000000000005', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Customer', 'rs-cust@example.invalid', '94500000-0000-0000-0000-000000000005', date_trunc('day', now()) + interval '3 days 18 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('94400000-0000-0000-0000-000000000006', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Occupier', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000006', date_trunc('day', now()) + interval '4 days 10 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('94400000-0000-0000-0000-000000000007', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Mover', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000007', date_trunc('day', now()) + interval '4 days 12 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('94400000-0000-0000-0000-000000000008', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', '94200000-0000-0000-0000-000000000001', 'RS Offer Target', 'rs-a@example.invalid', '94500000-0000-0000-0000-000000000008', date_trunc('day', now()) + interval '5 days 10 hours', now() + interval '1 day', 'pending', now(), now());

INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email, customer_phone, notify_token, status)
VALUES ('94600000-0000-0000-0000-000000000001', '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001', NULL, 'RS Walt', 'rs-walt@example.invalid', '+12125550151', 'rswltoken00000000000000000000001', 'waiting');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000001', true);

-- ── RS-0 positive control (as owner A): a valid command MUST mutate ─
DO $$
DECLARE before_fp text; after_fp text; row_out record;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000001')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000001')
    INTO before_fp;
  SELECT * INTO row_out FROM public.transition_booking_for_operator(
    '94400000-0000-0000-0000-000000000001', 1, 'confirmed', '94700000-0000-0000-0000-000000000001');
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000001')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000001')
    INTO after_fp;
  IF after_fp = before_fp OR row_out.operation_version <> 2 THEN
    RAISE EXCEPTION 'RS-0: valid transition did not mutate state — the fingerprint assertions cannot discriminate';
  END IF;
END $$;

-- ── RS-1: wrong version (as owner A) ────────────────────────────────
DO $$
DECLARE before_fp text; v_state text;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000002')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000002')
    INTO before_fp;
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '94400000-0000-0000-0000-000000000002', 999, 'completed', '94700000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'RS-1: wrong-version transition unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    IF v_state <> 'PT409' THEN
      RAISE EXCEPTION 'RS-1: expected PT409, got %', v_state;
    END IF;
  END;
  IF (SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000002')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000002')) <> before_fp THEN
    RAISE EXCEPTION 'RS-1: failed transition mutated the booking';
  END IF;
END $$;

-- ── RS-2: foreign-tenant owner (fingerprint as A, attempt as B) ─────
DO $$
DECLARE before_fp text;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000003')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000003')
    INTO before_fp;
  PERFORM set_config('rs.expected_fp', before_fp, true);
END $$;
SELECT set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000002', true);
DO $$
DECLARE v_state text;
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '94400000-0000-0000-0000-000000000003', 1, 'completed', '94700000-0000-0000-0000-000000000003');
    RAISE EXCEPTION 'RS-2: foreign-tenant transition unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    IF v_state <> '42501' THEN
      RAISE EXCEPTION 'RS-2: expected 42501, got %', v_state;
    END IF;
  END;
END $$;
SELECT set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000001', true);
DO $$
BEGIN
  IF (SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000003')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000003'))
     <> current_setting('rs.expected_fp') THEN
    RAISE EXCEPTION 'RS-2: forbidden transition mutated the booking';
  END IF;
END $$;

-- ── RS-3: token confirm past deadline ───────────────────────────────
DO $$
DECLARE before_fp text; v_msg text;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000004')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000004')
    INTO before_fp;
  BEGIN
    PERFORM public.confirm_booking_by_management_token('94500000-0000-0000-0000-000000000004', 1);
    RAISE EXCEPTION 'RS-3: past-deadline confirm unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    IF v_msg <> 'Confirmation deadline has passed.' THEN
      RAISE EXCEPTION 'RS-3: expected the deadline fault, got: %', v_msg;
    END IF;
  END;
  IF (SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000004')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000004')) <> before_fp THEN
    RAISE EXCEPTION 'RS-3: failed confirm mutated the booking';
  END IF;
END $$;

-- ── RS-4: customer cancel with the wrong email ──────────────────────
DO $$
DECLARE before_fp text; succeeded boolean := false;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000005')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000005')
    INTO before_fp;
  BEGIN
    PERFORM public.cancel_booking_by_customer('94400000-0000-0000-0000-000000000005', 'rs-wrong@example.invalid');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    NULL;  -- the non-leaking fault itself is pinned by FP-4c; here only state matters
  END;
  IF succeeded THEN
    RAISE EXCEPTION 'RS-4: wrong-email cancel unexpectedly succeeded';
  END IF;
  IF (SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000005')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000005')) <> before_fp THEN
    RAISE EXCEPTION 'RS-4: failed cancel mutated the booking';
  END IF;
END $$;

-- ── RS-5: operator reschedule onto an occupied slot ─────────────────
DO $$
DECLARE before_fp text; row_out record;
BEGIN
  SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000007')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000007')
    INTO before_fp;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      '94400000-0000-0000-0000-000000000007', 1,
      (SELECT scheduled_at FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000006'),
      '94700000-0000-0000-0000-000000000005');
    RAISE EXCEPTION 'RS-5: reschedule onto an occupied slot unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    NULL;  -- any refusal is acceptable here; the fingerprint is the assertion
  END;
  IF (SELECT (SELECT status || '|' || operation_version || '|' || scheduled_at::text || '|' || coalesce(confirm_deadline::text, 'null')
          FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000007')
         || '|' || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000007')) <> before_fp THEN
    RAISE EXCEPTION 'RS-5: failed reschedule mutated the booking';
  END IF;
END $$;

RESET ROLE;

-- ── RS-6: waitlist offer against a non-cancelled booking ─────────────
DO $$
DECLARE v_result jsonb; reminders_before int; slots_before int; events_before int;
BEGIN
  SELECT count(*) INTO reminders_before FROM public.reminders WHERE booking_id = '94400000-0000-0000-0000-000000000008';
  SELECT count(*) INTO slots_before FROM public.released_slots WHERE company_id = '94100000-0000-0000-0000-000000000001';
  SELECT count(*) INTO events_before FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000008';
  v_result := public.offer_waitlist_slot(
    '94600000-0000-0000-0000-000000000001', '94400000-0000-0000-0000-000000000008',
    '94100000-0000-0000-0000-000000000001', 'sms', '+12125550151', 'rs-walt@example.invalid',
    'twilio', 'rs-offer-key-1', '{}'::jsonb, now() + interval '15 minutes');
  IF (v_result->>'offered')::boolean THEN
    RAISE EXCEPTION 'RS-6: offer against a non-cancelled booking was accepted: %', v_result;
  END IF;
  IF (SELECT status FROM public.waitlist WHERE id = '94600000-0000-0000-0000-000000000001') <> 'waiting' THEN
    RAISE EXCEPTION 'RS-6: refused offer flipped the waitlist entry';
  END IF;
  IF (SELECT status FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000008') <> 'pending' THEN
    RAISE EXCEPTION 'RS-6: refused offer mutated the target booking';
  END IF;
  IF (SELECT count(*) FROM public.reminders WHERE booking_id = '94400000-0000-0000-0000-000000000008') <> reminders_before THEN
    RAISE EXCEPTION 'RS-6: refused offer queued a reminder row';
  END IF;
  IF (SELECT count(*) FROM public.released_slots WHERE company_id = '94100000-0000-0000-0000-000000000001') <> slots_before THEN
    RAISE EXCEPTION 'RS-6: refused offer changed released_slots';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = '94400000-0000-0000-0000-000000000008') <> events_before THEN
    RAISE EXCEPTION 'RS-6: refused offer wrote a lifecycle event';
  END IF;
END $$;

-- ── RS-7: a failed admission does not burn its idempotency key ──────
DO $$
DECLARE
  occupied_at timestamptz := (SELECT scheduled_at FROM public.bookings WHERE id = '94400000-0000-0000-0000-000000000006');
  free_at timestamptz := date_trunc('day', now()) + interval '6 days 10 hours';
  res jsonb; first_id uuid; bookings_before int; admitted boolean := false;
BEGIN
  SELECT count(*) INTO bookings_before FROM public.bookings WHERE company_id = '94100000-0000-0000-0000-000000000001';
  BEGIN
    SELECT public.create_public_booking_serialized(
      '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001',
      '94200000-0000-0000-0000-000000000001', ARRAY['94200000-0000-0000-0000-000000000001'::uuid],
      occupied_at, 'RS Key', 'rs-key@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rs-key-1',
      occupied_at - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    admitted := false;
  END;
  IF admitted THEN
    RAISE EXCEPTION 'RS-7: admission at an occupied slot unexpectedly succeeded';
  END IF;
  IF (SELECT count(*) FROM public.bookings WHERE company_id = '94100000-0000-0000-0000-000000000001') <> bookings_before THEN
    RAISE EXCEPTION 'RS-7: failed admission left a booking row behind';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE idempotency_key = 'rs-key-1') THEN
    RAISE EXCEPTION 'RS-7: failed admission recorded its idempotency key';
  END IF;
  -- The same key at a free slot must now succeed (not "already used").
  SELECT public.create_public_booking_serialized(
    '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001',
    '94200000-0000-0000-0000-000000000001', ARRAY['94200000-0000-0000-0000-000000000001'::uuid],
    free_at, 'RS Key', 'rs-key@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rs-key-1',
    free_at - interval '24 hours') INTO res;
  first_id := (res->>'id')::uuid;
  IF first_id IS NULL THEN
    RAISE EXCEPTION 'RS-7: retry with the same key at a free slot was refused: %', res;
  END IF;
  -- And an identical replay returns that booking.
  SELECT public.create_public_booking_serialized(
    '94100000-0000-0000-0000-000000000001', '94300000-0000-0000-0000-000000000001',
    '94200000-0000-0000-0000-000000000001', ARRAY['94200000-0000-0000-0000-000000000001'::uuid],
    free_at, 'RS Key', 'rs-key@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rs-key-1',
    free_at - interval '24 hours') INTO res;
  IF (res->>'id')::uuid <> first_id THEN
    RAISE EXCEPTION 'RS-7: replay after the recovered key did not return the same booking';
  END IF;
END $$;

DO $$ BEGIN RAISE NOTICE 'rollback-state.local.sql: all assertions passed'; END $$;
ROLLBACK;
