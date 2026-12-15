-- Reschedule token RPC volatility + abuse cases (WS13, 2026-11-28;
-- migration 20261128120000_reschedule_token_rpc_volatility_and_ordering.sql).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file;
-- the transaction rolls back every seed row.
--
-- WS12 gave the token picker a database-side per-token rate limit
-- but left two defects WS13 corrects: the function was declared
-- STABLE while check_rate_limit WRITES rate-limit state, and the
-- counter ran BEFORE token resolution, so every random token an
-- attacker presented created a fresh rate_limits row with a fresh
-- budget. The corrected function is VOLATILE and resolves first:
-- unresolved tokens return empty without touching rate-limit state.
--
--   VOL-1   provolatile audit: the token function is 'v'; the
--           chain's writing mutations and check_rate_limit callers
--           are 'v'; the audited pure reads remain 's'.
--   ABUSE-1 random-token flood: 250 distinct random tokens as anon
--           all return empty AND create zero rate_limits rows
--           (bucket count and total count both unchanged).
--   ABUSE-2 valid-token cap preserved under the new ordering
--           (RC-11 re-run): calls 1..120 return the offered set,
--           call 121 returns empty, a different valid token is
--           unaffected, the counter row is keyed to the token.
--   ABUSE-3 direct check_rate_limit is denied to anon and to
--           authenticated (the shipped privilege boundary: owner +
--           service_role only).
--   ABUSE-4 victim pre-fill: no directly callable surface can move
--           the auth bucket counter for a victim key — after the
--           attempts, the victim's first legitimate service-role
--           check still passes and the row shows hits = 1 (started
--           by the legitimate call, not the attacker).
\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '60s';

-- ── Fixtures ────────────────────────────────────────────────────────
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('99000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ab-owner@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published)
VALUES
  ('99100000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000001', 'ab-tenant', 'AB tenant', 'UTC', true);

INSERT INTO public.user_roles (user_id, role)
VALUES ('99000000-0000-0000-0000-000000000001', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.staff_members (id, company_id, display_name, user_id) VALUES
  ('99200000-0000-0000-0000-000000000001', '99100000-0000-0000-0000-000000000001', 'AB Staff A', NULL);

INSERT INTO public.services (id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
  capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days, is_active, assignment_mode, assigned_staff_ids)
VALUES
  ('99300000-0000-0000-0000-000000000001', '99100000-0000-0000-0000-000000000001', 'AB service', 30, 0, 0,
   1, false, 1, 0, 1000, true, 'single',
   ARRAY['99200000-0000-0000-0000-000000000001'::uuid]);

INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT '99200000-0000-0000-0000-000000000001', w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

-- Two valid bookings with known management tokens: token A at
-- current_date + 18 (the "different token" witness), token B at
-- current_date + 20 (the cap-exhaustion subject).
DO $$
DECLARE
  res jsonb; bk uuid;
  t_a timestamptz := ((current_date + 18)::timestamp + time '10:00') AT TIME ZONE 'UTC';
  t_b timestamptz := ((current_date + 20)::timestamp + time '10:00') AT TIME ZONE 'UTC';
BEGIN
  SELECT public.create_public_booking_serialized(
    '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
    '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
    t_a, 'AB One', 'ab-1@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'ab-1',
    t_a - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN RAISE EXCEPTION 'AB setup A: admission was refused: %', res; END IF;
  UPDATE public.bookings SET management_token = '99a00000-0000-0000-0000-000000000001' WHERE id = bk;

  SELECT public.create_public_booking_serialized(
    '99100000-0000-0000-0000-000000000001', '99300000-0000-0000-0000-000000000001',
    '99200000-0000-0000-0000-000000000001', ARRAY['99200000-0000-0000-0000-000000000001'::uuid],
    t_b, 'AB Two', 'ab-2@example.invalid', NULL, NULL, 1, '{}'::jsonb, NULL, 'ab-2',
    t_b - interval '24 hours') INTO res;
  bk := (res->>'id')::uuid;
  IF bk IS NULL THEN RAISE EXCEPTION 'AB setup B: admission was refused: %', res; END IF;
  UPDATE public.bookings SET management_token = '99a00000-0000-0000-0000-000000000002' WHERE id = bk;
END $$;

-- ── VOL-1: provolatile audit ────────────────────────────────────────
DO $$
DECLARE
  v char;
BEGIN
  -- The corrected function: writes rate-limit state → VOLATILE.
  SELECT provolatile INTO v FROM pg_proc
  WHERE oid = 'public.reschedule_offered_slots_by_management_token(uuid, date)'::regprocedure;
  IF v <> 'v' THEN
    RAISE EXCEPTION 'VOL-1: token picker provolatile is %, expected v (it writes rate-limit state)', v;
  END IF;

  -- The chain's other writers / rate-limit callers stay VOLATILE.
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.check_rate_limit(text, text, integer, integer)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'VOL-1: check_rate_limit is not volatile';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.que_check_booking_abuse(uuid, text)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'VOL-1: que_check_booking_abuse (check_rate_limit caller) is not volatile';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.reschedule_booking_by_management_token(uuid, timestamp with time zone, integer)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'VOL-1: token reschedule mutation is not volatile';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.reschedule_booking_for_operator(uuid, integer, timestamp with time zone, uuid)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'VOL-1: operator reschedule mutation is not volatile';
  END IF;

  -- The audited pure reads remain STABLE.
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.get_reschedule_offered_slots_for_operator(uuid, date)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'VOL-1: protected operator RPC (pure read) is not stable';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.reschedule_offered_slots_authoritative(uuid, uuid, uuid, uuid[], date, integer, uuid)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'VOL-1: parity offered-set helper (pure read) is not stable';
  END IF;
  IF to_regprocedure('public.resolve_scheduling_location(uuid,uuid,uuid[],uuid,uuid)') IS NOT NULL THEN
    IF (SELECT provolatile FROM pg_proc WHERE oid = to_regprocedure(
      'public.availability_slots_authoritative_excluding(uuid,uuid,uuid,date,integer,uuid,uuid)'
    )) IS DISTINCT FROM 's' THEN
      RAISE EXCEPTION 'VOL-1: location-aware exclusion evaluator is not stable';
    END IF;
    IF (SELECT provolatile FROM pg_proc WHERE oid = to_regprocedure(
      'public.is_offered_slot_authoritative(uuid,uuid,uuid,timestamptz,integer,uuid,uuid)'
    )) IS DISTINCT FROM 's' THEN
      RAISE EXCEPTION 'VOL-1: location-aware offered-set membership is not stable';
    END IF;
  ELSE
    IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid)'::regprocedure) <> 's' THEN
      RAISE EXCEPTION 'VOL-1: exclusion-aware evaluator (pure read) is not stable';
    END IF;
    IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamp with time zone, integer)'::regprocedure) <> 's' THEN
      RAISE EXCEPTION 'VOL-1: offered-set membership helper (pure read) is not stable';
    END IF;
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamp with time zone, integer, uuid)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'VOL-1: offered-set membership helper, exclusion overload (pure read) is not stable';
  END IF;
END $$;

-- ── ABUSE-1: random-token flood creates zero rate-limit rows ────────
DO $$
BEGIN
  PERFORM set_config('ab.rl_bucket_before',
    (SELECT count(*)::text FROM public.rate_limits WHERE bucket = 'reschedule.token.read'), true);
  PERFORM set_config('ab.rl_total_before',
    (SELECT count(*)::text FROM public.rate_limits), true);
END $$;

SET LOCAL ROLE anon;
DO $$
DECLARE
  i int; n int;
  d date := current_date + 18;
BEGIN
  FOR i IN 1..250 LOOP
    SELECT count(*) INTO n
    FROM public.reschedule_offered_slots_by_management_token(
      ('99f00000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, d);
    IF n <> 0 THEN
      RAISE EXCEPTION 'ABUSE-1: random token % produced offered slots', i;
    END IF;
  END LOOP;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT count(*) FROM public.rate_limits WHERE bucket = 'reschedule.token.read')
     <> current_setting('ab.rl_bucket_before')::int THEN
    RAISE EXCEPTION 'ABUSE-1: random-token flood created rows in bucket reschedule.token.read (before %, now %)',
      current_setting('ab.rl_bucket_before'),
      (SELECT count(*) FROM public.rate_limits WHERE bucket = 'reschedule.token.read');
  END IF;
  IF (SELECT count(*) FROM public.rate_limits)
     <> current_setting('ab.rl_total_before')::int THEN
    RAISE EXCEPTION 'ABUSE-1: random-token flood changed the total rate_limits row count (before %, now %)',
      current_setting('ab.rl_total_before'),
      (SELECT count(*) FROM public.rate_limits);
  END IF;
END $$;

-- ── ABUSE-2: valid-token cap preserved (RC-11 under new ordering) ───
SET LOCAL ROLE anon;
DO $$
DECLARE
  d_b date := current_date + 20;
  d_a date := current_date + 18;
  tok_b uuid := '99a00000-0000-0000-0000-000000000002';
  tok_a uuid := '99a00000-0000-0000-0000-000000000001';
  n int; i int;
BEGIN
  FOR i IN 1..120 LOOP
    SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok_b, d_b);
    IF n = 0 THEN
      RAISE EXCEPTION 'ABUSE-2: valid token picker went empty at call % — before the 120/hour cap', i;
    END IF;
  END LOOP;
  SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok_b, d_b);
  IF n <> 0 THEN
    RAISE EXCEPTION 'ABUSE-2: valid token still served slots past the 120/hour cap';
  END IF;
  SELECT count(*) INTO n FROM public.reschedule_offered_slots_by_management_token(tok_a, d_a);
  IF n = 0 THEN
    RAISE EXCEPTION 'ABUSE-2: a different valid token was throttled by another token''s cap';
  END IF;
END $$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.rate_limits
    WHERE bucket = 'reschedule.token.read'
      AND key = 'tok:' || encode(sha256('99a00000-0000-0000-0000-000000000002'::text::bytea), 'hex')
      AND hits >= 121
  ) THEN
    RAISE EXCEPTION 'ABUSE-2: no counter row at 121 hits for the exhausted valid token';
  END IF;
END $$;

-- ── ABUSE-3: direct check_rate_limit denied to client roles ─────────
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.check_rate_limit(text, text, integer, integer)'::regprocedure, 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.check_rate_limit(text, text, integer, integer)'::regprocedure, 'EXECUTE')
     OR has_function_privilege('public', 'public.check_rate_limit(text, text, integer, integer)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION 'ABUSE-3: check_rate_limit is executable by a client role';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.check_rate_limit(text, text, integer, integer)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION 'ABUSE-3: service_role lost EXECUTE on check_rate_limit (legitimate callers would break)';
  END IF;
END $$;

SET LOCAL ROLE anon;
DO $$
DECLARE denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.check_rate_limit('auth.signin', 'victim@example.invalid|203.0.113.9', 5, 900);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'ABUSE-3: anon executed check_rate_limit directly';
  END IF;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '99000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.check_rate_limit('auth.signin', 'victim@example.invalid|203.0.113.9', 5, 900);
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  IF NOT denied THEN
    RAISE EXCEPTION 'ABUSE-3: authenticated executed check_rate_limit directly';
  END IF;
END $$;
RESET ROLE;

-- ── ABUSE-4: victim auth bucket cannot be pre-filled ────────────────
-- Every directly callable surface an unauthenticated attacker holds
-- has now been exercised (ABUSE-1's 250 token-RPC calls, ABUSE-3's
-- direct attempts). The victim's counter must not exist; the table
-- itself is also closed to client roles. The victim's FIRST
-- legitimate check (service_role — the auth path's actual role)
-- must still pass, and the row it creates must show hits = 1:
-- started by the legitimate call, not by the attacker.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.rate_limits
    WHERE bucket = 'auth.signin' AND key = 'victim@example.invalid|203.0.113.9'
  ) THEN
    RAISE EXCEPTION 'ABUSE-4: victim auth bucket row exists before any legitimate check (pre-filled?)';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.rate_limits
    WHERE bucket = 'auth.ip' AND key = '203.0.113.9'
  ) THEN
    RAISE EXCEPTION 'ABUSE-4: victim auth.ip row exists before any legitimate check (pre-filled?)';
  END IF;
  IF has_table_privilege('anon', 'public.rate_limits', 'INSERT')
     OR has_table_privilege('anon', 'public.rate_limits', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.rate_limits', 'INSERT')
     OR has_table_privilege('authenticated', 'public.rate_limits', 'UPDATE') THEN
    RAISE EXCEPTION 'ABUSE-4: a client role can write public.rate_limits directly';
  END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  ok boolean;
  h int;
BEGIN
  ok := public.check_rate_limit('auth.signin', 'victim@example.invalid|203.0.113.9', 5, 900);
  IF NOT ok THEN
    RAISE EXCEPTION 'ABUSE-4: victim''s first legitimate auth check was refused (bucket pre-filled by attacker)';
  END IF;
  SELECT hits INTO h FROM public.rate_limits
  WHERE bucket = 'auth.signin' AND key = 'victim@example.invalid|203.0.113.9';
  IF h <> 1 THEN
    RAISE EXCEPTION 'ABUSE-4: victim counter shows hits = %, expected 1 (the legitimate call only)', h;
  END IF;
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'reschedule-token-abuse.local.sql: all assertions passed'; END $$;
ROLLBACK;
