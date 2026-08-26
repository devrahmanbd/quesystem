-- Phase 2: tenant-safe operator lifecycle transitions.
-- This migration intentionally introduces no outbound provider, notification,
-- calendar, webhook, queue, or autonomous-agent side effect.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS operation_version integer NOT NULL DEFAULT 1
  CHECK (operation_version >= 1);

CREATE TABLE IF NOT EXISTS public.booking_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  operation_id uuid NOT NULL UNIQUE,
  previous_status public.booking_status NOT NULL,
  next_status public.booking_status NOT NULL,
  previous_version integer NOT NULL CHECK (previous_version >= 1),
  next_version integer NOT NULL CHECK (next_version = previous_version + 1),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS booking_lifecycle_events_booking_created_idx
  ON public.booking_lifecycle_events (booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_lifecycle_events_company_created_idx
  ON public.booking_lifecycle_events (company_id, created_at DESC);

ALTER TABLE public.booking_lifecycle_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_lifecycle_events FROM anon, authenticated;
GRANT SELECT ON public.booking_lifecycle_events TO authenticated;
GRANT ALL ON public.booking_lifecycle_events TO service_role;

DROP POLICY IF EXISTS "booking lifecycle events company read" ON public.booking_lifecycle_events;
CREATE POLICY "booking lifecycle events company read"
  ON public.booking_lifecycle_events FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'bookings.view', company_id)
    )
  );

-- Keep the separate customer-email self-view policy in place. This policy is
-- only the operator queue path and requires a tenant-scoped permission.
DROP POLICY IF EXISTS "bookings company read" ON public.bookings;
DROP POLICY IF EXISTS "bookings operator read with permission" ON public.bookings;
CREATE POLICY "bookings operator read with permission"
  ON public.bookings FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'bookings.view', company_id)
    )
  );

-- Direct table mutation cannot bypass transition validation, audit creation,
-- version checks, or the action-specific permission split below.
DROP POLICY IF EXISTS "bookings company manage" ON public.bookings;
REVOKE UPDATE, DELETE ON public.bookings FROM authenticated;

CREATE OR REPLACE FUNCTION public.can_view_booking_queue(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(_company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'bookings.view', _company_id)
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.transition_booking_for_operator(
  _booking_id uuid,
  _expected_version integer,
  _next_status public.booking_status,
  _operation_id uuid
)
RETURNS TABLE (
  id uuid,
  status public.booking_status,
  operation_version integer,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_row public.bookings%ROWTYPE;
  previous_status public.booking_status;
  existing_event public.booking_lifecycle_events%ROWTYPE;
  required_permission text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_transition_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version < 1 THEN
    RAISE EXCEPTION 'booking_transition_invalid_version' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-transition:' || _booking_id::text, 0));

  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_transition_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_company_member(booking_row.company_id, auth.uid())
  ) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  required_permission := CASE WHEN _next_status = 'cancelled'::public.booking_status
    THEN 'bookings.cancel' ELSE 'bookings.edit' END;
  IF NOT public.has_permission(auth.uid(), required_permission, booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  -- A retried operation is only idempotent for the same authenticated actor and
  -- booking after the same tenant/capability checks as a new operation. This
  -- avoids using an opaque operation UUID as a read bypass across tenants.
  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'booking_transition_operation_conflict' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
      booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
    RETURN;
  END IF;

  IF _expected_version <> booking_row.operation_version THEN
    RAISE EXCEPTION 'booking_transition_conflict' USING ERRCODE = '40001';
  END IF;
  IF NOT (
    (booking_row.status = 'pending'::public.booking_status
      AND _next_status IN ('confirmed'::public.booking_status, 'cancelled'::public.booking_status))
    OR (booking_row.status = 'confirmed'::public.booking_status
      AND _next_status IN ('completed'::public.booking_status, 'cancelled'::public.booking_status, 'no_show'::public.booking_status))
  ) THEN
    RAISE EXCEPTION 'booking_transition_invalid' USING ERRCODE = '22023';
  END IF;

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    status = _next_status,
    operation_version = b.operation_version + 1,
    cancelled_at = CASE WHEN _next_status = 'cancelled'::public.booking_status THEN now() ELSE b.cancelled_at END,
    cancel_reason = CASE WHEN _next_status = 'cancelled'::public.booking_status THEN NULL ELSE b.cancel_reason END
  WHERE b.id = booking_row.id
  RETURNING * INTO booking_row;

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, operation_id, previous_status, next_status, previous_version, next_version
  ) VALUES (
    booking_row.id, booking_row.company_id, auth.uid(), _operation_id, previous_status, _next_status,
    _expected_version, booking_row.operation_version
  );

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.can_view_booking_queue(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_booking_queue(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) TO authenticated, service_role;
