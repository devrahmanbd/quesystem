-- WS12 (2026-11-28): protected operator offered-slots RPC — closes
-- the arbitrary-parameter availability probe left by WS11's split
-- of authorization from computation (20261128100000).
--
-- THE EXPOSURE. 20261128100000 gated the booking READ correctly:
-- get_reschedule_booking_context checks membership + bookings.edit
-- inside SQL before returning derivation fields. But the
-- COMPUTATION stayed exposed:
--   * reschedule_offered_slots_authoritative(...) — SECURITY
--     DEFINER, caller-supplied company / service / staff /
--     assignment / party-size / exclusion parameters — granted
--     EXECUTE to authenticated (20261128100000);
--   * availability_slots_authoritative_excluding(...) — SECURITY
--     DEFINER, caller-supplied derivation + exclusion parameters —
--     granted EXECUTE to authenticated (20261128090000).
-- Any authenticated user could bypass the context lookup entirely
-- and probe ANY tenant's availability through direct PostgREST RPC
-- with arbitrary arguments. The operator mutation's authorization
-- does not protect read RPCs, and the TypeScript endpoint's
-- composition (context first, helper second) binds only callers
-- who choose to use the endpoint.
--
-- THE CORRECTION (this migration, forward-only):
--   1. get_reschedule_offered_slots_for_operator(_booking_id,
--      _local_date): a single protected RPC. It resolves the
--      booking inside SQL, resolves the company FROM THE BOOKING,
--      enforces the operator mutation's exact gate —
--        (has_role super_admin OR is_company_member)
--        AND has_permission('bookings.edit')
--      — against that company, derives service / primary staff /
--      all assigned staff / party size / status / event flag from
--      the booking, and computes the WS11 parity offered set
--      INSIDE the same SQL boundary. Return contract (jsonb):
--        NULL                                  missing booking OR
--                                              unauthorized caller
--                                              (indistinguishable);
--        {"supported": false, "reason": ...}   typed unsupported
--                                              shape (the WS10/11
--                                              reasons, unchanged);
--        {"supported": true, "slots": [...]}   offered UTC
--                                              timestamps only.
--      No derivation fields and no customer columns ever leave
--      the function. EXECUTE: authenticated + service_role.
--   2. The two arbitrary-parameter helpers become internal
--      implementation details: EXECUTE is revoked from PUBLIC,
--      anon, authenticated AND service_role. They remain callable
--      from within the SECURITY DEFINER bodies that compose them —
--      definer calls execute with the owner's privileges — so the
--      operator RPC (1), the token picker (4), the offered-set
--      membership helper and both reschedule mutations are
--      unaffected. (The membership helper
--      is_offered_slot_authoritative was already internal: both
--      overloads show EXECUTE to no client role.)
--   3. get_reschedule_booking_context is DROPPED. Its only callers
--      were the WS11 endpoint (rewired to (1) in the same change)
--      and its proofs. Under the corrected architecture its return
--      type — internal derivation fields delivered to the client —
--      is itself outside the boundary: derivation now happens
--      inside (1) and nothing but timestamps leaves.
--   4. The token picker gains a database-side per-token rate
--      limit. The TypeScript wrapper's limits (per-IP 300/h,
--      per-token 120/h) bind only wrapper callers; the RPC is
--      directly callable through PostgREST by anon, where no
--      trustworthy client IP exists. Inside the definer, every
--      call is counted with check_rate_limit — the chain's
--      existing fixed-window machinery (20260814093000) — under
--      bucket 'reschedule.token.read', keyed by the SHA-256 of
--      the presented token, capped at 120 calls per hour: the
--      same per-token cap the wrapper documents. Over the cap the
--      function returns the same empty set as an invalid token —
--      no oracle. Per-IP limiting for direct RPC callers is NOT
--      claimed: PostgREST gives the definer no trustworthy client
--      IP, so per-IP exists only at the wrapper. Body otherwise
--      verbatim from 20261128100000.
--
-- WHY FORWARD-ONLY: 20261128100000 has been reviewed (WS11) and
-- carried into integration PR #28; the reviewed chain stays intact
-- and this fix is a distinct, reviewable step on top of it. The
-- migration is applied NOWHERE live — verified 2026-11-28 against
-- the staging catalog: none of the read-contract functions
-- (get_reschedule_booking_context,
-- reschedule_offered_slots_authoritative,
-- reschedule_offered_slots_by_management_token) exist there; the
-- whole DST-A chain is unapplied on staging.
--
-- Proofs: tests/security/reschedule-offered-context.local.sql —
-- RC-1, RC-6, RC-7, RC-9 unchanged in outcome; RC-2..RC-5 re-proven
-- against the protected RPC after the context drop (same actor
-- outcomes); RC-8 REVISED to assert helper DENIAL (WS11 asserted
-- authenticated execution of the parity helper — that grant was
-- the exposure); RC-10 direct-RPC denial as client roles; RC-11
-- database-side token rate-limit cap; RC-12 typed unsupported
-- reasons from the protected RPC.
--
-- Files-only migration; never applied by this change. Applying it
-- is part of the OD3 migration-apply set (now 16 migrations) and
-- needs that authorization. Numbering: 20261128110000 — the
-- chain's previous tail is 20261128100000; 20261125070000 remains
-- reserved by the held D-1 fingerprint fix.

-- ─── 1. Protected operator offered-slots RPC ───────────────────────
CREATE OR REPLACE FUNCTION public.get_reschedule_offered_slots_for_operator(
  _booking_id uuid,
  _local_date date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bk record;
  offered_slots jsonb;
BEGIN
  IF _booking_id IS NULL OR _local_date IS NULL THEN
    RETURN NULL;
  END IF;
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  -- Resolve the booking and authorize against ITS company, inside
  -- SQL — the operator mutation's exact gate composition. A
  -- missing booking and an unauthorized caller take the same path
  -- to the same NULL: indistinguishable by design.
  SELECT
    b.company_id,
    b.service_id,
    b.staff_id,
    b.assigned_staff_ids,
    COALESCE(b.party_size, 1) AS party_size,
    b.status,
    COALESCE(s.is_event, false) AS service_is_event
  INTO bk
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.id = _booking_id
    AND (
      public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR public.is_company_member(b.company_id, auth.uid())
    )
    AND public.has_permission(auth.uid(), 'bookings.edit', b.company_id);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Typed unsupported shapes — the WS10/WS11 operator contract,
  -- now judged inside the same boundary.
  IF bk.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'booking_not_reschedulable');
  END IF;
  IF bk.service_is_event THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'event_booking');
  END IF;
  IF bk.staff_id IS NULL THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'no_primary_staff');
  END IF;

  -- The WS11 parity offered set, computed here: the primary staff
  -- member's self-excluded offered set intersected with the
  -- arithmetic evaluator over EVERY assignee — the mutation's own
  -- two checks, in the mutation's own composition. Timestamps
  -- only, formatted as UTC ISO-8601.
  SELECT COALESCE(
    jsonb_agg(
      to_char(s.start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ORDER BY s.start_at
    ),
    '[]'::jsonb
  )
  INTO offered_slots
  FROM public.reschedule_offered_slots_authoritative(
    bk.company_id,
    bk.service_id,
    bk.staff_id,
    bk.assigned_staff_ids,
    _local_date,
    bk.party_size,
    _booking_id
  ) AS s;

  RETURN jsonb_build_object('supported', true, 'slots', offered_slots);
END;
$$;

REVOKE ALL ON FUNCTION public.get_reschedule_offered_slots_for_operator(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_reschedule_offered_slots_for_operator(uuid, date) TO authenticated, service_role;

-- ─── 2. Token picker: database-side per-token rate limit ───────────
-- Body verbatim from 20261128100000 except the rate-limit gate
-- (marked inline). The anon grant is unchanged: the management
-- token is the credential.
CREATE OR REPLACE FUNCTION public.reschedule_offered_slots_by_management_token(
  _token uuid,
  _local_date date
)
RETURNS TABLE (start_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bk record;
BEGIN
  IF _token IS NULL OR _local_date IS NULL THEN
    RETURN;
  END IF;

  -- WS12: database-side per-token rate limit. Direct PostgREST
  -- callers bypass the TypeScript wrapper and its limits, so the
  -- cap is enforced here, keyed by the SHA-256 of the presented
  -- token (the raw token is never stored). Over the cap the
  -- function falls through to the same empty result as an invalid
  -- token — no oracle. See the header, item 4.
  IF NOT public.check_rate_limit(
    'reschedule.token.read',
    'tok:' || encode(sha256(_token::text::bytea), 'hex'),
    120, 3600
  ) THEN
    RETURN;
  END IF;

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

REVOKE ALL ON FUNCTION public.reschedule_offered_slots_by_management_token(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reschedule_offered_slots_by_management_token(uuid, date) TO anon, authenticated, service_role;

-- ─── 3. Helpers become internal implementation details ─────────────
-- Arbitrary-parameter surfaces: no client role may execute them.
-- SECURITY DEFINER bodies that compose them run as the owner and
-- are unaffected.
REVOKE ALL ON FUNCTION public.reschedule_offered_slots_authoritative(uuid, uuid, uuid, uuid[], date, integer, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- ─── 4. The split context lookup is dropped ────────────────────────
-- Superseded by (1): derivation no longer leaves the SQL boundary,
-- so a function returning derivation fields to the client has no
-- legitimate caller left.
DROP FUNCTION public.get_reschedule_booking_context(uuid);
