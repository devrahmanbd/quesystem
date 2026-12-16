-- Reschedule offered-slots read contracts (WS11, 2026-11-28;
-- migration 20261128100000_reschedule_offered_slots_read_contracts.sql;
-- WS12 revision, 2026-11-28: migration
-- 20261128110000_reschedule_offered_slots_protected_rpc.sql).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- WS12 changed the operator read's shape, not its actor outcomes:
-- WS11 composed a gated context lookup with an arbitrary-parameter
-- parity helper from TypeScript, but the helper was EXECUTE-granted
-- to authenticated — any authenticated caller could bypass the
-- lookup and probe any tenant's availability directly through
-- PostgREST. WS12 moves authorization + derivation + computation
-- into ONE protected RPC (get_reschedule_offered_slots_for_operator),
-- revokes the helpers from every client role, drops the context
-- function, and adds a database-side per-token rate limit to the
-- token picker. RC-2..RC-5 below are therefore re-proven against
-- the protected RPC (same actors, same outcomes); RC-8 is REVISED
-- to assert helper denial; RC-10..RC-12 are new.
--
--   RC-1  premise: a delegated member with bookings.edit who is NOT
--         the assigned staff member cannot raw-read the booking
--         (privacy boundary 20261124000000) -- the WS10 defect.
--   RC-2  the same delegate IS served by the protected operator
--         RPC: supported result, payload keys exactly
--         {supported, slots}, own instant in the offered set.
--   RC-3  a company member WITHOUT bookings.edit gets NULL from
--         the protected RPC (indistinguishable from not-found).
--   RC-4  an outsider (another tenant's owner) gets NULL; a caller
--         with no auth identity gets NULL; anon cannot execute the
--         operator RPC at all; the WS11 context function is gone.
--   RC-5  the owner and a super admin (no membership) are served
--         by the protected RPC.
--   RC-6  token picker / token mutation agreement: the booking's
--         own overlapping instants are offered by
--         reschedule_offered_slots_by_management_token and accepted
--         by the mutation; another booking's occupancy is excluded;
--         invalid tokens, cancelled bookings and
--         allow_self_reschedule=false services return empty.
--   RC-7  Toronto fall-back agreement for the token picker (the
--         offered 01:30 EST showing is offered + accepted; the
--         non-offered 01:30 EDT showing is not offered).
--   RC-8  grant posture + payload shapes: token function is
--         anon-callable and returns start_at only; the protected
--         operator RPC is authenticated-only and returns jsonb;
--         the arbitrary-parameter helpers are executable by NO
--         client role (WS12 revision — WS11 asserted the opposite
--         for authenticated; that grant was the exposure).
--   RC-9  picker→mutation journey at RPC level (WS11 delta).
--   RC-10 direct-RPC denial as client roles: even an authorized
--         owner gets a privilege ERROR calling the parity helper
--         or the exclusion-aware evaluator directly; anon gets a
--         privilege error on those helpers AND on the protected
--         operator RPC. No callable arbitrary-parameter surface
--         remains.
--   RC-11 database-side per-token rate limit on the token picker:
--         calls 1..120 (as anon, the direct-RPC path) return the
--         offered set; call 121 returns empty — the same result
--         as an invalid token; a different token is unaffected;
--         the counter row exists under bucket
--         'reschedule.token.read'.
--   RC-12 typed unsupported reasons from the protected RPC:
--         cancelled → booking_not_reschedulable; event service →
--         event_booking; staff_id NULL → no_primary_staff.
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
  ('98000000-0000-0000-0000-000000000006', 'authenticated', 'authenticated', 'rc-staffuser@example.invalid', '{}', '{}', now(), now()),
  ('98000000-0000-0000-0000-000000000007', 'authenticated', 'authenticated', 'rc-owner-tor@example.invalid', '{}', '{}', now(), now());

-- The clean chain historically seeds this whitelisted test identity.
-- Reuse it when present and keep the authorization assertion independent of its UUID.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
SELECT '98000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'admin@test.local', '{}', '{}'
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@test.local');
SELECT set_config('rc.super_admin_id', id::text, true)
FROM auth.users WHERE email = 'admin@test.local';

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
  ('98000000-0000-0000-0000-000000000006', 'staff'),
  ('98000000-0000-0000-0000-000000000007', 'owner')
ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role)
VALUES (current_setting('rc.super_admin_id')::uuid, 'super_admin')
ON CONFLICT DO NOTHING;

-- The delegate and the plain member belong to tenant D through
-- company_members. Since 20261214120000 (operator_booking_scope),
-- a non-assigned staff member is served only with an EXPLICIT
-- delegated grant: the delegate holds a company custom role carrying
-- bookings.edit; the plain member has no grant and no assignment,
-- hence no bookings.edit scope.
INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('98100000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002', 'staff'),
  ('98100000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000003', 'staff');
INSERT INTO public.custom_roles (id, company_id, name)
VALUES ('98400000-0000-0000-0000-000000000001', '98100000-0000-0000-0000-000000000001', 'RC delegate');
INSERT INTO public.custom_role_permissions (custom_role_id, permission_key)
VALUES ('98400000-0000-0000-0000-000000000001', 'bookings.edit');
INSERT INTO public.user_custom_roles (custom_role_id, user_id)
VALUES ('98400000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002');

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

-- ── RC-1 + RC-2: delegate — raw read denied, protected RPC serves ──
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000002', true);

DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  d date := current_date + 10;
  own_instant text := to_char(
    ((((current_date + 10)::timestamp + time '10:00') AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),
    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  n int;
  res jsonb;
BEGIN
  -- RC-1 premise: the privacy boundary hides the raw row from the
  -- delegated, non-assigned member.
  SELECT count(*) INTO n FROM public.bookings WHERE id = bk;
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-1 premise failed: delegated non-assigned member can raw-read the booking (% rows)', n;
  END IF;

  -- RC-2 (WS12): the single protected RPC serves the same caller —
  -- authorization, derivation and computation inside SQL. The
  -- payload is exactly {supported, slots}: no derivation fields,
  -- no customer columns, and the booking's own instant is in the
  -- offered set (self-exclusion, WS10 decision).
  res := public.get_reschedule_offered_slots_for_operator(bk, d);
  IF res IS NULL THEN
    RAISE EXCEPTION 'RC-2: delegated member with bookings.edit got NULL from the protected operator RPC';
  END IF;
  IF NOT (res->>'supported')::boolean THEN
    RAISE EXCEPTION 'RC-2: protected RPC did not return a supported result: %', res;
  END IF;
  IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(res) AS k)
     <> ARRAY['slots', 'supported'] THEN
    RAISE EXCEPTION 'RC-2: protected RPC payload carries keys beyond supported/slots: %', res;
  END IF;
  IF NOT (res->'slots' @> jsonb_build_array(own_instant)) THEN
    RAISE EXCEPTION 'RC-2: own instant % not in the offered set: %', own_instant, res;
  END IF;
END $$;

-- ── RC-3: member without bookings.edit ──────────────────────────────
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000003', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(bk, current_date + 10);
  IF res IS NOT NULL THEN
    RAISE EXCEPTION 'RC-3: member without bookings.edit got a result from the protected RPC';
  END IF;
END $$;

-- ── RC-4: outsider + anonymous identity ─────────────────────────────
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000004', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(bk, current_date + 10);
  IF res IS NOT NULL THEN
    RAISE EXCEPTION 'RC-4: outsider (another tenant''s owner) got a result from the protected RPC';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(bk, current_date + 10);
  IF res IS NOT NULL THEN
    RAISE EXCEPTION 'RC-4: caller with no auth identity got a result from the protected RPC';
  END IF;
END $$;

RESET ROLE;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.get_reschedule_offered_slots_for_operator(uuid,date)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-4: anon can execute the protected operator RPC';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_reschedule_offered_slots_for_operator(uuid,date)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-4: authenticated cannot execute the protected operator RPC';
  END IF;
  IF to_regprocedure('public.get_reschedule_booking_context(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'RC-4: get_reschedule_booking_context still exists (WS12 drops the split context lookup)';
  END IF;
END $$;

-- ── RC-5: owner + super admin ───────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(bk, current_date + 10);
  IF res IS NULL OR NOT (res->>'supported')::boolean THEN
    RAISE EXCEPTION 'RC-5: owner was not served by the protected RPC: %', res;
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', current_setting('rc.super_admin_id'), true);
DO $$
DECLARE
  bk uuid := current_setting('rc.bk')::uuid;
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(bk, current_date + 10);
  IF res IS NULL OR NOT (res->>'supported')::boolean THEN
    RAISE EXCEPTION 'RC-5: super admin (no membership) was not served by the protected RPC: %', res;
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

-- ── RC-8: grant posture + payload shapes (WS12 REVISED) ───────────
DO $$
DECLARE
  d date := current_date + 10;
  tok uuid := '98500000-0000-0000-0000-000000000001';
  n int;
BEGIN
  -- The token picker stays anon-callable by design: the management
  -- token is the credential.
  IF NOT has_function_privilege('anon',
      'public.reschedule_offered_slots_by_management_token(uuid,date)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: anon cannot execute the token offered-slots function';
  END IF;

  -- WS12 REVISION: the arbitrary-parameter helpers are internal
  -- implementation details now — NO client role may execute them.
  -- (WS11 asserted authenticated COULD execute the parity helper;
  -- that grant was the exposure this round closes.)
  IF has_function_privilege('anon',
      'public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: anon can execute the parity offered-slots helper';
  END IF;
  IF has_function_privilege('authenticated',
      'public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: authenticated can execute the parity offered-slots helper (WS12 revokes it)';
  END IF;
  IF has_function_privilege('service_role',
      'public.reschedule_offered_slots_authoritative(uuid,uuid,uuid,uuid[],date,integer,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: service_role can execute the parity offered-slots helper (WS12 revokes it)';
  END IF;
  IF has_function_privilege('anon',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: anon can execute the exclusion-aware evaluator';
  END IF;
  IF has_function_privilege('authenticated',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: authenticated can execute the exclusion-aware evaluator (WS12 revokes it)';
  END IF;
  IF has_function_privilege('service_role',
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'RC-8: service_role can execute the exclusion-aware evaluator (WS12 revokes it)';
  END IF;

  -- The protected operator RPC returns one jsonb value: timestamps
  -- plus, where applicable, a typed reason — nothing else can
  -- leave it.
  IF (SELECT pg_catalog.format_type(prorettype, NULL)
      FROM pg_proc
      WHERE oid = 'public.get_reschedule_offered_slots_for_operator(uuid,date)'::regprocedure)
     <> 'jsonb' THEN
    RAISE EXCEPTION 'RC-8: protected operator RPC does not return jsonb';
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

-- ── RC-10: direct-RPC denial as client roles (WS12) ────────────────
-- The privilege assertions in RC-8 are catalog facts; these are the
-- same denials experienced by real callers. Even a fully authorized
-- owner gets a privilege ERROR (not an empty result) when calling
-- the arbitrary-parameter helpers directly — there is no callable
-- surface left that accepts caller-supplied tenant, derivation or
-- exclusion parameters. Anon is denied on the helpers AND on the
-- protected operator RPC itself.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE
  co uuid := '98100000-0000-0000-0000-000000000001';
  svc uuid := '98300000-0000-0000-0000-000000000001';
  sa uuid := '98200000-0000-0000-0000-000000000001';
  bk uuid := current_setting('rc.bk')::uuid;
  d date := current_date + 10;
  denied boolean;
BEGIN
  denied := false;
  BEGIN
    PERFORM * FROM public.reschedule_offered_slots_authoritative(co, svc, sa, ARRAY[sa], d, 1, bk);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'RC-10: authenticated owner executed the parity helper directly (arbitrary-parameter probe is open)';
  END IF;

  denied := false;
  BEGIN
    PERFORM * FROM public.availability_slots_authoritative_excluding(co, svc, sa, d, 1, bk);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'RC-10: authenticated owner executed the exclusion-aware evaluator directly (arbitrary-parameter probe is open)';
  END IF;
END $$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $$
DECLARE
  co uuid := '98100000-0000-0000-0000-000000000001';
  svc uuid := '98300000-0000-0000-0000-000000000001';
  sa uuid := '98200000-0000-0000-0000-000000000001';
  bk uuid := current_setting('rc.bk')::uuid;
  d date := current_date + 10;
  denied boolean;
BEGIN
  denied := false;
  BEGIN
    PERFORM public.get_reschedule_offered_slots_for_operator(bk, d);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'RC-10: anon executed the protected operator RPC';
  END IF;

  denied := false;
  BEGIN
    PERFORM * FROM public.reschedule_offered_slots_authoritative(co, svc, sa, ARRAY[sa], d, 1, bk);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'RC-10: anon executed the parity helper directly';
  END IF;

  denied := false;
  BEGIN
    PERFORM * FROM public.availability_slots_authoritative_excluding(co, svc, sa, d, 1, bk);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'RC-10: anon executed the exclusion-aware evaluator directly';
  END IF;
END $$;
RESET ROLE;

-- ── RC-11: database-side per-token rate limit (WS12) ────────────────
-- The token picker is directly callable through PostgREST as anon;
-- the TypeScript wrapper's limits cannot bind those callers, so
-- the cap lives in the definer (bucket 'reschedule.token.read',
-- SHA-256 token key, 120/hour). Exercised here through the actual
-- direct-RPC path, as anon.
DO $$
DECLARE
  t1000 timestamptz := ((current_date + 13)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  res jsonb; bk uuid;
BEGIN
  SELECT public.create_public_booking_serialized(
    '98100000-0000-0000-0000-000000000001', '98300000-0000-0000-0000-000000000001',
    '98200000-0000-0000-0000-000000000001', ARRAY['98200000-0000-0000-0000-000000000001'::uuid],
    t1000, 'RC Eleven', 'rc-11@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-11',
    t1000 - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN
    RAISE EXCEPTION 'RC-11 setup: admission was refused: %', res;
  END IF;
  UPDATE public.bookings SET management_token = '98500000-0000-0000-0000-000000000011' WHERE id = bk;
END $$;

SET LOCAL ROLE anon;
DO $$
DECLARE
  d date := current_date + 13;
  tok uuid := '98500000-0000-0000-0000-000000000011';
  other_tok uuid := '98500000-0000-0000-0000-000000000001';
  n int;
  i int;
BEGIN
  -- Calls 1..120 return the offered set.
  FOR i IN 1..120 LOOP
    SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok, d);
    IF n = 0 THEN
      RAISE EXCEPTION 'RC-11: token picker went empty at call % — before the 120/hour database cap', i;
    END IF;
  END LOOP;
  -- Call 121 exceeds the database-side cap and returns the same
  -- empty set as an invalid token: no oracle.
  SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok, d);
  IF n <> 0 THEN
    RAISE EXCEPTION 'RC-11: token picker still served slots past the 120/hour database cap';
  END IF;
  -- A different token is unaffected by this token's exhaustion.
  SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(other_tok, current_date + 10);
  IF n = 0 THEN
    RAISE EXCEPTION 'RC-11: a different token was throttled by another token''s cap';
  END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.rate_limits
    WHERE bucket = 'reschedule.token.read' AND hits >= 121
  ) THEN
    RAISE EXCEPTION 'RC-11: no counter row at 121 hits under bucket reschedule.token.read';
  END IF;
END $$;

-- ── RC-12: typed unsupported reasons from the protected RPC (WS12) ──
DO $$
DECLARE
  co uuid := '98100000-0000-0000-0000-000000000001';
  svc uuid := '98300000-0000-0000-0000-000000000001';
  sa uuid := '98200000-0000-0000-0000-000000000001';
  res jsonb; bk uuid;
BEGIN
  -- Shape A: cancelled booking.
  SELECT public.create_public_booking_serialized(co, svc, sa, ARRAY[sa],
    ((current_date + 14)::timestamp + time '10:00') AT TIME ZONE 'UTC',
    'RC Twelve A', 'rc-12a@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-12a',
    ((current_date + 14)::timestamp + time '10:00') AT TIME ZONE 'UTC' - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN RAISE EXCEPTION 'RC-12 setup A: admission was refused: %', res; END IF;
  UPDATE public.bookings SET status = 'cancelled'::public.booking_status WHERE id = bk;
  PERFORM set_config('rc.bk_cancelled', bk::text, true);

  -- Shape B: event service (dedicated service row, flagged as an
  -- event after admission — the RPC reads the flag at call time).
  INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
  VALUES ('98300000-0000-0000-0000-000000000012', co, 'RC event service', 30, 0, 0,
    1, false, 1, 0, 1000, true, 'single', ARRAY[sa]);
  SELECT public.create_public_booking_serialized(co, '98300000-0000-0000-0000-000000000012', sa, ARRAY[sa],
    ((current_date + 15)::timestamp + time '10:00') AT TIME ZONE 'UTC',
    'RC Twelve B', 'rc-12b@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-12b',
    ((current_date + 15)::timestamp + time '10:00') AT TIME ZONE 'UTC' - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN RAISE EXCEPTION 'RC-12 setup B: admission was refused: %', res; END IF;
  UPDATE public.services SET is_event = true WHERE id = '98300000-0000-0000-0000-000000000012';
  PERFORM set_config('rc.bk_event', bk::text, true);

  -- Shape C: booking whose primary staff assignment is gone.
  SELECT public.create_public_booking_serialized(co, svc, sa, ARRAY[sa],
    ((current_date + 16)::timestamp + time '10:00') AT TIME ZONE 'UTC',
    'RC Twelve C', 'rc-12c@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'rc-12c',
    ((current_date + 16)::timestamp + time '10:00') AT TIME ZONE 'UTC' - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN RAISE EXCEPTION 'RC-12 setup C: admission was refused: %', res; END IF;
  UPDATE public.bookings SET staff_id = NULL WHERE id = bk;
  PERFORM set_config('rc.bk_nostaff', bk::text, true);
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '98000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE
  res jsonb;
BEGIN
  res := public.get_reschedule_offered_slots_for_operator(current_setting('rc.bk_cancelled')::uuid, current_date + 14);
  IF res IS NULL OR (res->>'supported')::boolean OR res->>'reason' <> 'booking_not_reschedulable' THEN
    RAISE EXCEPTION 'RC-12: cancelled booking did not yield booking_not_reschedulable: %', res;
  END IF;
  res := public.get_reschedule_offered_slots_for_operator(current_setting('rc.bk_event')::uuid, current_date + 15);
  IF res IS NULL OR (res->>'supported')::boolean OR res->>'reason' <> 'event_booking' THEN
    RAISE EXCEPTION 'RC-12: event booking did not yield event_booking: %', res;
  END IF;
  res := public.get_reschedule_offered_slots_for_operator(current_setting('rc.bk_nostaff')::uuid, current_date + 16);
  IF res IS NULL OR (res->>'supported')::boolean OR res->>'reason' <> 'no_primary_staff' THEN
    RAISE EXCEPTION 'RC-12: staff-less booking did not yield no_primary_staff: %', res;
  END IF;
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'reschedule-offered-context.local.sql: all assertions passed'; END $$;
ROLLBACK;
