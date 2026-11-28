\set ON_ERROR_STOP on

-- D-1 proof (docs/fault-precedence.md, CONFLICT C-4 / defect D-1):
-- the idempotency-replay phone comparison must treat '' and NULL as the
-- same phone, because the booking row stores the phone via
-- NULLIF(_customer_phone, '') — a stored phone is therefore never ''.
-- The TS contract already does this (src/lib/booking.functions.ts
-- normalizeFingerprintPhone / isSameBookingFingerprint); this proof pins
-- the SQL side of the same contract against
-- create_public_booking_serialized (migration 20261125050000, as amended
-- by the D-1 fix migration 20261128140000).
--
-- Slot instants are drawn from the evaluator's offered set
-- (availability_slots_authoritative): since DST-A
-- (20261127120000) admission requires offered-set membership, so
-- the original now()+offset instants -- arbitrary clock times,
-- generally not offered starts -- would be refused with
-- slot_not_offered before the fingerprint comparison is reached.
-- Each case takes the first offered start at or after its
-- original target instant; case semantics are unchanged.
--
-- Cases:
--   D1-A  create phone NULL, replay phone ''   -> must REPLAY (defect case)
--   D1-B  create phone '',   replay phone NULL -> must REPLAY (control)
--   D1-C  create phone '',   replay phone ''   -> must REPLAY (defect case:
--         byte-identical retry, rejected by the unfixed comparison because
--         the stored value is NULL, not '')
--   D1-D  create phone +15550100, replay same  -> must REPLAY (control);
--         replay +15550199                     -> must RAISE the 22023
--         mismatch (guard: normalization must not collapse real numbers)
--   D1-E  create phone NULL, replay +15550100  -> must RAISE the 22023
--         mismatch (guard: NULL is not a wildcard)
--
-- On the unfixed governing body (20261127120000, DST-A) D1-A and D1-C FAIL with
-- "[22023] Idempotency key already used for a different booking." — that
-- failure output is the D-1 reproduction. Fixtures exist only inside
-- this transaction; the runner
-- (scripts/run-d1-fingerprint-disposable.sh) rolls everything back.
BEGIN;
SET LOCAL statement_timeout = '30s';

-- ── Fixtures ─────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('99000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'd1-owner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('99100000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000001', 'd1-tenant', 'D1 tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES ('99000000-0000-0000-0000-000000000001', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES
  ('99200000-0000-0000-0000-000000000001', '99100000-0000-0000-0000-000000000001', 'D1 Staff 1');

INSERT INTO public.services (id, company_id, name, duration_minutes, capacity,
  buffer_before_min, buffer_after_min, min_notice_minutes, booking_window_days,
  cancellation_window_hours, allow_self_cancel, allow_self_reschedule,
  is_event, is_active, assignment_mode, assigned_staff_ids, allow_group, max_party_size)
VALUES
  ('99300000-0000-0000-0000-000000000001', '99100000-0000-0000-0000-000000000001', 'D1 standard', 30, 1, 0, 0, 0, 1000, 24, true, true, false, true, 'single', ARRAY['99200000-0000-0000-0000-000000000001'::uuid], false, 1);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '99200000-0000-0000-0000-000000000001'::uuid, w, '00:00', '23:59'
FROM generate_series(0, 6) AS w;

-- ── D1-A: create with phone NULL, replay with phone '' ───────────────
DO $$
DECLARE
  v_slot timestamptz := (SELECT min(x.start_at) FROM (SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 1 hours') AT TIME ZONE 'UTC')::date, 1) UNION ALL SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 1 hours') AT TIME ZONE 'UTC')::date + 1, 1)) x WHERE x.start_at >= now() + interval '3 days 1 hours');
  v_first jsonb; v_replay jsonb; v_state text; v_msg text; v_stored text;
BEGIN
  BEGIN
    v_first := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case A', 'd1-a@example.invalid', NULL, NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-a', now() + interval '2 days');
    v_replay := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case A', 'd1-a@example.invalid', '', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-a', now() + interval '2 days');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RAISE EXCEPTION 'D1-A FAILED: expected replay of the original booking, got [%] %', v_state, v_msg;
  END;
  IF v_replay ->> 'id' <> v_first ->> 'id' THEN
    RAISE EXCEPTION 'D1-A FAILED: replay returned a different booking (% vs %)', v_replay ->> 'id', v_first ->> 'id';
  END IF;
  SELECT customer_phone INTO v_stored FROM public.bookings WHERE id = (v_first ->> 'id')::uuid;
  IF v_stored IS NOT NULL THEN
    RAISE EXCEPTION 'D1-A FAILED: expected the stored phone to be NULL, got %', quote_literal(v_stored);
  END IF;
  RAISE NOTICE 'D1-A ok: NULL-phone original replays for an empty-string retry';
END $$;

-- ── D1-B: create with phone '', replay with phone NULL (control) ─────
DO $$
DECLARE
  v_slot timestamptz := (SELECT min(x.start_at) FROM (SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 3 hours') AT TIME ZONE 'UTC')::date, 1) UNION ALL SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 3 hours') AT TIME ZONE 'UTC')::date + 1, 1)) x WHERE x.start_at >= now() + interval '3 days 3 hours');
  v_first jsonb; v_replay jsonb; v_state text; v_msg text; v_stored text;
BEGIN
  BEGIN
    v_first := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case B', 'd1-b@example.invalid', '', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-b', now() + interval '2 days');
    v_replay := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case B', 'd1-b@example.invalid', NULL, NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-b', now() + interval '2 days');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RAISE EXCEPTION 'D1-B FAILED: expected replay of the original booking, got [%] %', v_state, v_msg;
  END;
  IF v_replay ->> 'id' <> v_first ->> 'id' THEN
    RAISE EXCEPTION 'D1-B FAILED: replay returned a different booking (% vs %)', v_replay ->> 'id', v_first ->> 'id';
  END IF;
  SELECT customer_phone INTO v_stored FROM public.bookings WHERE id = (v_first ->> 'id')::uuid;
  IF v_stored IS NOT NULL THEN
    RAISE EXCEPTION 'D1-B FAILED: an empty-string phone must be stored as NULL (NULLIF), got %', quote_literal(v_stored);
  END IF;
  RAISE NOTICE 'D1-B ok: empty-string original (stored NULL) replays for a NULL retry';
END $$;

-- ── D1-C: create with phone '', replay with phone '' ─────────────────
DO $$
DECLARE
  v_slot timestamptz := (SELECT min(x.start_at) FROM (SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 5 hours') AT TIME ZONE 'UTC')::date, 1) UNION ALL SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 5 hours') AT TIME ZONE 'UTC')::date + 1, 1)) x WHERE x.start_at >= now() + interval '3 days 5 hours');
  v_first jsonb; v_replay jsonb; v_state text; v_msg text;
BEGIN
  BEGIN
    v_first := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case C', 'd1-c@example.invalid', '', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-c', now() + interval '2 days');
    v_replay := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case C', 'd1-c@example.invalid', '', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-c', now() + interval '2 days');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RAISE EXCEPTION 'D1-C FAILED: expected replay of the original booking, got [%] %', v_state, v_msg;
  END;
  IF v_replay ->> 'id' <> v_first ->> 'id' THEN
    RAISE EXCEPTION 'D1-C FAILED: replay returned a different booking (% vs %)', v_replay ->> 'id', v_first ->> 'id';
  END IF;
  RAISE NOTICE 'D1-C ok: byte-identical empty-string retry replays';
END $$;

-- ── D1-D: real phone — same replays, different raises (guards) ───────
DO $$
DECLARE
  v_slot timestamptz := (SELECT min(x.start_at) FROM (SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 7 hours') AT TIME ZONE 'UTC')::date, 1) UNION ALL SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 7 hours') AT TIME ZONE 'UTC')::date + 1, 1)) x WHERE x.start_at >= now() + interval '3 days 7 hours');
  v_first jsonb; v_replay jsonb; v_state text; v_msg text;
BEGIN
  BEGIN
    v_first := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case D', 'd1-d@example.invalid', '+15550100', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-d', now() + interval '2 days');
    v_replay := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case D', 'd1-d@example.invalid', '+15550100', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-d', now() + interval '2 days');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RAISE EXCEPTION 'D1-D FAILED: expected replay of the original booking, got [%] %', v_state, v_msg;
  END;
  IF v_replay ->> 'id' <> v_first ->> 'id' THEN
    RAISE EXCEPTION 'D1-D FAILED: replay returned a different booking (% vs %)', v_replay ->> 'id', v_first ->> 'id';
  END IF;

  BEGIN
    PERFORM public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case D', 'd1-d@example.invalid', '+15550199', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-d', now() + interval '2 days');
    RAISE EXCEPTION 'D1-D FAILED: a different-phone replay unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'D1-%' THEN RAISE; END IF;
    IF v_state <> '22023' OR v_msg <> 'Idempotency key already used for a different booking.' THEN
      RAISE EXCEPTION 'D1-D FAILED: expected the 22023 fingerprint mismatch, got [%] %', v_state, v_msg;
    END IF;
  END;
  RAISE NOTICE 'D1-D ok: same real phone replays; a different real phone still raises the mismatch';
END $$;

-- ── D1-E: create with phone NULL, replay with a real phone (guard) ───
DO $$
DECLARE
  v_slot timestamptz := (SELECT min(x.start_at) FROM (SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 9 hours') AT TIME ZONE 'UTC')::date, 1) UNION ALL SELECT start_at FROM public.availability_slots_authoritative('99100000-0000-0000-0000-000000000001'::uuid, '99300000-0000-0000-0000-000000000001'::uuid, '99200000-0000-0000-0000-000000000001'::uuid, ((now() + interval '3 days 9 hours') AT TIME ZONE 'UTC')::date + 1, 1)) x WHERE x.start_at >= now() + interval '3 days 9 hours');
  v_first jsonb; v_state text; v_msg text;
BEGIN
  BEGIN
    v_first := public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case E', 'd1-e@example.invalid', NULL, NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-e', now() + interval '2 days');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RAISE EXCEPTION 'D1-E FAILED: the original create failed, got [%] %', v_state, v_msg;
  END;

  BEGIN
    PERFORM public.create_public_booking_serialized(
      '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
      '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
      v_slot, 'D1 Case E', 'd1-e@example.invalid', '+15550100', NULL, 1,
      '{}'::jsonb, NULL, 'd1-case-e', now() + interval '2 days');
    RAISE EXCEPTION 'D1-E FAILED: a NULL original replayed for a real-phone retry (NULL treated as wildcard)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_msg LIKE 'D1-%' THEN RAISE; END IF;
    IF v_state <> '22023' OR v_msg <> 'Idempotency key already used for a different booking.' THEN
      RAISE EXCEPTION 'D1-E FAILED: expected the 22023 fingerprint mismatch, got [%] %', v_state, v_msg;
    END IF;
  END;
  RAISE NOTICE 'D1-E ok: NULL is not a wildcard — a real-phone retry against a NULL original raises the mismatch';
END $$;

ROLLBACK;

SELECT 'D1_FINGERPRINT_OK' AS result;
