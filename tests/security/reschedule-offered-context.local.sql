-- Reschedule offered-slots read contracts (WS11, 2026-11-28;
-- migration 20261128100000_reschedule_offered_slots_read_contracts.sql).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
--   RC-1  premise: a delegated member with bookings.edit who is NOT
--         the assigned staff member cannot raw-read the booking
--         (privacy boundary 20261124000000) -- the WS10 defect.
--   RC-2  the same delegate DOES get the booking context from
--         get_reschedule_booking_context, with exactly the seven
--         internal fields and no customer/token keys.
--   RC-3  a company member WITHOUT bookings.edit gets no context.
--   RC-4  an outsider gets no context; anon cannot execute the
--         context function at all; a caller with no auth identity
--         gets no context.
--   RC-5  the owner and a super admin (no membership) get the
--         context.
--   RC-6  token picker / token mutation agreement: the booking's
--         own overlapping instants are offered by
--         reschedule_offered_slots_by_management_token and accepted
--         by the mutation; another booking's occupancy is excluded;
--         invalid tokens, cancelled bookings and
--         allow_self_reschedule=false services return empty.
--   RC-7  Toronto fall-back agreement for the token picker (the
--         offered 01:30 EST showing is offered + accepted; the
--         non-offered 01:30 EDT showing is not offered).
--   RC-8  grant posture + payload shape: token function is
--         anon-callable and returns start_at only; the parity
--         helper is authenticated-only.
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '60s';

-- ── Fixtures ────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('98000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'rc-owner@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'rc-delegate@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rc-member@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'rc-outsider@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'admin@test.local', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000006', 'authenticated', 'authenticated', 'rc-staffuser@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000007', 'authenticated', 'authenticated', 'rc-owner-tor@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('98100000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000001', 'rc-tenant', 'RC tenant', 'UTC', true),
  ('98100000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000004', 'rc-tenant-b', 'RC tenant B', 'UTC', true),
  ('98100000-0000-0000-0000-000000000003', '98000000-0000-0000-0000-000000000007', 'rc-toronto', 'RC Toronto', 'America/Toronto', true);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('98000000-0000-0000-0000-000000000001', 'owner'),
  ('98000000-0000-0000-0000-000000000002', 'staff'),
  ('98000000-0000-0000-0000-000000000004', 'owner'),
  ('98000000-0000-0000-0000-000000000005', 'super_admin'),
  ('98000000-0000-0000-0000-000000000006', 'staff'),
  ('98000000-0000-0000-0000-000000000007', 'owner')
ON CONFLICT DO NOTHING;

-- The delegate and the plain member belong to tenant D through
-- company_members. The delegate's 'staff' user role carries
-- bookings.edit in role_permissions; the plain member has no role
-- rows at all, hence no bookings.edit.
INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('98100000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002', 'staff'),
  ('98100000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000003', 'staff');

-- The assigned staff member is a DIFFERENT person (user ...0006) from
-- the delegate (...0002): the delegate is not assigned to the booking.
INSERT INTO public.staff_members (id, company_id, display_name, user_id) VALUES
  ('98200000-0000-0000-0000-000000000001', '98100000-0000-0000-0000-000000000001', 'RC Staff A', '98000000-0000-0000-0000-000000000006'),
  ('98200000-0000-0000-0000-000000000003', '98100000-0000-0000-0000-000000000003', 'RC Staff T', NULL);

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES
  ('98300000-0000-0000-0000-000000000001', '98100000-0000-0000-0000-000000000001', 'RC service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['98200000-0000-0000-0000-000000000001'::uuid]),
  ('98300000-0000-0000-0000-000000000002', '98100000-0000-0000-0000-000000000003', 'RC Toronto service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['98200000-0000-0000-0000-000000000003'::uuid]);

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids, allow_self_reschedule)
VALUES
  ('98300000-0000-0000-0000-000000000003', '98100000-0000-0000-0000-000000000001', 'RC no-self-reschedule service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['98200000-0000-0000-0000-000000000001'::uuid], false);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '98200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '98200000-0000-0000-0000-000000000003', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

-- The booking every context case reads: tenant D, staff A, 10:00 UTC
-- on current_date + 10.
DO $$
DECLARE
  d date := current_date + 10;
  t1000 timestamptz := ((current_date + 10)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '98100000-0000-0000-0000-000000000001', '98300000-0000-0000-0000-000000000001',
    '98200000-0000-0000-0000-000000000001', ARRAY['98200000-0000-0000-0000-000000000001'::uuid],
    t1000, 'RC One', 'rc-1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-1',
    t1000 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'RC setup: admission was refused: %', res;
  END IF;
  PERFORM set_config('rc.bk', bk::text, true);
  UPDATE public.bookings SET management_token = '98500000-0000-0000-0000-000000000001' WHERE id = bk;
END $$;

-- ── RC-1 + RC-2: delegate — raw read denied, context granted ───────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000002', true);

DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
  ctx record;
BEGIN
  -- RC-1 premise: the privacy boundary hides the raw row from the
  -- delegated, non-assigned member.
  SELECT count(*) INTO n FROM public.bookings WHERE id = bk;
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-1 premise failed: delegated non-assigned member can raw-read the booking (% rows)', n;
  END IF;

  -- RC-2: the privileged narrow lookup serves the same caller.
  SELECT * INTO ctx FROM public.get_reschedule_booking_context(bk);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RC-2: delegated member with bookings.edit got no booking context';
  END IF;
  IF ctx.company_id <> '98100000-0000-0000-0000-000000000001'
     OR ctx.service_id <> '98300000-0000-0000-0000-000000000001'
     OR ctx.staff_id <> '98200000-0000-0000-0000-000000000001'
     OR ctx.assigned_staff_ids <> ARRAY['98200000-0000-0000-0000-000000000001'::uuid]
     OR ctx.party_size <> 1
     OR ctx.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status)
     OR ctx.service_is_event <> false THEN
    RAISE EXCEPTION 'RC-2: context fields mismatch: %', ctx;
  END IF;
  IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(to_jsonb(ctx)) AS k)
     <> ARRAY['assigned_staff_ids', 'company_id', 'party_size', 'service_id', 'service_is_event', 'staff_id', 'status'] THEN
    RAISE EXCEPTION 'RC-2: context carries fields beyond the seven internal derivation fields';
  END IF;
END $$;

-- ── RC-3: member without bookings.edit ──────────────────────────────
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000003', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.get_reschedule_booking_context(bk);
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-3: member without bookings.edit got a booking context';
  END IF;
END $$;

-- ── RC-4: outsider + anonymous identity ─────────────────────────────
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000004', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.get_reschedule_booking_context(bk);
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-4: outsider got a booking context';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.get_reschedule_booking_context(bk);
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-4: caller with no auth identity got a booking context';
  END IF;
END $$;

RESET ROLE;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.get_reschedule_booking_context(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-4: anon can execute the booking-context function';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_reschedule_booking_context(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-4: authenticated cannot execute the booking-context function';
  END IF;
END $$;

-- ── RC-5: owner + super admin ───────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.get_reschedule_booking_context(bk);
  IF n <> 1 THEN
    RAISE EXCEPTION 'RC-5: owner got % context rows, expected 1', n;
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000005', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.get_reschedule_booking_context(bk);
  IF n <> 1 THEN
    RAISE EXCEPTION 'RC-5: super admin (no membership) got % context rows, expected 1', n;
  END IF;
END $$;
RESET ROLE;

-- ── RC-6: token picker / mutation agreement (UTC) ───────────────────
DO $$
DECLARE
  d date := current_date + 10;
  t1000 timestamptz := ((current_date + 10)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  t1015 timestamptz := ((current_date + 10)::timestamp + time '10:15') AT TIME ZONE 'UTC';
  t1145 timestamptz := ((current_date + 10)::timestamp + time '11:45') AT TIME ZONE 'UTC';
  t1200 timestamptz := ((current_date + 10)::timestamp + time '12:00') AT TIME ZONE 'UTC';
  bk uuid := current_setting('rc.bk')::uuid;
  tok uuid := '98500000-0000-0000-0000-000000000001';
  res jsonb; bk2 uuid; bk3 uuid; bk4 uuid;
BEGIN
  -- Own occupancy: the token picker offers the booking's own instant
  -- and the instant overlapping only itself -- the two cases the
  -- public picker used to hide.
  IF NOT EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d) WHERE start_at = t1000) THEN
    RAISE EXCEPTION 'RC-6: own instant 10:00 not offered by the token picker';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d) WHERE start_at = t1015) THEN
    RAISE EXCEPTION 'RC-6: own-overlap instant 10:15 not offered by the token picker';
  END IF;

  -- Another booking at 12:00: instants overlapping IT stay hidden.
  SELECT public.create_public_booking_serialized(
    '98100000-0000-0000-0000-000000000001', '98300000-0000-0000-0000-000000000001',
    '98200000-0000-0000-0000-000000000001', ARRAY['98200000-0000-0000-0000-000000000001'::uuid],
    t1200, 'RC Two', 'rc-2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-2',
    t1200 - interval '24 hours') INTO res;
  bk2 := (res->>'id')::uuid;
  IF bk2 IS NULL THEN
    RAISE EXCEPTION 'RC-6 setup: second admission was refused: %', res;
  END IF;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d) WHERE start_at = t1145) THEN
    RAISE EXCEPTION 'RC-6: instant overlapping another booking (11:45) offered by the token picker';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d) WHERE start_at = t1200) THEN
    RAISE EXCEPTION 'RC-6: another booking''s instant (12:00) offered by the token picker';
  END IF;

  -- Mutation agrees with the picker on the own-overlap instant.
  SELECT public.reschedule_booking_by_management_token(tok, t1015) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'RC-6: token mutation refused the picker-offered 10:15: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> t1015 THEN
    RAISE EXCEPTION 'RC-6: booking did not move to 10:15';
  END IF;

  -- Invalid token: empty, no enumeration.
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token('98900000-0000-0000-0000-000000000099', d)) THEN
    RAISE EXCEPTION 'RC-6: invalid token produced offered slots';
  END IF;

  -- Cancelled booking: empty.
  SELECT public.create_public_booking_serialized(
    '98100000-0000-0000-0000-000000000001', '98300000-0000-0000-0000-000000000001',
    '98200000-0000-0000-0000-000000000001', ARRAY['98200000-0000-0000-0000-000000000001'::uuid],
    ((current_date + 11)::timestamp + time '10:00') AT TIME ZONE 'UTC',
    'RC Three', 'rc-3@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-3',
    ((current_date + 11)::timestamp + time '10:00') AT TIME ZONE 'UTC' - interval '24 hours') INTO res;
  bk3 := (res->>'id')::uuid;
  IF bk3 IS NULL THEN
    RAISE EXCEPTION 'RC-6 setup: third admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = '98500000-0000-0000-0000-000000000003',
    status = 'cancelled'::public.booking_status WHERE id = bk3;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(
      '98500000-0000-0000-0000-000000000003', current_date + 11)) THEN
    RAISE EXCEPTION 'RC-6: cancelled booking produced offered slots';
  END IF;

  -- allow_self_reschedule = false: empty.
  SELECT public.create_public_booking_serialized(
    '98100000-0000-0000-0000-000000000001', '98300000-0000-0000-0000-000000000003',
    '98200000-0000-0000-0000-000000000001', ARRAY['98200000-0000-0000-0000-000000000001'::uuid],
    ((current_date + 12)::timestamp + time '10:00') AT TIME ZONE 'UTC',
    'RC Four', 'rc-4@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-4',
    ((current_date + 12)::timestamp + time '10:00') AT TIME ZONE 'UTC' - interval '24 hours') INTO res;
  bk4 := (res->>'id')::uuid;
  IF bk4 IS NULL THEN
    RAISE EXCEPTION 'RC-6 setup: fourth admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = '98500000-0000-0000-0000-000000000004' WHERE id = bk4;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(
      '98500000-0000-0000-0000-000000000004', current_date + 12)) THEN
    RAISE EXCEPTION 'RC-6: allow_self_reschedule=false booking produced offered slots';
  END IF;
END $$;

-- ── RC-7: Toronto fall-back agreement (token picker) ────────────────
DO $$
DECLARE
  company_t uuid := '98100000-0000-0000-0000-000000000003';
  staff_t uuid := '98200000-0000-0000-0000-000000000003';
  svc_t uuid := '98300000-0000-0000-0000-000000000002';
  fb_date date; offered_0130 timestamptz; other_0130 timestamptz; t0900 timestamptz;
  res jsonb; bk uuid; tok uuid := '98500000-0000-0000-0000-000000000007';
  n int;
BEGIN
  SELECT d::date INTO fb_date FROM generate_series(current_date + 1, current_date + 400, interval '1 day') AS d
  WHERE EXTRACT(EPOCH FROM (((d::date + time '12:00') AT TIME ZONE 'America/Toronto') - ((d::date + time '00:00') AT TIME ZONE 'America/Toronto'))) > 43200
  ORDER BY d LIMIT 1;
  IF fb_date IS NULL THEN
    RAISE EXCEPTION 'RC-7: could not find an upcoming Toronto fall-back date';
  END IF;

  SELECT count(*), min(start_at) INTO n, offered_0130
  FROM public.availability_slots_authoritative(company_t, svc_t, staff_t, fb_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '01:30';
  IF n <> 1 THEN
    RAISE EXCEPTION 'RC-7 premise: expected exactly one offered 01:30 on fall-back day, got %', n;
  END IF;
  other_0130 := offered_0130 - interval '1 hour';
  SELECT start_at INTO t0900 FROM public.availability_slots_authoritative(company_t, svc_t, staff_t, fb_date, 1)
  WHERE to_char(start_at AT TIME ZONE 'America/Toronto', 'HH24:MI') = '09:00' LIMIT 1;
  IF t0900 IS NULL THEN
    RAISE EXCEPTION 'RC-7 premise: no offered 09:00 on fall-back day';
  END IF;

  SELECT public.create_public_booking_serialized(company_t, svc_t, staff_t, ARRAY[staff_t],
    t0900, 'RC Seven', 'rc-7@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-7',
    t0900 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'RC-7: setup admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk;

  IF NOT EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, fb_date) WHERE start_at = offered_0130) THEN
    RAISE EXCEPTION 'RC-7: offered 01:30 EST not in the token picker set';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, fb_date) WHERE start_at = other_0130) THEN
    RAISE EXCEPTION 'RC-7: non-offered 01:30 EDT unexpectedly in the token picker set';
  END IF;

  SELECT public.reschedule_booking_by_management_token(tok, offered_0130) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'RC-7: token mutation refused the picker-offered fall-back instant: %', res;
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk) <> offered_0130 THEN
    RAISE EXCEPTION 'RC-7: booking did not land on the offered instant';
  END IF;
END $$;

-- ── RC-8: grant posture + payload shapes ────────────────────────────
DO $$
DECLARE
  d date := current_date + 10;
  tok uuid := '98500000-0000-0000-0000-000000000001';
  n int;
BEGIN
  IF NOT has_function_privilege('anon',
      'public.reschedule_offered_slots_by_management_token(uuid,date)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: anon cannot execute the token offered-slots function';
  END IF;
  IF has_function_privilege('anon',
      'public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: anon can execute the parity offered-slots helper';
  END IF;
  IF NOT has_function_privilege('authenticated',
      'public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: authenticated cannot execute the parity offered-slots helper';
  END IF;

  SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok, d);
  IF n = 0 THEN
    RAISE EXCEPTION 'RC-8 premise: token picker returned no rows for the fixture booking';
  END IF;
  -- Result shape via the catalog (a one-column record collapses to
  -- a scalar under to_jsonb, so row-wise key checks cannot see it):
  -- the function's only OUT parameter is start_at.
  IF (SELECT array_agg(name ORDER BY name)
      FROM (
        SELECT unnest(proargnames) AS name, unnest(proargmodes) AS mode
        FROM pg_proc
        WHERE oid = 'public.reschedule_offered_slots_by_management_token(uuid,date)'::regprocedure
      ) s WHERE mode = 't')
     <> ARRAY['start_at'] THEN
    RAISE EXCEPTION 'RC-8: token picker payload carries columns beyond start_at';
  END IF;
END $$;

-- ═══ RC-9: the picker→mutation journey, end to end at RPC level ═══
-- (Owner brief, WS11 delta: evaluator agreement alone is not the
-- journey.) (i) The token read returns the customer's OWN current
-- slot, and the token mutation accepts that exact instant — a
-- no-change move, which must stay a clean no-op under the F-H1
-- event guard (no crash, no version bump, no lifecycle event).
-- (ii) Race: an instant the read offered is taken by another
-- booking before the mutation runs → the mutation rejects it and
-- leaves zero residue (no move, no version increment, no lifecycle
-- event). (iii) After the rejected race attempt, a no-change
-- mutation still succeeds — the F-H1 protections are intact.
DO $$
DECLARE
  co constant uuid := '98100000-0000-0000-0000-000000000001';
  svc constant uuid := '98300000-0000-0000-0000-000000000001';
  sa constant uuid := '98200000-0000-0000-0000-000000000001';
  tok constant uuid := '98500000-0000-0000-0000-000000000009';
  d date := current_date + 12;
  t0900 timestamptz := ((current_date + 12)::timestamp + time '09:00') AT TIME ZONE 'UTC';
  t1400 timestamptz := ((current_date + 12)::timestamp + time '14:00') AT TIME ZONE 'UTC';
  res jsonb;
  bk9 uuid;
  racer uuid;
  v0 integer;
  ev0 integer;
  rejected boolean;
BEGIN
  SELECT public.create_public_booking_serialized(
    co, svc, sa, ARRAY[sa], t0900, 'RC Nine', 'rc-9@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-9', t0900 - interval '24 hours') INTO res;
  bk9 := (res->>'id')::uuid;
  IF bk9 IS NULL THEN
    RAISE EXCEPTION 'RC-9 setup: admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = tok WHERE id = bk9;

  SELECT operation_version INTO v0 FROM public.bookings WHERE id = bk9;
  SELECT count(*) INTO ev0 FROM public.booking_lifecycle_events WHERE booking_id = bk9;

  -- (i) own current slot: offered by the read, accepted by the
  -- mutation, and a clean no-op.
  IF NOT EXISTS (
    SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d)
    WHERE start_at = t0900
  ) THEN
    RAISE EXCEPTION 'RC-9: own current slot (09:00) missing from the token picker set';
  END IF;
  SELECT public.reschedule_booking_by_management_token(tok, t0900) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'RC-9: token mutation refused the picker-offered own slot: %', res;
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk9) <> v0 THEN
    RAISE EXCEPTION 'RC-9: no-change acceptance bumped operation_version (F-H1 no-op broken)';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk9) <> ev0 THEN
    RAISE EXCEPTION 'RC-9: no-change acceptance wrote a lifecycle event (F-H1 guard broken)';
  END IF;

  -- (ii) race: 14:00 is offered now; another booking takes it; the
  -- mutation must reject with zero residue.
  IF NOT EXISTS (
    SELECT 1 FROM public.reschedule_offered_slots_by_management_token(tok, d)
    WHERE start_at = t1400
  ) THEN
    RAISE EXCEPTION 'RC-9 premise: 14:00 not offered before the race';
  END IF;
  SELECT public.create_public_booking_serialized(
    co, svc, sa, ARRAY[sa], t1400, 'RC Racer', 'rc-racer@example.invalid',
    NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-9-racer', t1400 - interval '24 hours') INTO res;
  racer := (res->>'id')::uuid;
  IF racer IS NULL THEN
    RAISE EXCEPTION 'RC-9 setup: racer admission was refused: %', res;
  END IF;

  rejected := false;
  BEGIN
    SELECT public.reschedule_booking_by_management_token(tok, t1400) INTO res;
    IF NOT (res->>'ok')::boolean THEN
      rejected := true;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    rejected := true;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'RC-9: token mutation accepted a slot taken after the picker read';
  END IF;
  IF (SELECT scheduled_at FROM public.bookings WHERE id = bk9) <> t0900 THEN
    RAISE EXCEPTION 'RC-9: the rejected race attempt moved the booking';
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk9) <> v0 THEN
    RAISE EXCEPTION 'RC-9: the rejected race attempt incremented operation_version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk9) <> ev0 THEN
    RAISE EXCEPTION 'RC-9: the rejected race attempt wrote a lifecycle event';
  END IF;

  -- (iii) F-H1 protections intact after the race: the no-change
  -- move still succeeds as a no-op.
  SELECT public.reschedule_booking_by_management_token(tok, t0900) INTO res;
  IF NOT (res->>'ok')::boolean THEN
    RAISE EXCEPTION 'RC-9: no-change move after the race was refused (F-H1 guard broken?): %', res;
  END IF;
  IF (SELECT operation_version FROM public.bookings WHERE id = bk9) <> v0
     OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = bk9) <> ev0 THEN
    RAISE EXCEPTION 'RC-9: post-race no-change move left residue';
  END IF;
END $$;

DO $$ BEGIN RAISE NOTICE 'reschedule-offered-context.local.sql: all assertions passed'; END $$;
ROLLBACK;
