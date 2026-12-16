-- Reschedule self-exclusion contract (owner decision 2026-11-28,
-- "Let the booking ignore itself"; migration
-- 20261128090000_reschedule_offered_set_self_exclusion.sql).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- The ten discriminating cases for the revised contract. Picker =
-- the parity set reschedule_offered_slots_authoritative (WS11,
-- 20261128100000: the primary-staff self-excluded offered set
-- intersected with the all-assignee arithmetic check -- the set the
-- operator endpoint getRescheduleOfferedSlots serves). WS12
-- (20261128110000): the endpoint serves that set through the
-- protected RPC get_reschedule_offered_slots_for_operator, which
-- composes it inside SQL after authorizing the caller; the proofs
-- here keep exercising the set itself (as the owner) and the two
-- reschedule RPCs, and the RPC's own authorization matrix is proven
-- in reschedule-offered-context.local.sql (RC-1..RC-12). Mutation =
-- the two reschedule RPCs, which re-validate against the identical
-- semantics under their locks.
--
--   SE-1  a booking's own current occupancy does not block its
--         reschedule options or its move (token path).
--   SE-2  a DIFFERENT booking occupying the target slot still blocks
--         it: absent from the self-excluded options, refused at
--         mutation, fingerprint unchanged.
--   SE-3  a slot offered at calculation time but taken by another
--         booking before the mutation is rejected at mutation time.
--   SE-4  that rejection leaves zero lifecycle residue: no event, no
--         version increment, no move (asserted with SE-3).
--   SE-5  a stale expected version is rejected (PT409) on BOTH
--         reschedule paths, with no writes.
--   SE-6  duplicate operation IDs on the operator path are
--         idempotent: the replay returns the original outcome and
--         exactly one audit event exists.
--   SE-7  multi-staff assignments (REVISED WS11): the parity picker
--         set follows BOTH mutation layers, so a non-primary
--         assignee's time off removes the instant from the picker
--         too (no false offers), and the mutation still refuses it.
--         (WS10 asserted the opposite split -- picker offered,
--         mutation refused; that split was the defect WS11 fixed.)
--   SE-8  company-local dates + DST: on the Toronto fall-back day the
--         self-excluded picker and the mutation agree -- the offered
--         01:30 EST instant is reachable, the non-offered 01:30 EDT
--         showing is refused slot_not_offered.
--   SE-9  tenant isolation of the data path: another tenant's owner
--         is neither a member nor a bookings.edit holder here; the
--         exclusion-aware slots function is callable by NO client
--         role (WS12 revision — WS10/WS11 asserted authenticated-
--         only execution) and the offered-set helper is not
--         directly callable at all.
--   SE-10 the exclusion-aware slots function returns timestamps and
--         a schedule version only -- no customer PII columns exist
--         in its result shape.
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '60s';

-- ── Fixtures ────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('97000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'se-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('97000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'se-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('97000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'se-owner-tor@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('97100000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000001', 'self-exclusion', 'Self exclusion tenant', 'UTC', true),
  ('97100000-0000-0000-0000-000000000002', '97000000-0000-0000-0000-000000000002', 'self-exclusion-b', 'Self exclusion tenant B', 'UTC', true),
  ('97100000-0000-0000-0000-000000000003', '97000000-0000-0000-0000-000000000003', 'self-exclusion-tor', 'Self exclusion Toronto', 'America/Toronto', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('97000000-0000-0000-0000-000000000001', 'owner'),
  ('97000000-0000-0000-0000-000000000002', 'owner'),
  ('97000000-0000-0000-0000-000000000003', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name) VALUES
  ('97200000-0000-0000-0000-000000000001', '97100000-0000-0000-0000-000000000001', 'SE Staff A'),
  ('97200000-0000-0000-0000-000000000002', '97100000-0000-0000-0000-000000000001', 'SE Staff B'),
  ('97200000-0000-0000-0000-000000000003', '97100000-0000-0000-0000-000000000003', 'SE Staff T');

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES
  ('97300000-0000-0000-0000-000000000001', '97100000-0000-0000-0000-000000000001', 'SE service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid]),
  ('97300000-0000-0000-0000-000000000002', '97100000-0000-0000-0000-000000000003', 'SE Toronto service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['97200000-0000-0000-0000-000000000003'::uuid]);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '97200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '97200000-0000-0000-0000-000000000002', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '97200000-0000-0000-0000-000000000003', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

-- ── SE-1: own occupancy does not block options or the move ──────────
DO $$
DECLARE
  d date := current_date + 10;
  t1000 timestamptz := ((current_date + 10)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  t1015 timestamptz := ((current_date + 10)::timestamp + time '10:15') AT TIME ZONE 'UTC';
  res jsonb; bk uuid; tok uuid := '97500000-0000-0000-0000-000000000001';
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1000, 'SE One', 'se-1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-1',
    t1000 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-1: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  -- Picker semantics: the public five-argument set hides 10:15 behind
  -- the booking's own occupancy; the self-excluded set offers it.
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1) WHERE start_at = t1015) THEN
    RAISE EXCEPTION 'SE-1 premise: 10:15 unexpectedly in the public offered set';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1015) THEN
    RAISE EXCEPTION 'SE-1: 10:15 not offered in the self-excluded set';
  END IF;

  -- Mutation agrees: the move succeeds and lands on 10:15.
  SELECT public.reschedule_booking_by_management_token(tok, t1015) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SE-1: token reschedule into own occupancy was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1015 THEN
    RAISE EXCEPTION 'SE-1: booking did not move to 10:15';
  END IF;
END $$;

-- ── SE-2: a different booking occupying the target still blocks ─────
DO $$
DECLARE
  d date := current_date + 10;
  t1100 timestamptz := ((current_date + 10)::timestamp + time '11:00') AT TIME ZONE 'UTC';
  t1130 timestamptz := ((current_date + 10)::timestamp + time '11:30') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; succeeded boolean; bk uuid; tok uuid := '97500000-0000-0000-0000-000000000002';
  before_fp text;
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1100, 'SE Two X', 'se-2x@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-2x',
    t1100 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-2: setup admission (X) was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1130, 'SE Two Y', 'se-2y@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-2y',
    t1130 - interval '24 hours') INTO res;
  IF (res->>'id') IS NULL THEN
    RAISE EXCEPTION 'SE-2: setup admission (Y) was refused: %', res;
  END IF;

  -- Picker: 11:30 is NOT in X's self-excluded options -- only X itself
  -- is excluded, never Y.
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1130) THEN
    RAISE EXCEPTION 'SE-2: 11:30 offered to X although Y occupies it';
  END IF;

  SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
  INTO before_fp FROM public.bookings WHERE id = bk;

  -- Mutation: refused by the arithmetic evaluator (capacity held by
  -- Y), fingerprint unchanged.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(tok, t1130) INTO res;
    succeeded := (res->>'ok')::boolean;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'That time is no longer available.' THEN
    RAISE EXCEPTION 'SE-2: reschedule onto Y''s slot was not refused as unavailable (ok %, % / %)', succeeded, state, err;
  END IF;
  IF (SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
      FROM public.bookings WHERE id = bk) <> before_fp THEN
    RAISE EXCEPTION 'SE-2: refused reschedule mutated the booking';
  END IF;
END $$;

-- ── SE-3 + SE-4: slot taken after calculation; rejection is clean ───
DO $$
DECLARE
  t1300 timestamptz := ((current_date + 10)::timestamp + time '13:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1300, 'SE Three', 'se-3@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-3',
    t1300 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-3: setup admission was refused: %', res;
  END IF;
  PERFORM set_config('se.bk3', bk::text, true);
END $$;

DO $$
DECLARE
  d date := current_date + 10;
  bk uuid := current_setting('se.bk3')::uuid;
  t1330 timestamptz := ((current_date + 10)::timestamp + time '13:30') AT TIME ZONE 'UTC';
  res jsonb;
BEGIN
  -- Calculation time: 13:30 is in X's self-excluded options.
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1330) THEN
    RAISE EXCEPTION 'SE-3 premise: 13:30 not offered at calculation time';
  END IF;
  -- Another customer then takes 13:30 through ordinary admission.
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1330, 'SE Three Z', 'se-3z@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-3z',
    t1330 - interval '24 hours') INTO res;
  IF (res->>'id') IS NULL THEN
    RAISE EXCEPTION 'SE-3: racing admission was refused: %', res;
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '97000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('se.bk3')::uuid;
  t1330 timestamptz := ((current_date + 10)::timestamp + time '13:30') AT TIME ZONE 'UTC';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  -- Mutation time: the revalidation under lock sees the racing
  -- booking and refuses.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      bk, 1, t1330, '97700000-0000-0000-0000-000000000101');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'That time is no longer available.' THEN
    RAISE EXCEPTION 'SE-3: reschedule onto the raced slot was not refused as unavailable (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('se.bk3')::uuid;
  t1300 timestamptz := ((current_date + 10)::timestamp + time '13:00') AT TIME ZONE 'UTC';
BEGIN
  -- SE-4: the rejection wrote nothing -- no move, no version
  -- increment, no lifecycle event.
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1300 THEN
    RAISE EXCEPTION 'SE-4: rejected reschedule moved the booking';
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk) <> 1 THEN
    RAISE EXCEPTION 'SE-4: rejected reschedule incremented the version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 0 THEN
    RAISE EXCEPTION 'SE-4: rejected reschedule left a lifecycle event';
  END IF;
END $$;

-- ── SE-5: stale expected version rejected on both paths ─────────────
DO $$
DECLARE
  t1400 timestamptz := ((current_date + 10)::timestamp + time '14:00') AT TIME ZONE 'UTC';
  t1430 timestamptz := ((current_date + 10)::timestamp + time '14:30') AT TIME ZONE 'UTC';
  res jsonb; err text; state text; succeeded boolean; bk uuid; tok uuid := '97500000-0000-0000-0000-000000000005';
  before_fp text;
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1400, 'SE Five', 'se-5@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-5',
    t1400 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-5: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;
  PERFORM set_config('se.bk5', bk::text, true);

  SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
  INTO before_fp FROM public.bookings WHERE id = bk;
  PERFORM set_config('se.bk5fp', before_fp, true);

  -- Token path with a stale expected version: PT409 conflict.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(tok, t1430, 99) INTO res;
    succeeded := (res->>'ok')::boolean;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'PT409' OR err <> 'booking_reschedule_conflict' THEN
    RAISE EXCEPTION 'SE-5: token reschedule with stale version was not refused PT409 (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '97000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('se.bk5')::uuid;
  t1430 timestamptz := ((current_date + 10)::timestamp + time '14:30') AT TIME ZONE 'UTC';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  -- Operator path with a stale expected version: PT409 conflict.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      bk, 99, t1430, '97700000-0000-0000-0000-000000000102');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'PT409' OR err <> 'booking_reschedule_conflict' THEN
    RAISE EXCEPTION 'SE-5: operator reschedule with stale version was not refused PT409 (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('se.bk5')::uuid;
  before_fp text := current_setting('se.bk5fp');
BEGIN
  IF (SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
      FROM public.bookings WHERE id = bk) <> before_fp THEN
    RAISE EXCEPTION 'SE-5: a stale-version refusal mutated the booking';
  END IF;
END $$;

-- ── SE-6: duplicate operation IDs are idempotent ────────────────────
DO $$
DECLARE
  t1500 timestamptz := ((current_date + 10)::timestamp + time '15:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1500, 'SE Six', 'se-6@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-6',
    t1500 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-6: setup admission was refused: %', res;
  END IF;
  PERFORM set_config('se.bk6', bk::text, true);
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '97000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('se.bk6')::uuid;
  t1530 timestamptz := ((current_date + 10)::timestamp + time '15:30') AT TIME ZONE 'UTC';
  t1545 timestamptz := ((current_date + 10)::timestamp + time '15:45') AT TIME ZONE 'UTC';
  op uuid := '97700000-0000-0000-0000-000000000103';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(bk, 1, t1530, op);
  IF row_out.scheduled_at <> t1530 OR row_out.operation_version <> 2 THEN
    RAISE EXCEPTION 'SE-6: first operator reschedule misbehaved: %', row_out;
  END IF;
  -- Replay: same operation id, stale version, IDENTICAL payload -- the
  -- stored outcome is returned, nothing is re-executed (20261216120000
  -- operation identity: one operation id names one payload).
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(bk, 1, t1530, op);
  IF row_out.scheduled_at <> t1530 OR row_out.operation_version <> 2 THEN
    RAISE EXCEPTION 'SE-6: operation replay did not return the original outcome: %', row_out;
  END IF;
  -- Conflicting reuse: same operation id, DIFFERENT target -- deliberate
  -- booking_reschedule_operation_conflict, never a silent replay.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(bk, 1, t1545, op);
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> '23505' OR err <> 'booking_reschedule_operation_conflict' THEN
    RAISE EXCEPTION 'SE-6: conflicting operation reuse was not refused (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('se.bk6')::uuid;
  t1530 timestamptz := ((current_date + 10)::timestamp + time '15:30') AT TIME ZONE 'UTC';
BEGIN
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1530 THEN
    RAISE EXCEPTION 'SE-6: booking did not stay on the first outcome';
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk) <> 2 THEN
    RAISE EXCEPTION 'SE-6: replay incremented the version again';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events
      WHERE booking_id = bk AND operation_id = '97700000-0000-0000-0000-000000000103') <> 1 THEN
    RAISE EXCEPTION 'SE-6: expected exactly one audit event for the operation';
  END IF;
END $$;

-- ── SE-7: multi-staff assignment semantics ──────────────────────────
DO $$
DECLARE
  d date := current_date + 10;
  t1600 timestamptz := ((current_date + 10)::timestamp + time '16:00') AT TIME ZONE 'UTC';
  t1630 timestamptz := ((current_date + 10)::timestamp + time '16:30') AT TIME ZONE 'UTC';
  t1700 timestamptz := ((current_date + 10)::timestamp + time '17:00') AT TIME ZONE 'UTC';
  t1730 timestamptz := ((current_date + 10)::timestamp + time '17:30') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  -- Booking assigned to BOTH A (primary) and B.
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001',
    ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid],
    t1600, 'SE Seven', 'se-7@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-7',
    t1600 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-7: setup admission was refused: %', res;
  END IF;
  IF (SELECT assigned_staff_ids FROM public.bookings WHERE id = bk) <>
     ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid] THEN
    RAISE EXCEPTION 'SE-7 premise: booking did not record both assignees';
  END IF;
  PERFORM set_config('se.bk7', bk::text, true);

  -- (a) Both assignees free at 16:30: the full evaluator admits, the
  -- primary-staff offered set offers, the parity picker set offers,
  -- and the mutation (SE-7b below) accepts.
  IF NOT public.is_booking_slot_available_authoritative(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid],
      t1630, 1, bk) THEN
    RAISE EXCEPTION 'SE-7a premise: evaluator refuses 16:30 for the assigned pair';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1630) THEN
    RAISE EXCEPTION 'SE-7a: 16:30 not offered for the primary staff member';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.reschedule_offered_slots_authoritative(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001',
      ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid],
      d, 1, bk) WHERE start_at = t1630) THEN
    RAISE EXCEPTION 'SE-7a: 16:30 not offered by the parity picker set although every assignee is free';
  END IF;

  -- (b) B takes time off covering 17:00. The full evaluator (both
  -- assignees) now refuses 17:00. Since 20261215170000 the
  -- exclusion-aware offered layer itself resolves its target staff
  -- from the excluded booking's assigned_staff_ids, so it no longer
  -- contains 17:00 either, and neither does the parity picker set
  -- (WS11) -- no false offer at any layer. The mutation's verdict
  -- (SE-7b) is the same refusal.
  INSERT INTO public.staff_time_off (staff_id, starts_at, ends_at, reason)
  VALUES ('97200000-0000-0000-0000-000000000002', t1700, t1730, 'SE-7');
  IF public.is_booking_slot_available_authoritative(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid],
      t1700, 1, bk) THEN
    RAISE EXCEPTION 'SE-7b premise: evaluator unexpectedly admits 17:00 with B on time off';
  END IF;
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, bk) WHERE start_at = t1700) THEN
    RAISE EXCEPTION 'SE-7b: 17:00 offered at the exclusion layer despite non-primary time off (false offer)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_authoritative(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001',
      ARRAY['97200000-0000-0000-0000-000000000001'::uuid, '97200000-0000-0000-0000-000000000002'::uuid],
      d, 1, bk) WHERE start_at = t1700) THEN
    RAISE EXCEPTION 'SE-7b: 17:00 still offered by the parity picker set despite the non-primary assignee''s time off (false offer)';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '97000000-0000-0000-0000-000000000001', true);

DO $$
DECLARE
  bk uuid := current_setting('se.bk7')::uuid;
  t1630 timestamptz := ((current_date + 10)::timestamp + time '16:30') AT TIME ZONE 'UTC';
  t1700 timestamptz := ((current_date + 10)::timestamp + time '17:00') AT TIME ZONE 'UTC';
  row_out record; err text; state text; succeeded boolean;
BEGIN
  -- (a) The move both layers admit succeeds.
  SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
    bk, 1, t1630, '97700000-0000-0000-0000-000000000104');
  IF row_out.scheduled_at <> t1630 OR row_out.operation_version <> 2 THEN
    RAISE EXCEPTION 'SE-7a: multi-staff reschedule to 16:30 misbehaved: %', row_out;
  END IF;
  -- (b) The move onto B's time off is refused by the arithmetic
  -- evaluator -- 'That time is no longer available.', NOT
  -- slot_not_offered -- and writes nothing.
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT * INTO row_out FROM public.reschedule_booking_for_operator(
      bk, 2, t1700, '97700000-0000-0000-0000-000000000105');
    succeeded := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'That time is no longer available.' THEN
    RAISE EXCEPTION 'SE-7b: reschedule onto a non-primary assignee''s time off was not refused as unavailable (ok %, % / %)', succeeded, state, err;
  END IF;
END $$;

RESET ROLE;

DO $$
DECLARE
  bk uuid := current_setting('se.bk7')::uuid;
  t1630 timestamptz := ((current_date + 10)::timestamp + time '16:30') AT TIME ZONE 'UTC';
BEGIN
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1630 THEN
    RAISE EXCEPTION 'SE-7b: refused multi-staff reschedule moved the booking';
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk) <> 2 THEN
    RAISE EXCEPTION 'SE-7b: refused multi-staff reschedule changed the version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 1 THEN
    RAISE EXCEPTION 'SE-7b: refused multi-staff reschedule left an extra event';
  END IF;
END $$;

-- ── SE-8: company-local dates + DST boundaries (Toronto fall-back) ──
DO $$
DECLARE
  company_t uuid := '97100000-0000-0000-0000-000000000003';
  staff_t uuid := '97200000-0000-0000-0000-000000000003';
  svc_t uuid := '97300000-0000-0000-0000-000000000002';
  fb_date date; offered_0130 timestamptz; other_0130 timestamptz; t0900 timestamptz;
  res jsonb; err text; state text; succeeded boolean; bk uuid; tok uuid := '97500000-0000-0000-0000-000000000008';
  before_fp text; n int;
BEGIN
  -- Next Toronto fall-back date (same dynamic generator as
  -- dst-admission.local.sql, so this survives the calendar year).
  SELECT d::date INTO fb_date FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (((d::date + time '12:00') AT TIME ZONE 'America/Toronto') - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto'))) > 43200
  ORDER BY d LIMIT 1;
  IF fb_date IS NULL THEN
    RAISE EXCEPTION 'SE-8: could not find an upcoming Toronto fall-back date';
  END IF;

  SELECT count(*), min(start_at) INTO n, offered_0130
  FROM public.availability_slots_authoritative(company_t, svc_t, staff_t, fb_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '01:30';
  IF n <> 1 THEN
    RAISE EXCEPTION 'SE-8 premise: expected exactly one offered 01:30 on fall-back day, got %', n;
  END IF;
  other_0130 := offered_0130 - interval '1 hour';
  SELECT start_at INTO t0900 FROM public.availability_slots_authoritative(company_t, svc_t, staff_t, fb_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '09:00' LIMIT 1;
  IF t0900 IS NULL THEN
    RAISE EXCEPTION 'SE-8 premise: no offered 09:00 on fall-back day';
  END IF;

  SELECT public.create_public_booking_serialized(company_t, svc_t, staff_t, ARRAY[staff_t],
    t0900, 'SE Eight', 'se-8@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'se-8',
    t0900 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'SE-8: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  -- Picker (self-excluded, company-local date): the offered EST
  -- showing is present; the non-offered EDT showing is absent.
  IF NOT EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      company_t, svc_t, staff_t, fb_date, 1, bk) WHERE start_at = offered_0130) THEN
    RAISE EXCEPTION 'SE-8: offered 01:30 EST not in the self-excluded set';
  END IF;
  IF EXISTS (SELECT 1 FROM public.availability_slots_authoritative_excluding(
      company_t, svc_t, staff_t, fb_date, 1, bk) WHERE start_at = other_0130) THEN
    RAISE EXCEPTION 'SE-8: non-offered 01:30 EDT unexpectedly in the self-excluded set';
  END IF;

  -- Mutation agrees on both: EST showing reachable, EDT refused.
  SELECT public.reschedule_booking_by_management_token(tok, offered_0130) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'SE-8: reschedule onto the offered fall-back instant was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> offered_0130 THEN
    RAISE EXCEPTION 'SE-8: booking did not land on the offered instant';
  END IF;

  SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
  INTO before_fp FROM public.bookings WHERE id = bk;
  succeeded := false; err := NULL; state := NULL;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(tok, other_0130) INTO res;
    succeeded := (res->>'ok')::boolean;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, state = RETURNED_SQLSTATE;
  END;
  IF succeeded OR state <> 'P0001' OR err <> 'slot_not_offered' THEN
    RAISE EXCEPTION 'SE-8: reschedule onto the non-offered EDT showing was not refused slot_not_offered (ok %, % / %)', succeeded, state, err;
  END IF;
  IF (SELECT scheduled_at::text || '|' || status || '|' || operation_version || '|'
         || (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk)
      FROM public.bookings WHERE id = bk) <> before_fp THEN
    RAISE EXCEPTION 'SE-8: refused reschedule mutated the booking';
  END IF;
END $$;

-- ── SE-9: tenant isolation of the endpoint's data path ──────────────
DO $$
BEGIN
  -- Tenant B's owner has no membership and no bookings.edit in
  -- tenant A: the endpoint's checks (is_company_member +
  -- has_permission, the same pair the operator reschedule RPC
  -- enforces) both fail closed for them.
  IF public.is_company_member(
      '97100000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'SE-9: tenant B owner is somehow a member of tenant A';
  END IF;
  IF public.has_permission(
      '97000000-0000-0000-0000-000000000002', 'bookings.edit',
      '97100000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'SE-9: tenant B owner somehow holds bookings.edit in tenant A';
  END IF;
  -- WS12 REVISION: the exclusion-aware slots function is internal
  -- now — NO client role can enumerate slots with an exclusion
  -- applied. (WS10/WS11 asserted authenticated-only execution;
  -- that grant let any authenticated caller probe any tenant's
  -- availability with arbitrary parameters, bypassing the
  -- endpoint's authorization entirely. The picker reaches the
  -- evaluator only through protected SECURITY DEFINER boundaries
  -- that derive their parameters from an authorized booking or
  -- token.)
  IF has_function_privilege('anon',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SE-9: anon can execute the exclusion-aware slots function';
  END IF;
  IF has_function_privilege('authenticated',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SE-9: authenticated can execute the exclusion-aware slots function (WS12 revokes it)';
  END IF;
  IF has_function_privilege('service_role',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SE-9: service_role can execute the exclusion-aware slots function (WS12 revokes it)';
  END IF;
  -- The offered-set helper itself is internal: no direct execution
  -- for authenticated callers (only the SECURITY DEFINER RPCs call it).
  IF has_function_privilege('authenticated',
      'public.is_offered_slot_authoritative(uuid,uuid,uuid,timestamptz,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SE-9: authenticated can execute the internal offered-set helper directly';
  END IF;
  -- Public discovery is untouched: anon keeps the five-argument set.
  IF NOT has_function_privilege('anon',
      'public.availability_slots_authoritative(uuid,uuid,uuid,date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SE-9: anon lost the public five-argument discovery function';
  END IF;
END $$;

-- ── SE-10: the picker payload shape carries no customer PII ─────────
DO $$
DECLARE
  d date := current_date + 10;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.availability_slots_authoritative_excluding(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', d, 1, NULL);
  IF n = 0 THEN
    RAISE EXCEPTION 'SE-10 premise: exclusion-aware slots function returned no rows';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.availability_slots_authoritative_excluding(
      '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
      '97200000-0000-0000-0000-000000000001', d, 1, NULL) AS r
    WHERE (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(to_jsonb(r)) AS k)
          <> ARRAY['end_at', 'schedule_version', 'start_at']
  ) THEN
    RAISE EXCEPTION 'SE-10: slots payload carries columns beyond start_at/end_at/schedule_version';
  END IF;
END $$;

DO $$ BEGIN RAISE NOTICE 'reschedule-self-exclusion.local.sql: all assertions passed'; END $$;
ROLLBACK;
