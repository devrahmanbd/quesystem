-- Phase 7.1: governed booking communication intents.
-- This migration records authoritative, redacted lifecycle intent facts only. It
-- deliberately creates no provider credential, email, SMS, WhatsApp, call/QBX,
-- AI, webhook, queue, cron, retry, calendar, template, action-link, or analytics
-- capability. `delivery_disabled` is truthful state, not a transient send result.

INSERT INTO public.permissions (key, category, description)
VALUES ('communications.manage', 'bookings', 'Read governed booking communication intent state')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES ('owner'::public.app_role, 'communications.manage')
ON CONFLICT DO NOTHING;

DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key = 'communications.manage';

-- The old key guarded a provider-settings UI, not the governed intent ledger.
-- Never retain it as an authority alias for the new communications surface.
DELETE FROM public.role_permissions WHERE permission_key = 'notifications.manage';
DELETE FROM public.permissions WHERE key = 'notifications.manage';

CREATE TABLE IF NOT EXISTS public.booking_communication_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  lifecycle_kind text NOT NULL CHECK (lifecycle_kind IN (
    'booking_created', 'booking_cancelled', 'booking_rescheduled'
  )),
  booking_operation_version integer NOT NULL CHECK (booking_operation_version >= 1),
  recipient_class text NOT NULL DEFAULT 'booking_participants'
    CHECK (recipient_class = 'booking_participants'),
  status text NOT NULL DEFAULT 'delivery_disabled'
    CHECK (status IN ('delivery_disabled', 'suppressed', 'cancelled')),
  reason_code text NOT NULL DEFAULT 'outbound_delivery_not_enabled'
    CHECK (reason_code IN (
      'outbound_delivery_not_enabled', 'booking_cancelled', 'recipient_suppressed'
    )),
  provenance text NOT NULL DEFAULT 'booking_lifecycle_trigger'
    CHECK (provenance = 'booking_lifecycle_trigger'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'delivery_disabled' AND reason_code = 'outbound_delivery_not_enabled')
    OR (status = 'suppressed' AND reason_code = 'recipient_suppressed')
    OR (status = 'cancelled' AND reason_code = 'booking_cancelled')
  ),
  UNIQUE (booking_id, booking_operation_version, lifecycle_kind, recipient_class)
);

CREATE INDEX IF NOT EXISTS booking_communication_intents_company_created_idx
  ON public.booking_communication_intents (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_communication_intents_booking_created_idx
  ON public.booking_communication_intents (booking_id, created_at DESC);

-- This table is an append-only audit ledger. It intentionally does not carry an
-- email address, phone, name, notes, message body, template, provider payload,
-- credential, action token, or provider acceptance/delivery result.
CREATE OR REPLACE FUNCTION public.assert_booking_communication_intent_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  booking_company_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'booking_communication_intents_immutable' USING ERRCODE = '42501';
  END IF;

  SELECT company_id INTO booking_company_id
  FROM public.bookings
  WHERE id = NEW.booking_id;

  IF NOT FOUND
    OR booking_company_id <> NEW.company_id
    OR NEW.provenance <> 'booking_lifecycle_trigger'
    OR NEW.status <> 'delivery_disabled'
    OR NEW.reason_code <> 'outbound_delivery_not_enabled'
    OR NEW.recipient_class <> 'booking_participants' THEN
    RAISE EXCEPTION 'booking_communication_intent_integrity' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_communication_intents_integrity
  ON public.booking_communication_intents;
CREATE TRIGGER booking_communication_intents_integrity
BEFORE INSERT OR UPDATE OR DELETE ON public.booking_communication_intents
FOR EACH ROW EXECUTE FUNCTION public.assert_booking_communication_intent_integrity();

CREATE TABLE IF NOT EXISTS public.booking_communication_intent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_id uuid NOT NULL REFERENCES public.booking_communication_intents(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action = 'created'),
  previous_status text,
  next_status text NOT NULL CHECK (next_status IN ('delivery_disabled', 'suppressed', 'cancelled')),
  source_booking_operation_version integer NOT NULL CHECK (source_booking_operation_version >= 1),
  provenance text NOT NULL CHECK (provenance = 'booking_lifecycle_trigger'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_status IS NULL),
  UNIQUE (intent_id, action)
);

CREATE INDEX IF NOT EXISTS booking_communication_intent_events_company_created_idx
  ON public.booking_communication_intent_events (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_communication_intent_events_intent_created_idx
  ON public.booking_communication_intent_events (intent_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.assert_booking_communication_intent_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  intent_row public.booking_communication_intents%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'booking_communication_intent_events_immutable' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO intent_row
  FROM public.booking_communication_intents
  WHERE id = NEW.intent_id;

  IF NOT FOUND
    OR intent_row.company_id <> NEW.company_id
    OR NEW.action <> 'created'
    OR NEW.previous_status IS NOT NULL
    OR NEW.next_status <> intent_row.status
    OR NEW.source_booking_operation_version <> intent_row.booking_operation_version
    OR NEW.provenance <> intent_row.provenance THEN
    RAISE EXCEPTION 'booking_communication_intent_event_integrity' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_communication_intent_events_integrity
  ON public.booking_communication_intent_events;
CREATE TRIGGER booking_communication_intent_events_integrity
BEFORE INSERT OR UPDATE OR DELETE ON public.booking_communication_intent_events
FOR EACH ROW EXECUTE FUNCTION public.assert_booking_communication_intent_event_integrity();

-- Legacy token-based cancellation/reschedule functions predate booking
-- operation_version. Normalize a meaningful old-version update at the table
-- boundary without double-incrementing Phase 2's authoritative operator RPC.
CREATE OR REPLACE FUNCTION public.normalize_booking_lifecycle_operation_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.status IS DISTINCT FROM OLD.status OR NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at)
    AND NEW.operation_version = OLD.operation_version THEN
    NEW.operation_version := OLD.operation_version + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_normalize_lifecycle_operation_version ON public.bookings;
CREATE TRIGGER bookings_normalize_lifecycle_operation_version
BEFORE UPDATE OF status, scheduled_at ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.normalize_booking_lifecycle_operation_version();

CREATE OR REPLACE FUNCTION public.record_governed_booking_communication_intent(
  _booking_id uuid,
  _company_id uuid,
  _lifecycle_kind text,
  _booking_operation_version integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_intent public.booking_communication_intents%ROWTYPE;
BEGIN
  IF _booking_id IS NULL OR _company_id IS NULL
    OR _lifecycle_kind NOT IN ('booking_created', 'booking_cancelled', 'booking_rescheduled')
    OR _booking_operation_version < 1 THEN
    RAISE EXCEPTION 'booking_communication_intent_invalid_source' USING ERRCODE = '22023';
  END IF;

  -- A booking-row lock serializes duplicate physical triggers and makes the
  -- semantic uniqueness constraint a deterministic idempotency boundary.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:booking-communication-intent:' || _booking_id::text || ':'
      || _booking_operation_version::text || ':' || _lifecycle_kind,
    0
  ));

  INSERT INTO public.booking_communication_intents (
    company_id, booking_id, lifecycle_kind, booking_operation_version,
    recipient_class, status, reason_code, provenance
  ) VALUES (
    _company_id, _booking_id, _lifecycle_kind, _booking_operation_version,
    'booking_participants', 'delivery_disabled', 'outbound_delivery_not_enabled',
    'booking_lifecycle_trigger'
  )
  ON CONFLICT (booking_id, booking_operation_version, lifecycle_kind, recipient_class)
  DO NOTHING
  RETURNING * INTO inserted_intent;

  IF FOUND THEN
    INSERT INTO public.booking_communication_intent_events (
      intent_id, company_id, action, previous_status, next_status,
      source_booking_operation_version, provenance
    ) VALUES (
      inserted_intent.id, inserted_intent.company_id, 'created', NULL,
      inserted_intent.status, inserted_intent.booking_operation_version,
      inserted_intent.provenance
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.capture_governed_booking_communication_intent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  lifecycle_kind text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    lifecycle_kind := 'booking_created';
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'cancelled'::public.booking_status THEN
    lifecycle_kind := 'booking_cancelled';
  ELSIF NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at THEN
    lifecycle_kind := 'booking_rescheduled';
  ELSE
    RETURN NEW;
  END IF;

  PERFORM public.record_governed_booking_communication_intent(
    NEW.id, NEW.company_id, lifecycle_kind, NEW.operation_version
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_capture_governed_communication_intent ON public.bookings;
CREATE TRIGGER bookings_capture_governed_communication_intent
AFTER INSERT OR UPDATE OF status, scheduled_at ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.capture_governed_booking_communication_intent();

ALTER TABLE public.booking_communication_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_communication_intent_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.booking_communication_intents FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.booking_communication_intent_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.booking_communication_intents TO authenticated, service_role;
GRANT SELECT ON public.booking_communication_intent_events TO authenticated, service_role;

DROP POLICY IF EXISTS "governed booking communication intents manager read"
  ON public.booking_communication_intents;
CREATE POLICY "governed booking communication intents manager read"
  ON public.booking_communication_intents FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = booking_communication_intents.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'communications.manage', company_id)
    )
  );

DROP POLICY IF EXISTS "governed booking communication intent events manager read"
  ON public.booking_communication_intent_events;
CREATE POLICY "governed booking communication intent events manager read"
  ON public.booking_communication_intent_events FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = booking_communication_intent_events.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'communications.manage', company_id)
    )
  );

-- The former provider-settings permission and direct data paths cannot be used
-- as a fall-through delivery channel. The only tables introduced here are
-- append-only inside security-definer triggers; even service_role is read-only.
REVOKE ALL ON public.notification_templates FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.notification_log FROM PUBLIC, anon, authenticated, service_role;

-- `company_secrets` also contains non-communications payment settings, so it
-- cannot be blanket-revoked without changing an unrelated payment boundary.
-- Preserve existing values for an operator-reviewed migration, but prevent any
-- role using the application table path from inserting or changing the legacy
-- communications credentials. The typed server surface also no longer reads or
-- accepts these fields. A database owner may perform a separately audited data
-- retirement; this migration never destroys credentials automatically.
CREATE OR REPLACE FUNCTION public.block_legacy_communication_secret_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND (
    NEW.resend_api_key IS NOT NULL
    OR NEW.twilio_account_sid IS NOT NULL
    OR NEW.twilio_auth_token IS NOT NULL
    OR NEW.twilio_from_number IS NOT NULL
    OR NEW.ultramsg_instance_id IS NOT NULL
    OR NEW.ultramsg_token IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'legacy_communication_credentials_disabled' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.resend_api_key IS DISTINCT FROM OLD.resend_api_key
    OR NEW.twilio_account_sid IS DISTINCT FROM OLD.twilio_account_sid
    OR NEW.twilio_auth_token IS DISTINCT FROM OLD.twilio_auth_token
    OR NEW.twilio_from_number IS DISTINCT FROM OLD.twilio_from_number
    OR NEW.ultramsg_instance_id IS DISTINCT FROM OLD.ultramsg_instance_id
    OR NEW.ultramsg_token IS DISTINCT FROM OLD.ultramsg_token
  ) THEN
    RAISE EXCEPTION 'legacy_communication_credentials_disabled' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS company_secrets_block_legacy_communication_credentials ON public.company_secrets;
CREATE TRIGGER company_secrets_block_legacy_communication_credentials
BEFORE INSERT OR UPDATE ON public.company_secrets
FOR EACH ROW EXECUTE FUNCTION public.block_legacy_communication_secret_mutation();

REVOKE ALL ON FUNCTION public.record_governed_booking_communication_intent(uuid, uuid, text, integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.capture_governed_booking_communication_intent()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.normalize_booking_lifecycle_operation_version()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.block_legacy_communication_secret_mutation()
  FROM PUBLIC, anon, authenticated, service_role;
