-- Disposable-only Phase 7 authority evidence. The guarded runner accepts only
-- a named loopback target, seeds transaction-local fixtures, and ends in
-- ROLLBACK. Never use it against production, shared staging, or real customers.
BEGIN;
SET LOCAL statement_timeout = '15s';
SELECT set_config('app.security_test_target', :'p7_target_marker', true);

DO $$
BEGIN
  IF current_setting('app.security_test_target', true) IS DISTINCT FROM 'p7-disposable' THEN
    RAISE EXCEPTION 'Phase 7 authority fixture requires the runner-only disposable target marker';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('81000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p7-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('81000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p7-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('81000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p7-communications-manager@example.invalid', '{}', '{}', now(), now()),
  ('81000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p7-staff@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'p7-communications-a', 'P7 communications tenant A', false),
  ('82000000-0000-0000-0000-000000000002', '81000000-0000-0000-0000-000000000002', 'p7-communications-b', 'P7 communications tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000003', 'staff'),
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000004', 'staff');

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('81000000-0000-0000-0000-000000000001', 'owner'),
  ('81000000-0000-0000-0000-000000000002', 'owner'),
  ('81000000-0000-0000-0000-000000000003', 'staff'),
  ('81000000-0000-0000-0000-000000000004', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_roles (id, company_id, name, description, created_by)
VALUES ('83000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'P7 communications manager', 'Disposable governed communications capability', '81000000-0000-0000-0000-000000000001');
INSERT INTO public.custom_role_permissions (custom_role_id, permission_key)
VALUES ('83000000-0000-0000-0000-000000000001', 'communications.manage');
INSERT INTO public.user_custom_roles (user_id, custom_role_id)
VALUES ('81000000-0000-0000-0000-000000000003', '83000000-0000-0000-0000-000000000001');

-- Booking inserts are the only intended producer. The trigger must create a
-- redacted `delivery_disabled` fact and exactly one append-only event.
INSERT INTO public.bookings (id, company_id, customer_name, customer_email, scheduled_at, status, created_at, updated_at)
VALUES
  ('84000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'P7 tenant A customer', 'p7-a@example.invalid', now() + interval '2 days', 'pending', now(), now()),
  ('84000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000002', 'P7 tenant B customer', 'p7-b@example.invalid', now() + interval '2 days', 'pending', now(), now());

DO $$
BEGIN
  IF (SELECT count(*) FROM public.booking_communication_intents
      WHERE booking_id = '84000000-0000-0000-0000-000000000001'
        AND lifecycle_kind = 'booking_created'
        AND booking_operation_version = 1
        AND status = 'delivery_disabled'
        AND reason_code = 'outbound_delivery_not_enabled'
        AND recipient_class = 'booking_participants'
        AND provenance = 'booking_lifecycle_trigger') <> 1
    OR (SELECT count(*) FROM public.booking_communication_intent_events
        WHERE company_id = '82000000-0000-0000-0000-000000000001'
          AND action = 'created'
          AND next_status = 'delivery_disabled'
          AND source_booking_operation_version = 1) <> 1 THEN
    RAISE EXCEPTION 'booking insert did not create one truthful delivery-disabled governed intent and event';
  END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000001', true);

-- Direct owner reads the redacted facts but has no direct insert/update/delete
-- or callable producer function path.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.booking_communication_intents
      WHERE company_id = '82000000-0000-0000-0000-000000000001') <> 1 THEN
    RAISE EXCEPTION 'direct tenant owner cannot read its governed communication intent';
  END IF;
END $$;

DO $$
BEGIN
  INSERT INTO public.booking_communication_intents (
    company_id, booking_id, lifecycle_kind, booking_operation_version,
    recipient_class, status, reason_code, provenance
  ) VALUES (
    '82000000-0000-0000-0000-000000000001', '84000000-0000-0000-0000-000000000001',
    'booking_created', 99, 'booking_participants', 'delivery_disabled',
    'outbound_delivery_not_enabled', 'booking_lifecycle_trigger'
  );
  RAISE EXCEPTION 'direct governed communication intent insert unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  UPDATE public.booking_communication_intents
  SET status = 'suppressed', reason_code = 'recipient_suppressed'
  WHERE company_id = '82000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'direct governed communication intent mutation unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  UPDATE public.booking_communication_intent_events SET action = 'created'
  WHERE company_id = '82000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'append-only communication intent event mutation unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

DO $$
BEGIN
  PERFORM public.record_governed_booking_communication_intent(
    '84000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001',
    'booking_created', 1
  );
  RAISE EXCEPTION 'authenticated caller unexpectedly invoked the trigger-only communication producer';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- The existing authoritative booking cancellation command must result in one
-- matching cancellation intent at the new booking operation version, without a
-- provider send, retry, or false delivery state.
DO $$
DECLARE cancelled_booking record;
BEGIN
  SELECT * INTO cancelled_booking
  FROM public.cancel_booking_for_authorized_operator(
    '84000000-0000-0000-0000-000000000001', 1,
    '85000000-0000-0000-0000-000000000001', 'Disposable governed communication intent proof'
  );
  IF cancelled_booking.status <> 'cancelled' OR cancelled_booking.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_communication_intents
        WHERE booking_id = cancelled_booking.id
          AND lifecycle_kind = 'booking_cancelled'
          AND booking_operation_version = 2
          AND status = 'delivery_disabled'
          AND reason_code = 'outbound_delivery_not_enabled') <> 1
    OR (SELECT count(*) FROM public.booking_communication_intent_events event_row
        JOIN public.booking_communication_intents intent_row ON intent_row.id = event_row.intent_id
        WHERE intent_row.booking_id = cancelled_booking.id
          AND intent_row.lifecycle_kind = 'booking_cancelled'
          AND event_row.source_booking_operation_version = 2
          AND event_row.next_status = 'delivery_disabled') <> 1 THEN
    RAISE EXCEPTION 'authoritative cancellation did not produce one truthful delivery-disabled governed intent';
  END IF;
END $$;

-- The same booking command replay creates no duplicate communication fact.
DO $$
DECLARE replay_booking record;
BEGIN
  SELECT * INTO replay_booking
  FROM public.cancel_booking_for_authorized_operator(
    '84000000-0000-0000-0000-000000000001', 1,
    '85000000-0000-0000-0000-000000000001', 'Disposable governed communication intent proof'
  );
  IF replay_booking.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_communication_intents
        WHERE booking_id = replay_booking.id AND lifecycle_kind = 'booking_cancelled') <> 1 THEN
    RAISE EXCEPTION 'booking command replay created a duplicate communication intent';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000003', true);

-- Delegated communications manager may read its tenant’s redacted records, but
-- the capability does not create a send, retry, template, or producer right.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.booking_communication_intents
      WHERE company_id = '82000000-0000-0000-0000-000000000001') <> 2 THEN
    RAISE EXCEPTION 'delegated communications manager cannot read tenant A governed intent state';
  END IF;
  IF EXISTS (SELECT 1 FROM public.booking_communication_intents
             WHERE company_id = '82000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'delegated communications manager can read tenant B intent state';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000004', true);

-- Membership without the capability is not an intent read bypass.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.booking_communication_intents
             WHERE company_id = '82000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM public.booking_communication_intent_events
               WHERE company_id = '82000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'staff without communications.manage can read governed communication state';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81000000-0000-0000-0000-000000000002', true);

-- Another direct company owner has no access to tenant A’s intent or event rows.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.booking_communication_intents
             WHERE company_id = '82000000-0000-0000-0000-000000000001')
    OR EXISTS (SELECT 1 FROM public.booking_communication_intent_events
               WHERE company_id = '82000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'tenant B owner can read tenant A communication state';
  END IF;
END $$;

-- Legacy provider tables remain non-writable from every application role.
DO $$
BEGIN
  IF has_table_privilege(current_user, 'public.notification_templates', 'INSERT')
    OR has_table_privilege(current_user, 'public.notification_log', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated application role retains legacy notification write privilege';
  END IF;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P7_LOCAL_GOVERNED_COMMUNICATION_INTENT_AUTHORITY_OK' AS result;
