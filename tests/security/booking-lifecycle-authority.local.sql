\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '15s';

-- These identities and records exist only inside this transaction. The runner
-- accepts an explicitly local Docker socket and rolls all fixtures back.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('11000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p2-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('11000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p2-owner-b@example.invalid', '{}', '{}', now(), now());

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('22000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'p2-lifecycle-a', 'P2 lifecycle tenant A', false),
  ('22000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000002', 'p2-lifecycle-b', 'P2 lifecycle tenant B', false);

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('11000000-0000-0000-0000-000000000001', 'owner'),
  ('11000000-0000-0000-0000-000000000002', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.bookings (id, company_id, customer_name, customer_email, scheduled_at, status, created_at, updated_at)
VALUES
  ('33000000-0000-0000-0000-000000000001', '22000000-0000-0000-0000-000000000001', 'P2 Tenant A customer', 'p2-a@example.invalid', now() + interval '1 day', 'pending', now(), now()),
  ('33000000-0000-0000-0000-000000000002', '22000000-0000-0000-0000-000000000002', 'P2 Tenant B customer', 'p2-b@example.invalid', now() + interval '1 day', 'pending', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);

-- Owner A may perform exactly one valid lifecycle command for their tenant.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );

  IF transition_row.status <> 'confirmed' OR transition_row.operation_version <> 2 THEN
    RAISE EXCEPTION 'valid owner transition did not advance booking state/version';
  END IF;
  IF (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 1 THEN
    RAISE EXCEPTION 'valid owner transition did not create exactly one audit event';
  END IF;
END $$;

-- A double submit reuses the same operation without creating another event.
DO $$
DECLARE transition_row record;
BEGIN
  SELECT * INTO transition_row
  FROM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );
  IF transition_row.status <> 'confirmed' OR transition_row.operation_version <> 2
    OR (SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id = transition_row.id) <> 1 THEN
    RAISE EXCEPTION 'same operation was not safely idempotent';
  END IF;
END $$;

-- The earlier version cannot overwrite the state after a successful command.
DO $$
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000001', 1, 'completed', '44000000-0000-0000-0000-000000000002'
  );
  RAISE EXCEPTION 'stale lifecycle version unexpectedly succeeded';
EXCEPTION WHEN serialization_failure THEN NULL;
END $$;

-- Direct client table mutation is denied even for the owner.
DO $$
BEGIN
  UPDATE public.bookings SET status = 'cancelled' WHERE id = '33000000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'direct booking update unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

-- Owner A has the same global owner role as B, but must never transition B's
-- booking. This assertion protects against a global role grant becoming a
-- cross-tenant function bypass.
DO $$
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000002', 1, 'confirmed', '44000000-0000-0000-0000-000000000003'
  );
  RAISE EXCEPTION 'cross-tenant lifecycle transition unexpectedly succeeded';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000002', true);

-- A different tenant cannot turn owner A's operation UUID into a read path or
-- reuse it on its own booking; the command returns a conflict before mutation.
DO $$
BEGIN
  PERFORM public.transition_booking_for_operator(
    '33000000-0000-0000-0000-000000000002', 1, 'confirmed', '44000000-0000-0000-0000-000000000001'
  );
  RAISE EXCEPTION 'foreign operation identifier unexpectedly succeeded';
EXCEPTION WHEN unique_violation THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.booking_lifecycle_events
    WHERE company_id = '22000000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'tenant B can read tenant A lifecycle audit records';
  END IF;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P2_LOCAL_BOOKING_LIFECYCLE_AUTHORITY_OK' AS result;
