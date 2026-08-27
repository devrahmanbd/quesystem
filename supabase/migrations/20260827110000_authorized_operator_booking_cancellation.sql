-- Phase 4: authorized-operator cancellation with a separate customer-token path.
-- This migration creates durable post-commit work records only. It deliberately
-- contains no notification, calendar, telephony, webhook, queue-worker, or agent call.

-- `bookings.cancel` is a named grant, not a UI convention. Built-in cancellation
-- is least-privilege: owners and super admins are authorized; staff must receive a
-- company-scoped custom-role grant through the established role-permission flow.
INSERT INTO public.permissions (key, category, description)
VALUES ('bookings.cancel', 'bookings', 'Cancel an active booking within the current workspace')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES ('owner'::public.app_role, 'bookings.cancel')
ON CONFLICT DO NOTHING;

DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key = 'bookings.cancel';

-- This singleton is an operations-only future delivery control. It remains off and
-- cannot be read or changed by browser roles. Phase 4 contains no code that enables
-- it and no worker that could execute external work even if an operations role later
-- sets it to true under a separately approved release.
CREATE TABLE IF NOT EXISTS public.booking_cancellation_delivery_controls (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  delivery_enabled boolean NOT NULL DEFAULT false
);

INSERT INTO public.booking_cancellation_delivery_controls (singleton, delivery_enabled)
VALUES (true, false)
ON CONFLICT (singleton) DO NOTHING;

ALTER TABLE public.booking_cancellation_delivery_controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_cancellation_delivery_controls FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.booking_cancellation_delivery_controls TO service_role;

-- This is an immutable durable post-commit handling record, not a delivery outbox or
-- an executed provider workflow. Later delivery work must add its own explicit
-- provider-result, retry, compensation, audit, consent, rate-limit, and kill-switch
-- contract rather than mutating Phase 4 into a dispatcher.
CREATE TABLE IF NOT EXISTS public.booking_cancellation_work (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lifecycle_event_id uuid NOT NULL UNIQUE REFERENCES public.booking_lifecycle_events(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL UNIQUE,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  cancellation_reason text NOT NULL CHECK (char_length(btrim(cancellation_reason)) BETWEEN 1 AND 500),
  status text NOT NULL CHECK (status IN ('pending', 'skipped', 'failed', 'completed')),
  skip_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'skipped' AND skip_reason IS NOT NULL)
    OR (status <> 'skipped' AND skip_reason IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS booking_cancellation_work_company_created_idx
  ON public.booking_cancellation_work (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_cancellation_work_booking_created_idx
  ON public.booking_cancellation_work (booking_id, created_at DESC);

-- Cross-row integrity is enforced before an internal RPC insert (and any future
-- operations-only update). A work row must describe the exact cancellation audit
-- event, booking, tenant, operation id, and actor that created it.
CREATE OR REPLACE FUNCTION public.assert_booking_cancellation_work_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  event_row public.booking_lifecycle_events%ROWTYPE;
BEGIN
  SELECT * INTO event_row
  FROM public.booking_lifecycle_events
  WHERE id = NEW.lifecycle_event_id;

  IF NOT FOUND
    OR event_row.booking_id <> NEW.booking_id
    OR event_row.company_id <> NEW.company_id
    OR event_row.operation_id <> NEW.operation_id
    OR event_row.actor_id <> NEW.requested_by
    OR event_row.next_status <> 'cancelled'::public.booking_status THEN
    RAISE EXCEPTION 'booking_cancellation_work_integrity' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_cancellation_work_integrity ON public.booking_cancellation_work;
CREATE TRIGGER booking_cancellation_work_integrity
BEFORE INSERT OR UPDATE ON public.booking_cancellation_work
FOR EACH ROW EXECUTE FUNCTION public.assert_booking_cancellation_work_integrity();

ALTER TABLE public.booking_cancellation_work ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_cancellation_work FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.booking_cancellation_work TO authenticated;
GRANT ALL ON public.booking_cancellation_work TO service_role;

DROP POLICY IF EXISTS "booking cancellation work company read" ON public.booking_cancellation_work;
CREATE POLICY "booking cancellation work company read"
  ON public.booking_cancellation_work FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'bookings.view', company_id)
      AND EXISTS (
        SELECT 1
        FROM public.bookings b
        WHERE b.id = booking_cancellation_work.booking_id
          AND b.company_id = booking_cancellation_work.company_id
      )
    )
  );

-- Direct browser writes cannot bypass lifecycle validation, audit creation,
-- optimistic versioning, capability checks, or the durable-work transaction.
REVOKE UPDATE, DELETE ON public.bookings FROM authenticated;

-- Generic lifecycle transitions are no longer a cancellation authority path.
-- The dedicated function below records a cancellation reason, immutable lifecycle
-- event, and durable post-commit record in one transaction.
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
  IF _next_status = 'cancelled'::public.booking_status THEN
    RAISE EXCEPTION 'booking_transition_cancellation_required' USING ERRCODE = '22023';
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

  required_permission := 'bookings.edit';
  IF NOT public.has_permission(auth.uid(), required_permission, booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_transition_forbidden' USING ERRCODE = '42501';
  END IF;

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
    (booking_row.status = 'pending'::public.booking_status AND _next_status = 'confirmed'::public.booking_status)
    OR (booking_row.status = 'confirmed'::public.booking_status AND _next_status IN ('completed'::public.booking_status, 'no_show'::public.booking_status))
  ) THEN
    RAISE EXCEPTION 'booking_transition_invalid' USING ERRCODE = '22023';
  END IF;

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    status = _next_status,
    operation_version = b.operation_version + 1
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

CREATE OR REPLACE FUNCTION public.cancel_booking_for_authorized_operator(
  _booking_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _reason text
)
RETURNS TABLE (
  id uuid,
  status public.booking_status,
  operation_version integer,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz,
  cancellation_work_id uuid,
  cancellation_work_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  booking_row public.bookings%ROWTYPE;
  existing_event public.booking_lifecycle_events%ROWTYPE;
  previous_status public.booking_status;
  event_id uuid;
  work_row public.booking_cancellation_work%ROWTYPE;
  delivery_is_enabled boolean;
  normalized_reason text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_cancellation_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_reason := btrim(coalesce(_reason, ''));
  IF _expected_version < 1 OR char_length(normalized_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-cancellation:' || _booking_id::text, 0));
  SELECT * INTO booking_row FROM public.bookings WHERE bookings.id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_cancellation_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_company_member(booking_row.company_id, auth.uid())
  ) OR NOT public.has_permission(auth.uid(), 'bookings.cancel', booking_row.company_id) THEN
    RAISE EXCEPTION 'booking_cancellation_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Replay remains an authorization-checked read of the same actor/booking only,
  -- and fails closed when the durable record is unexpectedly absent or inconsistent.
  SELECT * INTO existing_event FROM public.booking_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF existing_event.booking_id <> _booking_id OR existing_event.actor_id <> auth.uid() THEN
      RAISE EXCEPTION 'booking_cancellation_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO work_row FROM public.booking_cancellation_work WHERE lifecycle_event_id = existing_event.id;
    IF NOT FOUND
      OR work_row.booking_id <> booking_row.id
      OR work_row.company_id <> booking_row.company_id
      OR work_row.operation_id <> _operation_id
      OR work_row.requested_by <> auth.uid() THEN
      RAISE EXCEPTION 'booking_cancellation_work_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
      booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at,
      work_row.id, work_row.status;
    RETURN;
  END IF;

  IF _expected_version <> booking_row.operation_version THEN
    RAISE EXCEPTION 'booking_cancellation_version_conflict' USING ERRCODE = '40001';
  END IF;
  IF booking_row.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status) THEN
    RAISE EXCEPTION 'booking_cancellation_invalid' USING ERRCODE = '22023';
  END IF;

  previous_status := booking_row.status;
  UPDATE public.bookings b SET
    status = 'cancelled'::public.booking_status,
    cancelled_at = now(),
    cancel_reason = normalized_reason,
    operation_version = b.operation_version + 1
  WHERE b.id = booking_row.id
  RETURNING * INTO booking_row;

  INSERT INTO public.booking_lifecycle_events (
    booking_id, company_id, actor_id, operation_id, previous_status, next_status, previous_version, next_version
  ) VALUES (
    booking_row.id, booking_row.company_id, auth.uid(), _operation_id, previous_status,
    'cancelled'::public.booking_status, _expected_version, booking_row.operation_version
  ) RETURNING booking_lifecycle_events.id INTO event_id;

  SELECT delivery_enabled INTO delivery_is_enabled
  FROM public.booking_cancellation_delivery_controls
  WHERE singleton = true
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_cancellation_delivery_control_missing' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.booking_cancellation_work (
    booking_id, company_id, lifecycle_event_id, operation_id, requested_by, cancellation_reason, status, skip_reason
  ) VALUES (
    booking_row.id, booking_row.company_id, event_id, _operation_id, auth.uid(), normalized_reason,
    CASE WHEN delivery_is_enabled THEN 'pending' ELSE 'skipped' END,
    CASE WHEN delivery_is_enabled THEN NULL ELSE 'delivery_disabled' END
  ) RETURNING * INTO work_row;

  RETURN QUERY SELECT booking_row.id, booking_row.status, booking_row.operation_version,
    booking_row.cancelled_at, booking_row.cancel_reason, booking_row.updated_at,
    work_row.id, work_row.status;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking_for_authorized_operator(uuid, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_booking_for_operator(uuid, integer, public.booking_status, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking_for_authorized_operator(uuid, integer, uuid, text) TO authenticated, service_role;
