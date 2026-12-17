\set ON_ERROR_STOP on

-- FS-1 fault-precedence proof (docs/fault-precedence.md): multi-fault
-- cases where TWO faults apply to one call and the table says which one
-- must win. Each case is named FP-<surface>-<n> after its table rows.
-- Fixtures exist only inside this transaction; the runner
-- (scripts/run-fault-precedence-disposable.sh) rolls everything back.
BEGIN;
SET LOCAL statement_timeout = '30s';

-- ── Fixtures ─────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('88000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'fp-owner@example.invalid', '{}', '{}', now(), now()),
  ('88000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'fp-outsider@example.invalid', '{}', '{}', now(), now()),
  ('88000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'fp-staff@example.invalid', '{}', '{}', now(), now()),
  ('88000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'fp-qowner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('88100000-0000-0000-0000-000000000001', '88000000-0000-0000-0000-000000000001', 'fp-tenant-a', 'FP tenant A', 'UTC', true),
  ('88100000-0000-0000-0000-000000000002', '88000000-0000-0000-0000-000000000002', 'fp-tenant-b', 'FP tenant B', 'UTC', true),
  ('88100000-0000-0000-0000-000000000003', '88000000-0000-0000-0000-000000000004', 'fp-tenant-q', 'FP quota tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('88000000-0000-0000-0000-000000000001', 'owner'),
  ('88000000-0000-0000-0000-000000000002', 'owner'),
  ('88000000-0000-0000-0000-000000000003', 'staff'),
  ('88000000-0000-0000-0000-000000000004', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('88100000-0000-0000-0000-000000000001', '88000000-0000-0000-0000-000000000003', 'staff');

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES
  ('88200000-0000-0000-0000-000000000001', '88100000-0000-0000-0000-000000000001', 'FP Staff 1'),
  ('88200000-0000-0000-0000-000000000002', '88100000-0000-0000-0000-000000000003', 'FP Staff Q');

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity,
  buffer_before_min, buffer_after_min, min_notice_minutes, booking_window_days,
  cancellation_window_hours, allow_self_cancel, allow_self_reschedule,
  is_event, is_active, assignment_mode, assigned_staff_ids, allow_group, max_party_size)
VALUES
  ('88300000-0000-0000-0000-000000000001', '88100000-0000-0000-0000-000000000001', 'FP standard', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single', ARRAY['88200000-0000-0000-0000-000000000001'::uuid], false, 1),
  ('88300000-0000-0000-0000-000000000002', '88100000-0000-0000-0000-000000000001', 'FP second', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single', ARRAY['88200000-0000-0000-0000-000000000001'::uuid], false, 1),
  ('88300000-0000-0000-0000-000000000003', '88100000-0000-0000-0000-000000000001', 'FP event', 30, 1, 0, 0, 0, 1000, 24, true, true, true, true, 'single', ARRAY['88200000-0000-0000-0000-000000000001'::uuid], false, 1),
  ('88300000-0000-0000-0000-000000000004', '88100000-0000-0000-0000-000000000001', 'FP no-self-cancel', 30, 1, 0, 0, 0, 1000, 24, false, true, false, true, 'single', ARRAY['88200000-0000-0000-0000-000000000001'::uuid], false, 1),
  ('88300000-0000-0000-0000-000000000005', '88100000-0000-0000-0000-000000000003', 'FP quota service', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single', ARRAY['88200000-0000-0000-0000-000000000002'::uuid], false, 1);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT s, w, '00:00', '23:59'
FROM unnest(ARRAY['88200000-0000-0000-0000-000000000001'::uuid, '88200000-0000-0000-0000-000000000002'::uuid]) AS s,
     generate_series(0, 6) AS w;

INSERT INTO public.tenant_blocklists (tenant_id, scope, entry_type, entry_value, created_by)
VALUES ('88100000-0000-0000-0000-000000000001', 'global', 'email', 'fp-blocked@example.invalid', 'fp-test');

INSERT INTO public.plans (id, code, name, max_bookings_per_month)
VALUES ('88800000-0000-0000-0000-000000000001', 'fp-test', 'FP test plan', 1);
INSERT INTO public.subscriptions (company_id, plan_id, status)
VALUES ('88100000-0000-0000-0000-000000000003', '88800000-0000-0000-0000-000000000001', 'active');

-- Bookings in the states the precedence cases need. All version 1.
INSERT INTO public.bookings (id, company_id, service_id, staff_id, customer_name, customer_email, management_token, scheduled_at, confirm_deadline, status, created_at, updated_at)
VALUES
  -- 884..01 pending, confirm deadline already passed (FP-3a-1)
  ('88400000-0000-0000-0000-000000000001', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Late Confirm', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000001', now() + interval '2 days', now() - interval '1 hour', 'pending', now(), now()),
  -- 884..02 confirmed, deadline passed (FP-3a-2 replay)
  ('88400000-0000-0000-0000-000000000002', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Confirmed', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000002', now() + interval '2 days', now() - interval '1 hour', 'confirmed', now(), now()),
  -- 884..03 cancelled on a no-self-cancel service (FP-3a-3, FP-4b-1)
  ('88400000-0000-0000-0000-000000000003', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000004', '88200000-0000-0000-0000-000000000001', 'FP Cancelled', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000003', now() + interval '2 days', now() + interval '1 day', 'cancelled', now(), now()),
  -- 884..04 confirmed (FP-3b-2: wrong version + invalid pair)
  ('88400000-0000-0000-0000-000000000004', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Trans', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000004', now() + interval '2 days', now() + interval '1 day', 'confirmed', now(), now()),
  -- 884..05 pending (FP-3b-1 outsider, FP-4a-1 outsider, FP-4a-3 staff)
  ('88400000-0000-0000-0000-000000000005', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Pending', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000005', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  -- 884..06 cancelled (FP-4a-2: wrong version + invalid status)
  ('88400000-0000-0000-0000-000000000006', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Cancelled 2', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000006', now() + interval '2 days', now() + interval '1 day', 'cancelled', now(), now()),
  -- 884..07 confirmed on the event service (FP-5a-1)
  ('88400000-0000-0000-0000-000000000007', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000003', '88200000-0000-0000-0000-000000000001', 'FP Event', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000007', now() + interval '2 days', now() + interval '1 day', 'confirmed', now(), now()),
  -- 884..08 cancelled (FP-5b-1, FP-4c-1)
  ('88400000-0000-0000-0000-000000000008', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Email Cancel', 'fp-right@example.invalid', '88500000-0000-0000-0000-000000000008', now() + interval '2 days', now() + interval '1 day', 'cancelled', now(), now()),
  -- 884..09 pending, starts inside the 24h reschedule cutoff (FP-5b-2)
  ('88400000-0000-0000-0000-000000000009', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Cutoff', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000009', now() + interval '2 hours', now() + interval '1 hour', 'pending', now(), now()),
  -- 884..10 pending, the waitlist-offer target that is NOT cancelled (FP-6a-2/3)
  ('88400000-0000-0000-0000-000000000010', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP WL Target', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000010', now() + interval '2 days', now() + interval '1 day', 'pending', now(), now()),
  -- 884..11 confirmed, occupies staff 1 at the FP-1b slot
  ('88400000-0000-0000-0000-000000000011', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', '88200000-0000-0000-0000-000000000001', 'FP Taken', 'fp-a@example.invalid', '88500000-0000-0000-0000-000000000011', now() + interval '5 days', now() + interval '1 day', 'confirmed', now(), now());

INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email, customer_phone, notify_token, status)
VALUES
  -- 886..01 belongs to tenant B, already notified (FP-6a-1)
  ('88600000-0000-0000-0000-000000000001', '88100000-0000-0000-0000-000000000002', '88300000-0000-0000-0000-000000000001', NULL, 'FP Walt B', 'fp-wb@example.invalid', '+12125550141', 'fpwltoken00000000000000000000001', 'notified'),
  -- 886..02 tenant A, already notified (FP-6a-2)
  ('88600000-0000-0000-0000-000000000002', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', NULL, 'FP Walt N', 'fp-wn@example.invalid', '+12125550142', 'fpwltoken00000000000000000000002', 'notified'),
  -- 886..03 tenant A, waiting (FP-6a-3)
  ('88600000-0000-0000-0000-000000000003', '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001', NULL, 'FP Walt W', 'fp-ww@example.invalid', '+12125550143', 'fpwltoken00000000000000000000003', 'waiting');

-- ── Surface 1: public create (admission) ─────────────────────────────

-- FP-1a [R0a beats R1]: blocklisted email AND invalid party size 600.
-- The generic abuse refusal (P0001) must win over party validity (22023).
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.create_public_booking_serialized(
      '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001',
      '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
      now() + interval '3 days', 'FP Blocked', 'fp-blocked@example.invalid', NULL, NULL, 600,
      '{}'::jsonb, NULL, NULL, now() + interval '2 days');
    RAISE EXCEPTION 'FP-1a FAILED: blocklisted admission unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'P0001' OR v_msg <> 'Booking could not be completed. Please try again later.' THEN
      RAISE EXCEPTION 'FP-1a FAILED: expected P0001 blocklist refusal, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-1b [R1 beats R13]: invalid party size at a slot the staff member
-- already occupies. Party validity (22023) must win over availability.
DO $$
DECLARE v_state text; v_msg text; v_slot timestamptz;
BEGIN
  SELECT scheduled_at INTO v_slot FROM public.bookings WHERE id = '88400000-0000-0000-0000-000000000011';
  BEGIN
    PERFORM public.create_public_booking_serialized(
      '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001',
      '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'FP Party', 'fp-party@example.invalid', NULL, NULL, 600,
      '{}'::jsonb, NULL, NULL, v_slot - interval '1 day');
    RAISE EXCEPTION 'FP-1b FAILED: oversize party unexpectedly admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '22023' OR v_msg <> 'Invalid party size.' THEN
      RAISE EXCEPTION 'FP-1b FAILED: expected 22023 Invalid party size, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- Direct-admission slots below are pinned to 10:00 UTC: offered slots sit
-- on the 15-minute grid inside staff windows, so now() + N days (arbitrary
-- seconds) is never offered and stopped FP-1c/1d/1e at slot_not_offered
-- before their assertions. Assertions are unchanged.
-- FP-1c [R11 fingerprint beats R13 evaluator]: same key, different
-- service, same staff and slot (evaluator would also refuse). The
-- fingerprint mismatch (22023) must win.
DO $$
DECLARE v_state text; v_msg text; v_first jsonb; v_slot timestamptz := ((current_date + 6) + time '10:00') AT TIME ZONE 'UTC';
BEGIN
  SELECT public.create_public_booking_serialized(
    '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001',
    '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
    v_slot, 'FP Key', 'fp-key@example.invalid', NULL, NULL, 1,
    '{}'::jsonb, NULL, 'fp-key-1', v_slot - interval '1 day') INTO v_first;
  IF v_first->>'id' IS NULL THEN
    RAISE EXCEPTION 'FP-1c FAILED: the original keyed booking was not admitted: %', v_first;
  END IF;
  BEGIN
    PERFORM public.create_public_booking_serialized(
      '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000002',
      '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'FP Key', 'fp-key@example.invalid', NULL, NULL, 1,
      '{}'::jsonb, NULL, 'fp-key-1', v_slot - interval '1 day');
    RAISE EXCEPTION 'FP-1c FAILED: fingerprint-mismatched retry unexpectedly admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '22023' OR v_msg <> 'Idempotency key already used for a different booking.' THEN
      RAISE EXCEPTION 'FP-1c FAILED: expected 22023 fingerprint mismatch, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-1d [R11 replay beats R14 quota]: the quota tenant's plan allows 1
-- booking/month and the keyed original already consumes it. An
-- identical retry must replay the original, not raise the plan limit.
DO $$
DECLARE v_first jsonb; v_replay jsonb; v_slot timestamptz := ((current_date + 6) + time '10:00') AT TIME ZONE 'UTC';
BEGIN
  SELECT public.create_public_booking_serialized(
    '88100000-0000-0000-0000-000000000003', '88300000-0000-0000-0000-000000000005',
    '88200000-0000-0000-0000-000000000002', ARRAY['88200000-0000-0000-0000-000000000002'::uuid],
    v_slot, 'FP Quota', 'fp-quota@example.invalid', NULL, NULL, 1,
    '{}'::jsonb, NULL, 'fp-key-q', v_slot - interval '1 day') INTO v_first;
  IF v_first->>'id' IS NULL THEN
    RAISE EXCEPTION 'FP-1d FAILED: the original quota booking was not admitted: %', v_first;
  END IF;
  SELECT public.create_public_booking_serialized(
    '88100000-0000-0000-0000-000000000003', '88300000-0000-0000-0000-000000000005',
    '88200000-0000-0000-0000-000000000002', ARRAY['88200000-0000-0000-0000-000000000002'::uuid],
    v_slot, 'FP Quota', 'fp-quota@example.invalid', NULL, NULL, 1,
    '{}'::jsonb, NULL, 'fp-key-q', v_slot - interval '1 day') INTO v_replay;
  IF v_replay->>'id' IS DISTINCT FROM v_first->>'id' THEN
    RAISE EXCEPTION 'FP-1d FAILED: replay did not return the original booking: % vs %', v_first, v_replay;
  END IF;
END $$;

-- FP-1e [R11 expiry]: the keyed original is backdated past the 24h
-- replay TTL; an identical retry must raise the expiry fault (22023).
DO $$
DECLARE v_state text; v_msg text; v_first jsonb; v_slot timestamptz := ((current_date + 7) + time '10:00') AT TIME ZONE 'UTC';
BEGIN
  SELECT public.create_public_booking_serialized(
    '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001',
    '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
    v_slot, 'FP Old', 'fp-old@example.invalid', NULL, NULL, 1,
    '{}'::jsonb, NULL, 'fp-key-old', v_slot - interval '1 day') INTO v_first;
  IF v_first->>'id' IS NULL THEN
    RAISE EXCEPTION 'FP-1e FAILED: the original keyed booking was not admitted: %', v_first;
  END IF;
  UPDATE public.bookings SET created_at = now() - interval '25 hours'
  WHERE id = (v_first->>'id')::uuid;
  BEGIN
    PERFORM public.create_public_booking_serialized(
      '88100000-0000-0000-0000-000000000001', '88300000-0000-0000-0000-000000000001',
      '88200000-0000-0000-0000-000000000001', ARRAY['88200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'FP Old', 'fp-old@example.invalid', NULL, NULL, 1,
      '{}'::jsonb, NULL, 'fp-key-old', v_slot - interval '1 day');
    RAISE EXCEPTION 'FP-1e FAILED: expired-key retry unexpectedly admitted';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '22023' OR v_msg <> 'Idempotency key expired.' THEN
      RAISE EXCEPTION 'FP-1e FAILED: expected 22023 Idempotency key expired, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- ── Surface 3a: token confirm ────────────────────────────────────────

-- FP-3a-1 [row 4 beats row 5]: past confirm deadline AND wrong version.
-- The deadline fault must win over the version conflict (PT409).
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.confirm_booking_by_management_token('88500000-0000-0000-0000-000000000001', 999);
    RAISE EXCEPTION 'FP-3a-1 FAILED: confirm unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_msg <> 'Confirmation deadline has passed.' THEN
      RAISE EXCEPTION 'FP-3a-1 FAILED: expected deadline fault, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-3a-2 [row 2 replay beats rows 4-5]: already confirmed AND past
-- deadline AND wrong version — a successful replay, state untouched.
DO $$
BEGIN
  PERFORM public.confirm_booking_by_management_token('88500000-0000-0000-0000-000000000002', 999);
  IF (SELECT status FROM public.bookings WHERE id = '88400000-0000-0000-0000-000000000002') <> 'confirmed'
     OR (SELECT operation_version FROM public.bookings WHERE id = '88400000-0000-0000-0000-000000000002') <> 1 THEN
    RAISE EXCEPTION 'FP-3a-2 FAILED: confirmed replay mutated the booking';
  END IF;
END $$;

-- FP-3a-3 [row 3]: a cancelled booking cannot be confirmed.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.confirm_booking_by_management_token('88500000-0000-0000-0000-000000000003', 1);
    RAISE EXCEPTION 'FP-3a-3 FAILED: confirm of a cancelled booking unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_msg <> 'Booking cannot be confirmed.' THEN
      RAISE EXCEPTION 'FP-3a-3 FAILED: expected cannot-be-confirmed fault, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- ── Surfaces 3b/4a/5a: operator commands (authenticated) ────────────
SET LOCAL ROLE authenticated;

-- FP-3b-1 [rows 5-6 beat row 8]: outsider AND wrong version.
-- Forbidden (42501) must win over the version conflict.
SELECT set_config('request.jwt.claim.sub', '88000000-0000-0000-0000-000000000002', true);
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '88400000-0000-0000-0000-000000000005', 999, 'confirmed', '88700000-0000-0000-0000-000000000001');
    RAISE EXCEPTION 'FP-3b-1 FAILED: outsider transition unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '42501' THEN
      RAISE EXCEPTION 'FP-3b-1 FAILED: expected 42501 forbidden, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-3b-3 [row 4 beats rows 5-6]: outsider AND nonexistent booking.
-- Not-found (P0002) is reported before membership is evaluated.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '88400000-0000-0000-0000-000000000099', 1, 'confirmed', '88700000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'FP-3b-3 FAILED: transition of a missing booking unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'P0002' THEN
      RAISE EXCEPTION 'FP-3b-3 FAILED: expected P0002 not found, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-4a-1 [row 2 beats row 4]: outsider AND empty reason.
-- Request validity (22023) must win over forbidden.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(
      '88400000-0000-0000-0000-000000000005', 1, '88700000-0000-0000-0000-000000000003', ' ');
    RAISE EXCEPTION 'FP-4a-1 FAILED: outsider cancel unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '22023' THEN
      RAISE EXCEPTION 'FP-4a-1 FAILED: expected 22023 invalid, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-3b-2 [row 8 beats row 9]: owner, wrong version AND invalid pair
-- (confirmed -> confirmed). The version conflict (PT409) must win.
SELECT set_config('request.jwt.claim.sub', '88000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '88400000-0000-0000-0000-000000000004', 999, 'confirmed', '88700000-0000-0000-0000-000000000004');
    RAISE EXCEPTION 'FP-3b-2 FAILED: stale invalid transition unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'PT409' THEN
      RAISE EXCEPTION 'FP-3b-2 FAILED: expected PT409 version conflict, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-4a-2 [row 6 beats row 7]: owner, wrong version AND already
-- cancelled. The version conflict (PT409) must win over invalid status.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(
      '88400000-0000-0000-0000-000000000006', 999, '88700000-0000-0000-0000-000000000005', 'Valid reason');
    RAISE EXCEPTION 'FP-4a-2 FAILED: stale cancel unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'PT409' THEN
      RAISE EXCEPTION 'FP-4a-2 FAILED: expected PT409 version conflict, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-5a-1 [row 6 beats row 8]: owner, wrong version AND event service.
-- The version conflict (PT409) must win over the event fault (22023).
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.reschedule_booking_for_operator(
      '88400000-0000-0000-0000-000000000007', 999, now() + interval '4 days', '88700000-0000-0000-0000-000000000006');
    RAISE EXCEPTION 'FP-5a-1 FAILED: stale event reschedule unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'PT409' THEN
      RAISE EXCEPTION 'FP-5a-1 FAILED: expected PT409 version conflict, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-4a-3 [row 4 beats row 6]: staff member without the bookings.cancel
-- grant AND wrong version. Forbidden (42501) must win over the conflict.
SELECT set_config('request.jwt.claim.sub', '88000000-0000-0000-0000-000000000003', true);
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(
      '88400000-0000-0000-0000-000000000005', 999, '88700000-0000-0000-0000-000000000007', 'Valid reason');
    RAISE EXCEPTION 'FP-4a-3 FAILED: ungranted staff cancel unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> '42501' THEN
      RAISE EXCEPTION 'FP-4a-3 FAILED: expected 42501 forbidden, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

RESET ROLE;

-- ── Surfaces 4b/4c: customer cancel ──────────────────────────────────

-- FP-4b-1 [row 2 replay beats row 3]: already cancelled AND the service
-- forbids self-cancel. The replay must succeed silently (fee 0).
DO $$
BEGIN
  PERFORM public.cancel_booking_by_management_token('88500000-0000-0000-0000-000000000003');
  IF (SELECT status FROM public.bookings WHERE id = '88400000-0000-0000-0000-000000000003') <> 'cancelled' THEN
    RAISE EXCEPTION 'FP-4b-1 FAILED: token cancel replay mutated the booking';
  END IF;
END $$;

-- FP-4c-1 [row 2 beats row 3]: already cancelled AND wrong email.
-- The non-leaking mismatch must win over the replay.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.cancel_booking_by_customer('88400000-0000-0000-0000-000000000008', 'fp-wrong@example.invalid');
    RAISE EXCEPTION 'FP-4c-1 FAILED: wrong-email cancel unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_msg <> 'Email does not match booking.' THEN
      RAISE EXCEPTION 'FP-4c-1 FAILED: expected email-mismatch fault, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- ── Surface 5b: token reschedule ─────────────────────────────────────

-- FP-5b-1 [row 2 beats row 5]: cancelled AND wrong version.
-- The status fault must win over the version conflict.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(
      '88500000-0000-0000-0000-000000000008', now() + interval '4 days', 999);
    RAISE EXCEPTION 'FP-5b-1 FAILED: reschedule of a cancelled booking unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_msg <> 'Cancelled bookings cannot be rescheduled.' THEN
      RAISE EXCEPTION 'FP-5b-1 FAILED: expected cancelled fault, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- FP-5b-2 [row 5 beats row 6]: wrong version AND the old appointment is
-- inside the reschedule cutoff. The version conflict (PT409) must win.
DO $$
DECLARE v_state text; v_msg text;
BEGIN
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(
      '88500000-0000-0000-0000-000000000009', now() + interval '4 days', 999);
    RAISE EXCEPTION 'FP-5b-2 FAILED: stale reschedule unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'FP-%' THEN RAISE; END IF;
    IF v_state <> 'PT409' THEN
      RAISE EXCEPTION 'FP-5b-2 FAILED: expected PT409 version conflict, got [%] %', v_state, v_msg;
    END IF;
  END;
END $$;

-- ── Surface 6a: waitlist offer (reason-returning) ────────────────────

-- FP-6a-1 [row 2 beats row 3]: the entry belongs to tenant B AND is not
-- waiting. company_mismatch must win over not_waiting.
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.offer_waitlist_slot(
    '88600000-0000-0000-0000-000000000001', '88400000-0000-0000-0000-000000000010',
    '88100000-0000-0000-0000-000000000001', 'sms', '+12125550141', 'fp-wb@example.invalid',
    'twilio', 'fp-offer-key-1', '{}'::jsonb, now() + interval '15 minutes');
  IF (v_result->>'offered')::boolean OR v_result->>'reason' <> 'company_mismatch' THEN
    RAISE EXCEPTION 'FP-6a-1 FAILED: expected company_mismatch, got %', v_result;
  END IF;
END $$;

-- FP-6a-2 [row 3 beats row 6]: entry not waiting AND booking not
-- cancelled. not_waiting must win.
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.offer_waitlist_slot(
    '88600000-0000-0000-0000-000000000002', '88400000-0000-0000-0000-000000000010',
    '88100000-0000-0000-0000-000000000001', 'sms', '+12125550142', 'fp-wn@example.invalid',
    'twilio', 'fp-offer-key-2', '{}'::jsonb, now() + interval '15 minutes');
  IF (v_result->>'offered')::boolean OR v_result->>'reason' <> 'not_waiting' THEN
    RAISE EXCEPTION 'FP-6a-2 FAILED: expected not_waiting, got %', v_result;
  END IF;
END $$;

-- FP-6a-3 [row 6]: entry waiting, booking not cancelled.
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.offer_waitlist_slot(
    '88600000-0000-0000-0000-000000000003', '88400000-0000-0000-0000-000000000010',
    '88100000-0000-0000-0000-000000000001', 'sms', '+12125550143', 'fp-ww@example.invalid',
    'twilio', 'fp-offer-key-3', '{}'::jsonb, now() + interval '15 minutes');
  IF (v_result->>'offered')::boolean OR v_result->>'reason' <> 'booking_not_cancelled' THEN
    RAISE EXCEPTION 'FP-6a-3 FAILED: expected booking_not_cancelled, got %', v_result;
  END IF;
END $$;

ROLLBACK;

SELECT 'FP_LOCAL_FAULT_PRECEDENCE_OK' AS result;
