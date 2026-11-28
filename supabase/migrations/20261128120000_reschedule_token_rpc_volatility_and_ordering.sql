-- WS13 (2026-11-28): final security review of the reschedule read
-- contracts — token RPC volatility correction + resolve-before-count
-- ordering. One function is re-created; nothing else changes.
--
-- DEFECT 1 — VOLATILITY. reschedule_offered_slots_by_management_token
-- is declared STABLE (20261128100000, carried into 20261128110000),
-- but since WS12 it CALLS public.check_rate_limit, which WRITES
-- rate-limit state (an upsert into public.rate_limits). A function
-- with side effects must be VOLATILE: under a STABLE declaration the
-- planner may cache, hoist or coalesce evaluations, so the counting
-- calls that enforce the per-token cap can be skipped or merged —
-- the cap the WS12 proofs measured at the SQL level is not the cap
-- the declaration promises the planner. This migration re-creates
-- the function with the identical body and an explicit VOLATILE
-- declaration. (A full provolatile audit of every function the
-- DST-A → WS12 chain creates or alters was run against the
-- disposable database: this was the ONLY declaration that
-- contradicts its behavior. The booking mutations and
-- create_public_booking_serialized_internal are VOLATILE and write;
-- que_check_booking_abuse — the chain's other check_rate_limit
-- caller — carries no STABLE marker, i.e. VOLATILE by default, and
-- writes; every pure read in the set is STABLE and writes nothing.
-- The audit table is recorded in docs/handoffs/muse.md, WS13.)
--
-- DEFECT 2 — ORDERING / UNBOUNDED ROW CREATION. The WS12 body counts
-- BEFORE it resolves the token: check_rate_limit runs on every
-- call, keyed tok:<sha256(presented token)>. Every random token an
-- unauthenticated attacker presents therefore creates a NEW
-- rate_limits row (storage/write amplification via a public RPC)
-- and receives a fresh 120/hour budget — the cap never binds a
-- token-guessing flood at all. This migration moves the gate to
-- AFTER token resolution: a token that does not resolve to a
-- booking (invalid, expired, ineligible) returns the same empty
-- set as before WITHOUT touching rate-limit state — no row, no
-- increment. Only a resolved token is counted, and the count still
-- happens BEFORE the offered set is computed, so the cap protects
-- the expensive evaluator work exactly as WS12 intended. RC-11's
-- semantics for valid tokens are preserved unchanged (120 direct
-- calls return rows, the 121st returns empty, a different token is
-- unaffected); RC-6's invalid-token emptiness is preserved and now
-- additionally leaves zero rate-limit residue (proof ABUSE-1).
--
-- AUDITED, NO CHANGE — check_rate_limit privileges. The WS13 audit
-- of public.check_rate_limit across the whole chain finds:
-- SECURITY DEFINER, search_path pinned; EXECUTE held ONLY by the
-- owner and service_role (20260625141138 revoked PUBLIC / anon /
-- authenticated; the two later re-definitions are CREATE OR REPLACE
-- and preserve that ACL — verified in the disposable database via
-- has_function_privilege: PUBLIC=F, anon=F, authenticated=F,
-- service_role=T; direct calls as anon and as authenticated both
-- fail with permission denied). public.rate_limits: RLS enabled,
-- zero policies, grants to owner + service_role only. Every
-- legitimate caller executes as service_role (the auth brute-force
-- path checkAuthRateLimit, the rate-limit.server.ts Postgres
-- fallback and integrations.functions.ts all call through the
-- service-role admin client) or in definer-owner context (this
-- token function; que_check_booking_abuse). There is no direct
-- client-role surface to revoke, so this migration changes NO
-- privilege on check_rate_limit; ABUSE-3 / ABUSE-4 prove the
-- shipped boundary instead. (One pre-existing inventory note,
-- outside this chain: customer.functions.ts bind/unbind call
-- check_rate_limit through the caller's authenticated user client
-- and are therefore denied today — their limit is silently
-- unenforced. Recorded in the WS13 handoff; not changed here.)
--
-- Proofs: tests/security/reschedule-token-abuse.local.sql —
-- VOL-1 (provolatile = 'v' for the token function; the audited
-- pure reads remain 's'; the writing mutations remain 'v'),
-- ABUSE-1 (≥200 distinct random tokens as anon: all empty AND
-- zero rate_limits rows created), ABUSE-2 (RC-11 re-run under the
-- new ordering), ABUSE-3 (direct check_rate_limit denied for anon
-- and authenticated), ABUSE-4 (victim auth bucket cannot be
-- pre-filled through any directly callable surface; the victim's
-- first legitimate service-role check still passes with hits = 1).
-- RC-1..RC-12 and the SE / SO / FH proof sets are unchanged.
--
-- Files-only migration; never applied by this change. Applying it
-- is part of the OD3 migration-apply set (now 17 migrations) and
-- needs that authorization. Numbering: 20261128120000 — the chain's
-- previous tail is 20261128110000; 20261125070000 remains reserved
-- by the held D-1 fingerprint fix.

-- ─── Token picker: VOLATILE + resolve-before-count ─────────────────
-- Body identical to 20261128110000 except (a) the volatility
-- declaration and (b) the rate-limit gate's position (marked
-- inline): it now runs after the booking has been resolved from
-- the token, and only for a resolved token.
CREATE OR REPLACE FUNCTION public.reschedule_offered_slots_by_management_token(
  _token uuid,
  _local_date date
)
RETURNS TABLE (start_at timestamptz)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bk record;
BEGIN
  IF _token IS NULL OR _local_date IS NULL THEN
    RETURN;
  END IF;

  -- WS13 ordering: resolve the token to its booking FIRST. A token
  -- that does not resolve returns empty WITHOUT touching rate-limit
  -- state — no row, no increment — so a random-token flood can
  -- neither create unbounded rate_limits rows nor draw a fresh
  -- budget per guessed token.
  SELECT
    b.id,
    b.company_id,
    b.service_id,
    b.staff_id,
    b.assigned_staff_ids,
    COALESCE(b.party_size, 1) AS party_size,
    b.status,
    b.scheduled_at,
    COALESCE(s.is_event, false) AS is_event,
    COALESCE(s.allow_self_reschedule, true) AS allow_self_reschedule,
    COALESCE(s.reschedule_cutoff_hours, s.cancellation_window_hours, 24) AS cutoff_hours
  INTO bk
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.management_token = _token;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Database-side per-token rate limit (WS12), now applied only to
  -- a resolved token and still BEFORE the offered set is computed:
  -- direct PostgREST callers bypass the TypeScript wrapper and its
  -- limits, so the cap is enforced here, keyed by the SHA-256 of
  -- the presented token (the raw token is never stored), capped at
  -- 120 calls per hour — the same per-token cap the wrapper
  -- documents. Over the cap the function returns the same empty
  -- set as an invalid token — no oracle. Per-IP limiting for
  -- direct RPC callers is NOT claimed: PostgREST gives the definer
  -- no trustworthy client IP, so per-IP exists only at the wrapper.
  IF NOT public.check_rate_limit(
    'reschedule.token.read',
    'tok:' || encode(sha256(_token::text::bytea), 'hex'),
    120, 3600
  ) THEN
    RETURN;
  END IF;

  -- Booking-level gates: the shapes the token mutation refuses
  -- regardless of the target slot. Only pending/confirmed bookings
  -- have a reschedule picker at all (the operator contract's shape
  -- gate); events and self-reschedule-disabled services are refused
  -- by the mutation outright; and inside the cutoff window every
  -- reschedule is refused, so offering slots would over-promise.
  IF bk.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RETURN;
  END IF;
  IF bk.is_event OR NOT bk.allow_self_reschedule THEN
    RETURN;
  END IF;
  IF now() > bk.scheduled_at - (bk.cutoff_hours || ' hours')::interval THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT slots.start_at
  FROM public.reschedule_offered_slots_authoritative(
    bk.company_id,
    bk.service_id,
    bk.staff_id,
    bk.assigned_staff_ids,
    _local_date,
    bk.party_size,
    bk.id
  ) AS slots;
END;
$$;

-- Grants unchanged from 20261128100000 / 20261128110000 (CREATE OR
-- REPLACE preserves them; restated so the file is self-contained):
-- the management token is the credential, so anon keeps EXECUTE.
REVOKE ALL ON FUNCTION public.reschedule_offered_slots_by_management_token(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reschedule_offered_slots_by_management_token(uuid, date) TO anon, authenticated, service_role;
