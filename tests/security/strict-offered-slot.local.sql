-- Strict offered-slot admission (DST-A fix, migration 20261127120000).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- DST-A (owner decision 2026-11-27, Option A): a booking or reschedule
-- is admitted only when its exact submitted instant equals a slot start
-- returned by availability_slots_authoritative() for the relevant
-- company, service, staff member and party size. Arithmetic
-- availability alone must never admit an unoffered slot. The DST cases
-- themselves (fall-back / spring-forward) live in
-- dst-admission.local.sql (DA-1..DA-5); this file proves the rule at
-- every other entry point the migration binds:
--
--   SO-1  staff modes: a booking pinned to staff B at an instant
--         offered only on staff A's grid is refused slot_not_offered;
--         the same instant admits for A; B admits on B's own grid.
--   SO-2  idempotency: a replay of an admitted booking returns it even
--         though its slot is no longer offered; a different-key
--         duplicate collapses to it; a slot_not_offered refusal does
--         not burn its idempotency key.
--   SO-3  reschedules: token and operator reschedule onto an
--         unoffered instant are refused slot_not_offered with the
--         booking fingerprint unchanged; onto an offered instant they
--         succeed; a no-change token reschedule succeeds (its own
--         occupancy hides the instant in the offered set); an operator
--         operation replay returns the moved row without re-validating
--         the (unoffered) replayed target.
--   SO-4  waitlist: accepting an offer for a released OFFERED slot
--         admits through the public path; a waitlist admission at an
--         unoffered instant is refused slot_not_offered.
--   SO-5  recurrence: a series whose siblings land on offered
--         instants admits all of them; a series whose siblings land
--         on days the staff member is unavailable records per-sibling
--         rejections with reasons (the preserved series semantics —
--         no new recurrence policy).
--   SO-6  reschedule self-exclusion (REVISED by the owner decision
--         2026-11-28, "Let the booking ignore itself", migration
--         20261128090000; originally proven 2026-11-27 with the
--         opposite outcome under the DST-A literal rule): a booking
--         rescheduled to an instant that is ON-grid and available
--         only because its own occupancy is excluded now SUCCEEDS on
--         BOTH reschedule paths -- the offered set is computed with
--         the booking itself excluded (exclusion-aware evaluator), so
--         the picker and the mutation agree. A no-change reschedule
--         is validated against that same set and succeeds; the F-H1
--         version-1 no-change case is proven separately in
--         fh1-no-change-reschedule.local.sql. (A different
--         service/duration variant is not expressible: neither
--         reschedule RPC accepts a service or duration parameter.)
--         The ten-case matrix for the new contract lives in
--         reschedule-self-exclusion.local.sql (SE-1..SE-10).
--
-- Refusal shape asserted throughout: SQLSTATE P0001, message
-- 'slot_not_offered' — distinguishable from the arithmetic refusal
-- ('That time is no longer available.', also P0001). Every unoffered
-- target below is chosen arithmetically FREE (the evaluator passes),
-- so the offered-set check is provably the refusing layer.
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '60s';

-- ── Fixtures ────────────────────────────────────────────────────────
-- Company timezone is UTC so the grid arithmetic is transparent here;
-- DST behaviour is DA-1..DA-5's job. Test date D = current_date + 10.
-- Staff A works 00:00-23:59 (grid :00/:15/:30/:45). Staff B works
-- 09:05-17:00 (grid :05/:20/:35/:50). Staff C works only D's weekday.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('96000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'so-owner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES ('96100000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-000000000001', 'strict-offered', 'Strict offered tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES ('96000000-0000-0000-0000-000000000001', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name) VALUES
  ('96200000-0000-0000-0000-000000000001', '96100000-0000-0000-0000-000000000001', 'SO Staff A'),
  ('96200000-0000-0000-0000-000000000002', '96100000-0000-0000-0000-000000000001', 'SO Staff B'),
  ('96200000-0000-0000-0000-000000000003', '96100000-0000-0000-0000-000000000001', 'SO Staff C');

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES
  ('96300000-0000-0000-0000-000000000001', '96100000-0000-0000-0000-000000000001', 'SO service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['96200000-0000-0000-0000-000000000001'::uuid, '96200000-0000-0000-0000-000000000002'::uuid]),
  ('96300000-0000-0000-0000-000000000002', '96100000-0000-0000-0000-000000000001', 'SO weekday service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['96200000-0000-0000-0000-000000000003'::uuid]);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '96200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '96200000-0000-0000-0000-000000000002', w, time '09:05', time '17:00' FROM generate_series(0, 6) AS w;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
VALUES ('96200000-0000-0000-0000-000000000003',
        EXTRACT(DOW FROM (current_date + 10))::smallint, time '00:00', time '23:59');

-- ── SO-1: staff modes ───────────────────────────────────────────────
DO $$
DECLARE
  d date := current_date + 10;
  t0915 timestamptz := ((current_date + 10)::timestamp + time '09:15') AT TIME ZONE 'UTC';
  t0920 timestamptz := ((current_date + 10)::timestamp + time '09:20') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; admitted boolean;
BEGIN
  -- Premise: 09:15 is offered for A, not for B; 09:20 is offered for B.
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', d, 1) WHERE start_at = t0915) THEN
    RAISE EXCEPTION 'SO-1 premise: 09:15 not offered for staff A';
  END IF;
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000002', d, 1) WHERE start_at = t0915) THEN
    RAISE EXCEPTION 'SO-1 premise: 09:15 unexpectedly offered for staff B';
  END IF;

  -- Pinned to A at 09:15: admitted.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t0915, 'Pinned A', 'so-a@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-a-0915',
    t0915 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'SO-1: admission for staff A at an A-offered instant was refused: %', res;
  END IF;

  -- Pinned to B at 09:15: arithmetically free for B, but not on B's
  -- offered grid -> slot_not_offered, and no row is left behind.
  admitted := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.create_public_booking_serialized(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000002', ARRAY['96200000-0000-0000-0000-000000000002'::uuid],
      t0915, 'Pinned B', 'so-b@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-b-0915',
      t0915 - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF admitted THEN
    RAISE EXCEPTION 'SO-1: booking pinned to staff B at an A-only instant was ADMITTED';
  END IF;
  IF state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SO-1: expected slot_not_offered/P0001, got % / %', state, err;
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE idempotency_key = 'so-b-0915') THEN
    RAISE EXCEPTION 'SO-1: refused admission left a booking row behind';
  END IF;

  -- Pinned to B at 09:20 (B's own grid): admitted — B is not broken,
  -- only the unoffered instant was refused.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000002', ARRAY['96200000-0000-0000-0000-000000000002'::uuid],
    t0920, 'Pinned B', 'so-b@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-b-0920',
    t0920 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'SO-1: admission for staff B at a B-offered instant was refused: %', res;
  END IF;
END $$;

-- ── SO-2: idempotent replay + key not burned ────────────────────────
DO $$
DECLARE
  t1100 timestamptz := ((current_date + 10)::timestamp + time '11:00') AT TIME ZONE 'UTC';
  t1207 timestamptz := ((current_date + 10)::timestamp + time '12:07') AT TIME ZONE 'UTC';
  t1215 timestamptz := ((current_date + 10)::timestamp + time '12:15') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; admitted boolean; xid uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1100, 'Idem', 'so-idem@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-idem-1',
    t1100 - interval '24 hours') INTO res;
  xid := (res->>'id')::uuid;
  IF xid IS NULL THEN
    RAISE EXCEPTION 'SO-2: initial offered admission was refused: %', res;
  END IF;

  -- Identical replay: the slot is now occupied (by this very booking)
  -- and therefore no longer offered — the replay must still return it.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1100, 'Idem', 'so-idem@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-idem-1',
    t1100 - interval '24 hours') INTO res;
  IF (res->>'id')::uuid <> xid THEN
    RAISE EXCEPTION 'SO-2: idempotent replay did not return the original booking: %', res;
  END IF;

  -- Different key, same submission identity: the duplicate collapse
  -- also precedes the offered-set check and returns the original.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1100, 'Idem', 'so-idem@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-idem-2',
    t1100 - interval '24 hours') INTO res;
  IF (res->>'id')::uuid <> xid THEN
    RAISE EXCEPTION 'SO-2: duplicate submission did not collapse to the original booking: %', res;
  END IF;
  IF (SELECT count(*) FROM public.bookings
      WHERE company_id = '96100000-0000-0000-0000-000000000001' AND scheduled_at = t1100) <> 1 THEN
    RAISE EXCEPTION 'SO-2: replay/collapse created extra booking rows';
  END IF;

  -- A slot_not_offered refusal must not burn its idempotency key: the
  -- same key at an offered instant admits afterwards.
  admitted := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.create_public_booking_serialized(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
      t1207, 'Burn', 'so-burn@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-burn-1',
      t1207 - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF admitted OR state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SO-2: off-grid admission was not refused slot_not_offered (admitted %, % / %)', admitted, state, err;
  END IF;
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1215, 'Burn', 'so-burn@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-burn-1',
    t1215 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'SO-2: retry with the refused key at an offered instant was refused: %', res;
  END IF;
END $$;

-- ── SO-3a: token reschedule ─────────────────────────────────────────
DO $$
DECLARE
  t1300 timestamptz := ((current_date + 10)::timestamp + time '13:00') AT TIME ZONE 'UTC';
  t1307 timestamptz := ((current_date + 10)::timestamp + time '13:07') AT TIME ZONE 'UTC';
  t1330 timestamptz := ((current_date + 10)::timestamp + time '13:30') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; succeeded boolean; bk uuid; tok uuid := '96500000-0000-0000-0000-000000000001';
  before_fp text;
BEGIN
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1300, 'Mover', 'so-mover@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-rs-1',
    t1300 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SO-3a: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
  INTO before_fp FROM public.bookings WHERE id = bk;

  -- Onto an unoffered instant (arithmetically free — the booking's own
  -- occupancy is excluded by the reschedule evaluator): refused.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(tok, t1307) INTO res;
    succeeded := (res->>'ok')::boolean;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SO-3a: token reschedule onto an unoffered instant was not refused slot_not_offered (ok %, % / %)', succeeded, state, err;
  END IF;
  IF (SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
      FROM public.bookings WHERE id = bk) <> before_fp THEN
    RAISE EXCEPTION 'SO-3a: refused reschedule mutated the booking';
  END IF;

  -- Onto an offered instant: succeeds and moves the booking.
  SELECT public.reschedule_booking_by_management_token(tok, t1330) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SO-3a: token reschedule onto an offered instant was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1330 THEN
    RAISE EXCEPTION 'SO-3a: booking did not move to the offered instant';
  END IF;

  -- No-change reschedule: under the 2026-11-28 self-exclusion rule
  -- the booking's own instant is offered in the self-excluded set, so
  -- the move validates and succeeds (before the decision it succeeded
  -- through the no-change exemption, which the decision removed).
  SELECT public.reschedule_booking_by_management_token(tok, t1330) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SO-3a: no-change token reschedule was refused: %', res;
  END IF;
END $$;

-- ── SO-3b: operator reschedule ──────────────────────────────────────
DO $$
DECLARE
  t1400 timestamptz := ((current_date + 10)::timestamp + time '14:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1400, 'OpMover', 'so-opmover@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-rs-2',
    t1400 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SO-3b: setup admission was refused: %', res;
  END IF;
  PERFORM set_config('so.bk2', bk::text, true);
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '96000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('so.bk2')::uuid;
  t1407 timestamptz := ((current_date + 10)::timestamp + time '14:07') AT TIME ZONE 'UTC';
  t1430 timestamptz := ((current_date + 10)::timestamp + time '14:30') AT TIME ZONE 'UTC';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  -- Onto an unoffered instant: refused slot_not_offered.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      bk, 1, t1407, '96700000-0000-0000-0000-000000000001');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SO-3b: operator reschedule onto an unoffered instant was not refused slot_not_offered (ok %, % / %)', succeeded, state, err;
  END IF;

  -- Onto an offered instant: succeeds, demotes to pending, bumps version.
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
    bk, 1, t1430, '96700000-0000-0000-0000-000000000002');
  IF row_out.scheduled_at <> t1430 OR row_out.operation_version <> 2 OR row_out.status <> 'pending' THEN
    RAISE EXCEPTION 'SO-3b: operator reschedule onto an offered instant misbehaved: %', row_out;
  END IF;

  -- Operation replay: same operation id, stale version, IDENTICAL
  -- payload — the replay short-circuit returns the moved row without
  -- re-validating anything (20261216120000 operation identity).
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
    bk, 1, t1430, '96700000-0000-0000-0000-000000000002');
  IF row_out.scheduled_at <> t1430 OR row_out.operation_version <> 2 THEN
    RAISE EXCEPTION 'SO-3b: operator operation replay did not return the moved row: %', row_out;
  END IF;
  -- Conflicting reuse: same operation id, UNOFFERED different target —
  -- deliberate booking_reschedule_operation_conflict (23505), and the
  -- conflict check precedes slot validation, so it is never
  -- slot_not_offered and never a silent replay.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      bk, 1, t1407, '96700000-0000-0000-0000-000000000002');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> '23505' OR err <> 'booking_reschedule_operation_conflict' THEN
    RAISE EXCEPTION 'SO-3b: conflicting operation reuse was not refused (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('so.bk2')::uuid;
  t1430 timestamptz := ((current_date + 10)::timestamp + time '14:30') AT TIME ZONE 'UTC';
BEGIN
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1430 THEN
    RAISE EXCEPTION 'SO-3b: booking did not end on the offered instant';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events
      WHERE booking_id = bk AND previous_version = 1 AND next_version = 2 AND actor_kind = 'operator') <> 1 THEN
    RAISE EXCEPTION 'SO-3b: expected exactly one operator audit event for the accepted move';
  END IF;
END $$;

-- ── SO-4: waitlist accept + unoffered waitlist admission ────────────
DO $$
DECLARE
  t1500 timestamptz := ((current_date + 10)::timestamp + time '15:00') AT TIME ZONE 'UTC';
  t1537 timestamptz := ((current_date + 10)::timestamp + time '15:37') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; admitted boolean; bk uuid; offer jsonb;
BEGIN
  -- A booking at an offered instant, then cancelled: the slot is
  -- released and offered to a waiter.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1500, 'Freed', 'so-freed@example.invalid', '+12125550171', NULL, 1, '{}'::jsonb, NULL, 'so-wl-1',
    t1500 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SO-4: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings
  SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'Operator cancel', updated_at = now()
  WHERE id = bk;
  IF NOT EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id = bk AND status = 'open') THEN
    RAISE EXCEPTION 'SO-4: cancellation did not record an open released slot';
  END IF;

  INSERT INTO public.waitlist (id, company_id, service_id, staff_id, customer_name, customer_email,
    customer_phone, notify_token, status, party_size)
  VALUES ('96600000-0000-0000-0000-000000000001', '96100000-0000-0000-0000-000000000001',
    '96300000-0000-0000-0000-000000000001', '96200000-0000-0000-0000-000000000001',
    'Waiter One', 'so-waiter@example.invalid', '+12125550172', 'so-wait-token-1', 'waiting', 1);

  SELECT public.offer_waitlist_slot(
    '96600000-0000-0000-0000-000000000001', bk, '96100000-0000-0000-0000-000000000001',
    'sms', '+12125550172', 'so-waiter@example.invalid', 'twilio', 'so-wl-offer-1', '{}'::jsonb,
    now() + interval '15 minutes') INTO offer;
  IF NOT (offer->>'offered')::boolean THEN
    RAISE EXCEPTION 'SO-4: offer for the released offered slot was refused: %', offer;
  END IF;

  -- Accept: admission through the public wrapper at the freed instant,
  -- exactly the call the waitlist accept path makes. The freed instant
  -- was offered (and is free again), so it admits.
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1500, 'Waiter One', 'so-waiter@example.invalid', '+12125550172', NULL, 1, '{}'::jsonb, NULL, 'so-wl-accept-1',
    t1500 - interval '24 hours') INTO res;
  IF res->>'id' IS NULL THEN
    RAISE EXCEPTION 'SO-4: waitlist accept at the released offered slot was refused: %', res;
  END IF;

  -- A waitlist admission at an unoffered instant (arithmetically free)
  -- is refused slot_not_offered.
  admitted := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.create_public_booking_serialized(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
      t1537, 'Waiter Two', 'so-waiter2@example.invalid', '+12125550173', NULL, 1, '{}'::jsonb, NULL, 'so-wl-2',
      t1537 - interval '24 hours') INTO res;
    admitted := res->>'id' IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF admitted OR state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SO-4: waitlist admission at an unoffered instant was not refused slot_not_offered (admitted %, % / %)', admitted, state, err;
  END IF;
END $$;

-- ── SO-5: recurrence through the series RPC ─────────────────────────
DO $$
DECLARE
  t1600 timestamptz := ((current_date + 10)::timestamp + time '16:00') AT TIME ZONE 'UTC';
  t1700 timestamptz := ((current_date + 10)::timestamp + time '17:00') AT TIME ZONE 'UTC';
  res jsonb; parent uuid;
BEGIN
  -- All siblings land on offered instants (weekly steps, same grid):
  -- parent + 2 siblings admitted, outcomes reported per sibling.
  SELECT public.create_public_booking_series(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1600, 'Series', 'so-series@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-series-1',
    t1600 - interval '24 hours', 2, 7) INTO res;
  parent := (res->>'id')::uuid;
  IF parent IS NULL THEN
    RAISE EXCEPTION 'SO-5: series parent was refused: %', res;
  END IF;
  IF (res->'recurrence'->>'admitted')::int <> 2 OR (res->'recurrence'->>'rejected')::int <> 0 THEN
    RAISE EXCEPTION 'SO-5: weekly series did not admit both siblings: %', res->'recurrence';
  END IF;
  IF (SELECT count(*) FROM public.bookings
      WHERE recurrence_parent_id = parent AND company_id = '96100000-0000-0000-0000-000000000001') <> 2 THEN
    RAISE EXCEPTION 'SO-5: admitted siblings are not linked to the parent';
  END IF;

  -- Daily steps onto weekdays staff C does not work: the siblings are
  -- not offered (nor arithmetically available) — the preserved series
  -- semantics record each as rejected WITH a reason; the parent still
  -- admits and nothing is silently dropped.
  SELECT public.create_public_booking_series(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000002',
    '96200000-0000-0000-0000-000000000003', ARRAY['96200000-0000-0000-0000-000000000003'::uuid],
    t1700, 'Weekday Series', 'so-series2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-series-2',
    t1700 - interval '24 hours', 2, 1) INTO res;
  parent := (res->>'id')::uuid;
  IF parent IS NULL THEN
    RAISE EXCEPTION 'SO-5: weekday series parent was refused: %', res;
  END IF;
  IF (res->'recurrence'->>'admitted')::int <> 0 OR (res->'recurrence'->>'rejected')::int <> 2 THEN
    RAISE EXCEPTION 'SO-5: weekday series did not record both sibling rejections: %', res->'recurrence';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(res->'recurrence'->'siblings') sib
    WHERE sib->>'status' <> 'rejected' OR sib->>'reason' IS NULL
  ) THEN
    RAISE EXCEPTION 'SO-5: a rejected sibling carries no reason: %', res->'recurrence';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings
             WHERE service_id = '96300000-0000-0000-0000-000000000002'
               AND scheduled_at IN (t1700 + interval '1 day', t1700 + interval '2 days')) THEN
    RAISE EXCEPTION 'SO-5: a rejected sibling left a booking row behind';
  END IF;
END $$;

-- ── SO-6a: self-exclusion, token reschedule ─────────────────────────
DO $$
DECLARE
  d date := current_date + 10;
  t1800 timestamptz := ((current_date + 10)::timestamp + time '18:00') AT TIME ZONE 'UTC';
  t1815 timestamptz := ((current_date + 10)::timestamp + time '18:15') AT TIME ZONE 'UTC';
  t1830 timestamptz := ((current_date + 10)::timestamp + time '18:30') AT TIME ZONE 'UTC';
  res jsonb; bk uuid; tok uuid := '96500000-0000-0000-0000-000000000002';
BEGIN
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1800, 'SelfX', 'so-selfx@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-rs-3',
    t1800 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SO-6a: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  -- Premise 1: WITH self-exclusion the arithmetic evaluator ADMITS
  -- 18:15 -- the target is free but for the booking's own occupancy.
  IF NOT public.is_booking_slot_available_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      ARRAY['96200000-0000-0000-0000-000000000001'::uuid], t1815, 1, bk) THEN
    RAISE EXCEPTION 'SO-6a premise: evaluator with self-exclusion refuses 18:15';
  END IF;
  -- Premise 2: WITHOUT exclusion the evaluator refuses 18:15 -- the
  -- booking's own occupancy is provably the only blocker.
  IF public.is_booking_slot_available_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      ARRAY['96200000-0000-0000-0000-000000000001'::uuid], t1815, 1, NULL) THEN
    RAISE EXCEPTION 'SO-6a premise: evaluator without exclusion unexpectedly admits 18:15';
  END IF;
  -- Premise 3: the five-argument offered set (public discovery and
  -- admission semantics -- UNCHANGED by the decision) still hides
  -- 18:15 behind the booking's occupancy.
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', d, 1) WHERE start_at = t1815) THEN
    RAISE EXCEPTION 'SO-6a premise: 18:15 unexpectedly in the five-argument offered set';
  END IF;
  -- Premise 4: the six-argument offered set (reschedule semantics,
  -- self excluded) OFFERS both 18:15 and the booking's own 18:00.
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1815) THEN
    RAISE EXCEPTION 'SO-6a premise: 18:15 not offered in the self-excluded set';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      '96200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1800) THEN
    RAISE EXCEPTION 'SO-6a premise: own instant 18:00 not offered in the self-excluded set';
  END IF;

  -- The move into own occupancy now SUCCEEDS (owner decision
  -- 2026-11-28) and lands exactly on 18:15.
  SELECT public.reschedule_booking_by_management_token(tok, t1815) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SO-6a: token reschedule into own occupancy was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1815 THEN
    RAISE EXCEPTION 'SO-6a: booking did not move to 18:15';
  END IF;

  -- A further real move onto the offered 18:30 succeeds.
  SELECT public.reschedule_booking_by_management_token(tok, t1830) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SO-6a: token reschedule onto offered 18:30 was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1830 THEN
    RAISE EXCEPTION 'SO-6a: booking did not move to 18:30';
  END IF;

  -- No-change reschedule at 18:30: validated against the self-excluded
  -- offered set (no exemption remains) and succeeds.
  SELECT public.reschedule_booking_by_management_token(tok, t1830) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SO-6a: no-change token reschedule was refused: %', res;
  END IF;
END $$;

-- ── SO-6b: self-exclusion edge, operator reschedule ─────────────────
DO $$
DECLARE
  t1900 timestamptz := ((current_date + 10)::timestamp + time '19:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
    '96200000-0000-0000-0000-000000000001', ARRAY['96200000-0000-0000-0000-000000000001'::uuid],
    t1900, 'SelfXOp', 'so-selfxop@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'so-rs-4',
    t1900 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SO-6b: setup admission was refused: %', res;
  END IF;
  PERFORM set_config('so.bk3', bk::text, true);
  PERFORM set_config('so.bk3fp', (
    SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
           || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
    FROM public.bookings WHERE id = bk), true);
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '96000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('so.bk3')::uuid;
  t1915 timestamptz := ((current_date + 10)::timestamp + time '19:15') AT TIME ZONE 'UTC';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  -- Premise: the evaluator admits 19:15 only with self-exclusion.
  IF NOT public.is_booking_slot_available_authoritative(
      '96100000-0000-0000-0000-000000000001', '96300000-0000-0000-0000-000000000001',
      ARRAY['96200000-0000-0000-0000-000000000001'::uuid], t1915, 1, bk) THEN
    RAISE EXCEPTION 'SO-6b premise: evaluator with self-exclusion refuses 19:15';
  END IF;

  -- The move into own occupancy now SUCCEEDS (owner decision
  -- 2026-11-28): lands on 19:15, demotes to pending, bumps version.
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
    bk, 1, t1915, '96700000-0000-0000-0000-000000000011');
  IF row_out.scheduled_at <> t1915 OR row_out.operation_version <> 2 OR row_out.status <> 'pending' THEN
    RAISE EXCEPTION 'SO-6b: operator reschedule into own occupancy misbehaved: %', row_out;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('so.bk3')::uuid;
  before_fp text := current_setting('so.bk3fp');
BEGIN
  -- The accepted move is fully recorded: new instant, version 2,
  -- exactly one operator audit event (1 -> 2). The setup fingerprint
  -- (before_fp) is retained above to prove the state actually changed.
  IF before_fp IS NULL THEN
    RAISE EXCEPTION 'SO-6b: setup fingerprint missing';
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <>
     ((current_date + 10)::timestamp + time '19:15') AT TIME ZONE 'UTC' THEN
    RAISE EXCEPTION 'SO-6b: booking did not end on 19:15';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events
      WHERE booking_id = bk AND previous_version = 1 AND next_version = 2 AND actor_kind = 'operator') <> 1 THEN
    RAISE EXCEPTION 'SO-6b: expected exactly one operator audit event for the accepted move';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '96000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('so.bk3')::uuid;
  t1915 timestamptz := ((current_date + 10)::timestamp + time '19:15') AT TIME ZONE 'UTC';
  row_out record;
BEGIN
  -- No-change operator reschedule at the current instant (19:15,
  -- version 2 after the accepted move above): validated against the
  -- self-excluded offered set -- no exemption remains -- and succeeds;
  -- the operator path records the transition (version 3), as it
  -- always has for this path.
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
    bk, 2, t1915, '96700000-0000-0000-0000-000000000012');
  IF row_out.scheduled_at <> t1915 OR row_out.operation_version <> 3 THEN
    RAISE EXCEPTION 'SO-6b: no-change operator reschedule misbehaved: %', row_out;
  END IF;
END $$;

RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'strict-offered-slot.local.sql: all assertions passed'; END $$;
ROLLBACK;
