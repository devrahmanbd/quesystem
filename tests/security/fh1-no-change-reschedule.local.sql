-- F-H1: no-change customer-token reschedule at operation_version 1
-- (migration 20261127130000). The runner
-- (scripts/run-core-merge-disposable.sh) applies the FULL migration
-- chain to a disposable database, then executes this file; the
-- transaction rolls back every seed row.
--
-- The defect (found in the 2026-11-27 hardening round, WS8): the
-- token reschedule's UPDATE does not set operation_version; the
-- normalize trigger (20260827140000) bumps it only when status or
-- scheduled_at actually changed. A no-change reschedule on a
-- version-1 booking therefore left the version at 1 while the
-- function unconditionally recorded a lifecycle event with
-- previous_version = 1 - 1 = 0, violating the events table's
-- CHECK (previous_version >= 1) — SQLSTATE 23514,
-- booking_lifecycle_events_previous_version_check — and the whole
-- reschedule failed. (At version >= 2 the same write was already a
-- no-op: the event's derived operation_id conflicts and is
-- ignored, which is why SO-3a's version-2 no-change call passed.)
--
-- The fix records the event only when the update advanced the
-- version (a real transition). This file proves:
--   FH-1  a no-change token reschedule at version 1 succeeds,
--         leaves the booking untouched, and records NO event;
--   FH-2  repeating it stays a successful no-op (no event);
--   FH-3  a subsequent CHANGED token reschedule still succeeds,
--         advances to version 2, and records exactly one event
--         with previous_version = 1, next_version = 2;
--   FH-4  a no-change reschedule at version 2 succeeds and adds
--         no further event (pre-fix no-op outcome preserved).
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '60s';

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('97000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'fh1-owner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES ('97100000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000001', 'fh1-tenant', 'FH1 tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES ('97000000-0000-0000-0000-000000000001', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name)
VALUES ('97200000-0000-0000-0000-000000000001', '97100000-0000-0000-0000-000000000001', 'FH1 Staff A');

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES ('97300000-0000-0000-0000-000000000001', '97100000-0000-0000-0000-000000000001', 'FH1 service', 30, 0, 0,
  1, false, 1, 0, 1000, true, 'single', ARRAY['97200000-0000-0000-0000-000000000001'::uuid]);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '97200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

DO $$
DECLARE
  t1000 timestamptz := ((current_date + 10)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  t1030 timestamptz := ((current_date + 10)::timestamp + time '10:30') AT TIME ZONE 'UTC';
  res jsonb; bk uuid; tok uuid := '97500000-0000-0000-0000-000000000001';
  ev_count integer; ev_prev integer; ev_next integer;
BEGIN
  SELECT public.create_public_booking_serialized(
    '97100000-0000-0000-0000-000000000001', '97300000-0000-0000-0000-000000000001',
    '97200000-0000-0000-0000-000000000001', ARRAY['97200000-0000-0000-0000-000000000001'::uuid],
    t1000, 'FH1 Mover', 'fh1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'fh1-rs-1',
    t1000 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'FH setup: admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk) <> 1 THEN
    RAISE EXCEPTION 'FH setup: booking is not at operation_version 1';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 0 THEN
    RAISE EXCEPTION 'FH setup: booking unexpectedly has lifecycle events';
  END IF;

  -- FH-1: no-change token reschedule at version 1 (the F-H1 crash).
  SELECT public.reschedule_booking_by_management_token(tok, t1000) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'FH-1: no-change token reschedule at version 1 was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1000
     OR (SELECT operation_version FROM public.bookings WHERE id = bk) <> 1 THEN
    RAISE EXCEPTION 'FH-1: no-change reschedule mutated the booking';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 0 THEN
    RAISE EXCEPTION 'FH-1: a lifecycle event was recorded for a non-transition';
  END IF;
  IF EXISTS (SELECT 1 FROM public.booking_lifecycle_events WHERE previous_version < 1) THEN
    RAISE EXCEPTION 'FH-1: an event with previous_version < 1 exists';
  END IF;

  -- FH-2: repeat — still a successful no-op.
  SELECT public.reschedule_booking_by_management_token(tok, t1000) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'FH-2: repeated no-change reschedule was refused: %', res;
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 0 THEN
    RAISE EXCEPTION 'FH-2: repeated no-change reschedule recorded an event';
  END IF;

  -- FH-3: a real move still transitions and records exactly one
  -- event with the true (1 -> 2) versions.
  SELECT public.reschedule_booking_by_management_token(tok, t1030) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'FH-3: changed token reschedule was refused: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1030
     OR (SELECT operation_version FROM public.bookings WHERE id = bk) <> 2 THEN
    RAISE EXCEPTION 'FH-3: booking did not move / advance to version 2';
  END IF;
  SELECT count(*), min(previous_version), min(next_version)
    INTO ev_count, ev_prev, ev_next
    FROM public.booking_lifecycle_events WHERE booking_id = bk;
  IF ev_count <> 1 OR ev_prev <> 1 OR ev_next <> 2 THEN
    RAISE EXCEPTION 'FH-3: expected exactly one event (1 -> 2), got count % (% -> %)', ev_count, ev_prev, ev_next;
  END IF;

  -- FH-4: no-change at version 2 — succeeds, adds no event (the
  -- pre-fix conflict-no-op outcome, preserved).
  SELECT public.reschedule_booking_by_management_token(tok, t1030) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'FH-4: no-change reschedule at version 2 was refused: %', res;
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk) <> 1 THEN
    RAISE EXCEPTION 'FH-4: no-change reschedule at version 2 recorded an event';
  END IF;
END $$;

ROLLBACK;
