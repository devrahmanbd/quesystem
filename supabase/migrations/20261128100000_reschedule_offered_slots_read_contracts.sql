-- WS11 (2026-11-28): reschedule offered-slots read contracts.
--
-- Three additions, all read-side; no existing function is redefined
-- and no admission or mutation semantics change.
--
--   1. get_reschedule_booking_context(_booking_id): the privileged
--      narrow lookup behind the operator picker endpoint
--      (getRescheduleOfferedSlots). WS10 read the booking through the
--      caller's RLS-scoped client, but the privacy boundary
--      (20261124000000) permits raw booking reads only to owners /
--      super admins ("bookings owner raw read") and to ASSIGNED
--      staff ("bookings staff read"). A delegated company member
--      holding bookings.edit who is not assigned to the booking
--      therefore could not read it, while the operator reschedule
--      RPC (SECURITY DEFINER, own checks) would let them mutate it
--      -- a read/mutation authority mismatch. This definer performs
--      the RPC's exact gate inside SQL --
--        (has_role super_admin OR is_company_member)
--        AND has_permission('bookings.edit')
--      judged against the BOOKING's company -- and returns only the
--      internal derivation fields the endpoint needs. Not-found and
--      not-authorized are indistinguishable: both return no row. No
--      customer columns, no tokens, nothing else is in the result
--      type. EXECUTE: authenticated + service_role only.
--
--   2. reschedule_offered_slots_authoritative(...): the parity
--      offered set shared by both reschedule pickers. WS10's
--      endpoint evaluated only the PRIMARY staff member's
--      self-excluded offered set, while both reschedule mutations
--      additionally run the arithmetic evaluator over EVERY
--      assignee -- SE-7 proved the resulting false offer (an instant
--      blocked only by a non-primary assignee's time off was offered
--      by the picker, then refused at mutation). This helper returns
--      exactly the instants that pass BOTH mutation slot checks:
--        (a) membership in the primary staff member's self-excluded
--            offered set (availability_slots_authoritative_excluding),
--        (b) is_booking_slot_available_authoritative over the full
--            assignee set at that instant, booking excluded.
--      The assignee set is derived here, once, from the raw
--      assigned_staff_ids + primary staff id, with the same set
--      semantics both mutations use (assigned list, primary always
--      included). It is the mutations' own composition -- not an
--      approximation and not a fallback. EXECUTE: authenticated +
--      service_role (the same posture as the excluding evaluator it
--      wraps, 20261128090000).
--
--   3. reschedule_offered_slots_by_management_token(_token,
--      _local_date): the customer picker's token-scoped read,
--      closing the WS10 asymmetry where the customer picker (public
--      getAvailableSlots, no exclusion) UNDER-offered against the
--      self-excluding token mutation. The booking is resolved FROM
--      THE TOKEN only -- no client-supplied ids -- and the slots are
--      the parity set from (2) for that booking. Booking-level gates
--      mirror the token mutation's slot-independent refusals:
--      cancelled/completed/no_show bookings, event services,
--      services with allow_self_reschedule = false, and a booking
--      already inside its reschedule cutoff window all return an
--      empty set. Invalid or foreign tokens return an empty set:
--      no enumeration, no PII (timestamps only). EXECUTE: anon +
--      authenticated + service_role, like booking_by_management_token.
--
-- Proofs: tests/security/reschedule-offered-context.local.sql
-- (RC-1..RC-8) and the revised SE-7 in
-- tests/security/reschedule-self-exclusion.local.sql.
--
-- Files-only migration; never applied by this change. Applying it is
-- part of the OD3 migration-apply set and needs that authorization.
-- Numbering: 20261128100000 -- the chain's previous tail is
-- 20261128090000 (self-exclusion); 20261125070000 is deliberately
-- NOT used (reserved by the held D-1 fingerprint fix).

-- ─── 1. Privileged narrow booking context for the operator picker ──
CREATE OR REPLACE FUNCTION public.get_reschedule_booking_context(
  _booking_id uuid
)
RETURNS TABLE (
  company_id uuid,
  service_id uuid,
  staff_id uuid,
  assigned_staff_ids uuid[],
  party_size integer,
  status public.booking_status,
  service_is_event boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.company_id,
    b.service_id,
    b.staff_id,
    b.assigned_staff_ids,
    COALESCE(b.party_size, 1),
    b.status,
    COALESCE(s.is_event, false)
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  WHERE b.id = _booking_id
    AND auth.uid() IS NOT NULL
    AND (
      public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR public.is_company_member(b.company_id, auth.uid())
    )
    AND public.has_permission(auth.uid(), 'bookings.edit', b.company_id);
$$;

REVOKE ALL ON FUNCTION public.get_reschedule_booking_context(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_reschedule_booking_context(uuid) TO authenticated, service_role;

-- ─── 2. Parity offered set (primary offered set ∩ all-assignee check)
CREATE OR REPLACE FUNCTION public.reschedule_offered_slots_authoritative(
  _company_id uuid,
  _service_id uuid,
  _primary_staff_id uuid,
  _assigned_staff_ids uuid[],
  _local_date date,
  _party_size integer,
  _exclude_booking_id uuid
)
RETURNS TABLE (start_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH target AS (
    SELECT ARRAY(
      SELECT DISTINCT v
      FROM unnest(
        COALESCE(_assigned_staff_ids, ARRAY[_primary_staff_id]::uuid[])
        || _primary_staff_id
      ) AS v
    ) AS staff_ids
  )
  SELECT offered.start_at
  FROM public.availability_slots_authoritative_excluding(
    _company_id,
    _service_id,
    _primary_staff_id,
    _local_date,
    COALESCE(_party_size, 1),
    _exclude_booking_id
  ) AS offered
  CROSS JOIN target
  WHERE public.is_booking_slot_available_authoritative(
    _company_id,
    _service_id,
    target.staff_ids,
    offered.start_at,
    COALESCE(_party_size, 1),
    _exclude_booking_id
  );
$$;

REVOKE ALL ON FUNCTION public.reschedule_offered_slots_authoritative(uuid, uuid, uuid, uuid[], date, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_offered_slots_authoritative(uuid, uuid, uuid, uuid[], date, integer, uuid) TO authenticated, service_role;

-- ─── 3. Token-scoped offered slots for the customer picker ─────────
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
