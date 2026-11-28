-- WS15 (2026-11-28): PostgREST conflict-code regression proof.
--
-- The booking lifecycle functions used to raise their PERMANENT
-- version conflicts with SQLSTATE 40001 (serialization_failure).
-- PostgREST 14 treats 40001 as transient and retries the request
-- transaction indefinitely -- on staging this made a stale-version
-- operator reschedule hang forever over HTTP (Kong 504 at 60s while
-- the backend kept retrying at ~390 rollbacks/sec, surviving client
-- disconnect) while the identical direct-SQL call returned instantly.
-- Migration 20261128130000 re-raises the domain conflicts as PT409
-- (PostgREST PT-prefixed code -> HTTP 409, never retried). This proof
-- pins the new contract at the SQL boundary:
--
--   PC-0  catalog guard: none of the five lifecycle functions
--         contains ERRCODE = '40001' anymore; each contains PT409.
--   PC-1  token confirm, stale version -> booking_confirm_conflict /
--         PT409, booking fingerprint unchanged.
--   PC-2  operator cancel, stale version ->
--         booking_cancellation_version_conflict / PT409, unchanged.
--   PC-3  operator transition, stale version ->
--         booking_transition_conflict / PT409, unchanged.
--   PC-4  operator reschedule, stale version ->
--         booking_reschedule_conflict / PT409, unchanged.
--   PC-5  token reschedule, stale version ->
--         booking_reschedule_conflict / PT409, unchanged.
--   PC-6  positive control: a valid operator transition still
--         succeeds (the assertions discriminate).
--
-- Fixtures follow the rollback-state.local.sql pattern (own tenant,
-- own bookings, everything rolled back at the end).
BEGIN;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('95000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'pc-owner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('95100000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-000000000001', 'pc-tenant', 'PC tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES ('95000000-0000-0000-0000-000000000001', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('95200000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', 'PC Staff 1');

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity,
  buffer_before_min, buffer_after_min, min_notice_minutes, booking_window_days,
  cancellation_window_hours, allow_self_cancel, allow_self_reschedule,
  is_event, is_active, assignment_mode, assigned_staff_ids, allow_group, max_party_size)
VALUES ('95300000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', 'PC standard', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single',
  ARRAY['95200000-0000-0000-0000-000000000001'::uuid], false, 1);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '95200000-0000-0000-0000-000000000001', w, '00:00', '23:59' FROM generate_series(0, 6) AS w;

-- Five target bookings, all operation_version 1, plus one control.
INSERT INTO public.bookings (id, company_id, service_id, staff_id, customer_name, customer_email, management_token, scheduled_at, confirm_deadline, status, created_at, updated_at)
VALUES
  ('95400000-0000-0000-0000-000000000001', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Confirm', 'pc@example.invalid', '95500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '3 days 10 hours', now() + interval '1 day', 'pending', now(), now()),
  ('95400000-0000-0000-0000-000000000002', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Cancel', 'pc@example.invalid', '95500000-0000-0000-0000-000000000002', date_trunc('day', now()) + interval '3 days 12 hours', now() + interval '1 day', 'pending', now(), now()),
  ('95400000-0000-0000-0000-000000000003', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Transition', 'pc@example.invalid', '95500000-0000-0000-0000-000000000003', date_trunc('day', now()) + interval '3 days 14 hours', now() + interval '1 day', 'pending', now(), now()),
  ('95400000-0000-0000-0000-000000000004', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Resched Op', 'pc@example.invalid', '95500000-0000-0000-0000-000000000004', date_trunc('day', now()) + interval '3 days 16 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('95400000-0000-0000-0000-000000000005', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Resched Tok', 'pc@example.invalid', '95500000-0000-0000-0000-000000000005', date_trunc('day', now()) + interval '3 days 18 hours', now() + interval '1 day', 'confirmed', now(), now()),
  ('95400000-0000-0000-0000-000000000006', '95100000-0000-0000-0000-000000000001', '95300000-0000-0000-0000-000000000001', '95200000-0000-0000-0000-000000000001', 'PC Control', 'pc@example.invalid', '95500000-0000-0000-0000-000000000006', date_trunc('day', now()) + interval '4 days 10 hours', now() + interval '1 day', 'pending', now(), now());

-- ── PC-0: catalog guard ────────────────────────────────────────────
DO $$
DECLARE fn text; src text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'reschedule_booking_for_operator',
    'reschedule_booking_by_management_token',
    'confirm_booking_by_management_token',
    'transition_booking_for_operator',
    'cancel_booking_for_authorized_operator'
  ] LOOP
    SELECT prosrc INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = fn;
    IF src IS NULL THEN
      RAISE EXCEPTION 'PC-0: function % not found', fn;
    END IF;
    IF position('ERRCODE = ''40001''' IN src) > 0 THEN
      RAISE EXCEPTION 'PC-0: % still raises a domain conflict with SQLSTATE 40001 (PostgREST would retry it forever)', fn;
    END IF;
    IF position('ERRCODE = ''PT409''' IN src) = 0 THEN
      RAISE EXCEPTION 'PC-0: % does not raise its domain conflict with PT409', fn;
    END IF;
  END LOOP;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '95000000-0000-0000-0000-000000000001', true);

-- ── PC-1: token confirm, stale version ─────────────────────────────
DO $$
DECLARE v_state text; v_msg text; before_fp text; after_fp text;
BEGIN
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO before_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000001';
  BEGIN
    PERFORM public.confirm_booking_by_management_token('95500000-0000-0000-0000-000000000001', 999);
    RAISE EXCEPTION 'PC-1: stale confirm unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> 'PT409' OR v_msg <> 'booking_confirm_conflict' THEN
      RAISE EXCEPTION 'PC-1: expected PT409/booking_confirm_conflict, got %/%', v_state, v_msg;
    END IF;
  END;
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO after_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000001';
  IF after_fp <> before_fp THEN RAISE EXCEPTION 'PC-1: stale confirm mutated the booking'; END IF;
END $$;

-- ── PC-2: operator cancel, stale version ───────────────────────────
DO $$
DECLARE v_state text; v_msg text; before_fp text; after_fp text;
BEGIN
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO before_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000002';
  BEGIN
    PERFORM public.cancel_booking_for_authorized_operator(
      '95400000-0000-0000-0000-000000000002', 999, '95600000-0000-0000-0000-000000000002', 'PC stale cancel');
    RAISE EXCEPTION 'PC-2: stale cancel unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> 'PT409' OR v_msg <> 'booking_cancellation_version_conflict' THEN
      RAISE EXCEPTION 'PC-2: expected PT409/booking_cancellation_version_conflict, got %/%', v_state, v_msg;
    END IF;
  END;
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO after_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000002';
  IF after_fp <> before_fp THEN RAISE EXCEPTION 'PC-2: stale cancel mutated the booking'; END IF;
END $$;

-- ── PC-3: operator transition, stale version ───────────────────────
DO $$
DECLARE v_state text; v_msg text; before_fp text; after_fp text;
BEGIN
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO before_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000003';
  BEGIN
    PERFORM public.transition_booking_for_operator(
      '95400000-0000-0000-0000-000000000003', 999, 'confirmed', '95600000-0000-0000-0000-000000000003');
    RAISE EXCEPTION 'PC-3: stale transition unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> 'PT409' OR v_msg <> 'booking_transition_conflict' THEN
      RAISE EXCEPTION 'PC-3: expected PT409/booking_transition_conflict, got %/%', v_state, v_msg;
    END IF;
  END;
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO after_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000003';
  IF after_fp <> before_fp THEN RAISE EXCEPTION 'PC-3: stale transition mutated the booking'; END IF;
END $$;

-- ── PC-4: operator reschedule, stale version ───────────────────────
DO $$
DECLARE v_state text; v_msg text; before_fp text; after_fp text;
BEGIN
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO before_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000004';
  BEGIN
    PERFORM public.reschedule_booking_for_operator(
      '95400000-0000-0000-0000-000000000004', 999,
      date_trunc('day', now()) + interval '6 days 10 hours', '95600000-0000-0000-0000-000000000004');
    RAISE EXCEPTION 'PC-4: stale operator reschedule unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> 'PT409' OR v_msg <> 'booking_reschedule_conflict' THEN
      RAISE EXCEPTION 'PC-4: expected PT409/booking_reschedule_conflict, got %/%', v_state, v_msg;
    END IF;
  END;
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO after_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000004';
  IF after_fp <> before_fp THEN RAISE EXCEPTION 'PC-4: stale operator reschedule mutated the booking'; END IF;
END $$;

-- ── PC-5: token reschedule, stale version ──────────────────────────
DO $$
DECLARE v_state text; v_msg text; before_fp text; after_fp text;
BEGIN
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO before_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000005';
  BEGIN
    PERFORM public.reschedule_booking_by_management_token(
      '95500000-0000-0000-0000-000000000005',
      date_trunc('day', now()) + interval '6 days 12 hours', 999);
    RAISE EXCEPTION 'PC-5: stale token reschedule unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> 'PT409' OR v_msg <> 'booking_reschedule_conflict' THEN
      RAISE EXCEPTION 'PC-5: expected PT409/booking_reschedule_conflict, got %/%', v_state, v_msg;
    END IF;
  END;
  SELECT status || '|' || operation_version || '|' || scheduled_at::text INTO after_fp
    FROM public.bookings WHERE id = '95400000-0000-0000-0000-000000000005';
  IF after_fp <> before_fp THEN RAISE EXCEPTION 'PC-5: stale token reschedule mutated the booking'; END IF;
END $$;

-- ── PC-6: positive control — a valid transition still succeeds ─────
DO $$
DECLARE row_out record;
BEGIN
  SELECT * INTO row_out FROM public.transition_booking_for_operator(
    '95400000-0000-0000-0000-000000000006', 1, 'confirmed', '95600000-0000-0000-0000-000000000006');
  IF row_out.operation_version <> 2 OR row_out.status <> 'confirmed' THEN
    RAISE EXCEPTION 'PC-6: valid transition did not succeed (version %, status %)', row_out.operation_version, row_out.status;
  END IF;
END $$;

RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'postgrest-conflict-codes.local.sql: all assertions passed'; END $$;
ROLLBACK;
