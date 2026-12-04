\set ON_ERROR_STOP on

BEGIN;
SET LOCAL statement_timeout = '15s';

-- These identities and companies exist only inside this transaction. The outer
-- runner executes this file with docker exec against a loopback-local database
-- and the transaction is deliberately rolled back after all assertions pass.
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'p1-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('10000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'p1-owner-b@example.invalid', '{}', '{}', now(), now()),
  ('10000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'p1-delegated-owner-a@example.invalid', '{}', '{}', now(), now()),
  ('10000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'p1-staff-a@example.invalid', '{}', '{}', now(), now()),
  ('10000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'p1-outsider@example.invalid', '{}', '{}', now(), now()),
  ('10000000-0000-0000-0000-000000000006', 'authenticated', 'authenticated', 'p1-content-member@example.invalid', '{}', '{}', now(), now());

INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
SELECT id, id, now(), now() FROM auth.users WHERE email LIKE 'p1-%@example.invalid';

INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'p1-isolation-a', 'P1 isolation tenant A', false),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'p1-isolation-b', 'P1 isolation tenant B', false);

INSERT INTO public.company_members (company_id, user_id, role)
VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'owner'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'staff'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006', 'content_editor');

-- The bookings operator-read policy requires has_permission('bookings.view'),
-- which consults user_roles + role_permissions. Every real user carries a
-- user_roles row; without these the owners cannot see their own bookings.
INSERT INTO public.user_roles (user_id, role)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'owner'),
  ('10000000-0000-0000-0000-000000000002', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.bookings (id, company_id, customer_name, customer_email, customer_phone, notes, scheduled_at, status, created_at, updated_at)
VALUES
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'P1 Customer A', 'p1-customer-a@example.invalid', '+15550100001', 'P1 A private note', now() + interval '1 day', 'confirmed', now() - interval '1 hour', now() - interval '30 minutes'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'P1 Customer B', 'p1-customer-b@example.invalid', '+15550100002', 'P1 B private note', now() + interval '1 day', 'pending', now() - interval '1 hour', now() - interval '20 minutes');

INSERT INTO public.reminders (id, company_id, booking_id, recipient_role, recipient_email, recipient_phone_e164, channel, wave_key, scheduled_at, status, provider, idempotency_key)
VALUES
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'customer', 'p1-customer-a@example.invalid', '+15550100001', 'email', 'day_before', now() + interval '4 hours', 'pending', 'private-provider-a', 'p1-private-key-a'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'customer', 'p1-customer-b@example.invalid', '+15550100002', 'email', 'day_before', now() + interval '4 hours', 'failed', 'private-provider-b', 'p1-private-key-b');

INSERT INTO public.followup_tasks (id, company_id, kind, ref_booking_id, title, description, priority, status, due_at)
VALUES
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'confirm_pending', '30000000-0000-0000-0000-000000000001', 'P1 Customer A follow-up', 'P1 A private task description', 0, 'open', now() - interval '1 hour'),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'review_request', '30000000-0000-0000-0000-000000000002', 'P1 Customer B follow-up', 'P1 B private task description', 2, 'in_progress', now() + interval '1 hour');

-- Direct owner: resolver returns tenant A, all three source reads expose only
-- tenant A data, and the P1-safe aggregate cannot contain seeded raw values.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000001"}', true);
DO $$
DECLARE
  resolved_company uuid;
  snapshot jsonb;
BEGIN
  SELECT id INTO resolved_company
  FROM public.companies
  WHERE owner_id = auth.uid()
  LIMIT 1;

  IF resolved_company <> '20000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'direct owner resolved an unexpected company: %', resolved_company;
  END IF;

  SELECT jsonb_build_object(
    'lifecycle', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('occurredAt', b.updated_at, 'status', b.status))
      FROM (
        SELECT status, updated_at
        FROM public.bookings
        WHERE company_id = resolved_company
        ORDER BY updated_at DESC
        LIMIT 12
      ) AS b
    ), '[]'::jsonb),
    'reminders', jsonb_build_object(
      'pending', (SELECT count(*) FROM public.reminders WHERE company_id = resolved_company AND status = 'pending'),
      'failed', (SELECT count(*) FROM public.reminders WHERE company_id = resolved_company AND status = 'failed'),
      'suppressed', (SELECT count(*) FROM public.reminders WHERE company_id = resolved_company AND status = 'suppressed')
    ),
    'followUps', jsonb_build_object(
      'open', (SELECT count(*) FROM public.followup_tasks WHERE company_id = resolved_company AND status IN ('open', 'in_progress')),
      'urgent', (SELECT count(*) FROM public.followup_tasks WHERE company_id = resolved_company AND status IN ('open', 'in_progress') AND priority <= 1),
      'overdue', (SELECT count(*) FROM public.followup_tasks WHERE company_id = resolved_company AND status IN ('open', 'in_progress') AND due_at < now())
    )
  ) INTO snapshot;

  IF snapshot #>> '{reminders,pending}' <> '1'
    OR snapshot #>> '{reminders,failed}' <> '0'
    OR snapshot #>> '{followUps,open}' <> '1'
    OR snapshot #>> '{followUps,urgent}' <> '1'
    OR snapshot #>> '{followUps,overdue}' <> '1' THEN
    RAISE EXCEPTION 'tenant A aggregate did not remain tenant-scoped: %', snapshot;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.booking_operations_followup_summary(resolved_company, 100)
    WHERE kind = 'confirm_pending' AND total = 1 AND urgent = 1 AND overdue = 1
  ) THEN RAISE EXCEPTION 'Direct owner summary is incorrect'; END IF;

  IF snapshot::text ~ '(P1 Customer|p1-customer-a@example.invalid|15550100001|private-provider-a|p1-private-key-a|private task description|30000000|40000000|50000000)' THEN
    RAISE EXCEPTION 'redacted aggregate exposed seeded raw operational data: %', snapshot;
  END IF;
END $$;

-- A delegated owner membership is permitted by P1's actual persisted role
-- vocabulary, even though this person is not the company owner.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000003","session_id":"10000000-0000-0000-0000-000000000003"}', true);
DO $$
DECLARE
  resolved_company uuid;
BEGIN
  SELECT company_id INTO resolved_company
  FROM public.company_members
  WHERE user_id = auth.uid() AND role IN ('owner')
  LIMIT 1;

  IF resolved_company <> '20000000-0000-0000-0000-000000000001'::uuid THEN
    RAISE EXCEPTION 'delegated owner did not resolve tenant A: %', resolved_company;
  END IF;

  IF (SELECT count(*) FROM public.reminders WHERE company_id = resolved_company) <> 1
    OR NOT EXISTS (
      SELECT 1 FROM public.booking_operations_followup_summary(resolved_company, 100)
      WHERE kind = 'confirm_pending' AND total = 1 AND urgent = 1 AND overdue = 1
    ) THEN RAISE EXCEPTION 'delegated owner cannot see the expected tenant A P1 summary'; END IF;

  IF EXISTS (SELECT 1 FROM public.followup_tasks WHERE company_id = resolved_company) THEN
    RAISE EXCEPTION 'delegated owner can directly read raw follow-up tasks';
  END IF;

  BEGIN
    PERFORM public.booking_operations_followup_summary('20000000-0000-0000-0000-000000000002', 100);
    RAISE EXCEPTION 'delegated owner can read a foreign tenant summary';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- Staff belongs to tenant A but cannot resolve P1 authority: the owner-only
-- fallback filter returns no row before the facade issues source reads.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000004","session_id":"10000000-0000-0000-0000-000000000004"}', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.companies WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid() AND role IN ('owner')) THEN
    RAISE EXCEPTION 'staff unexpectedly passed the P1 owner-only resolver';
  END IF;
  BEGIN
    PERFORM public.booking_operations_followup_summary('20000000-0000-0000-0000-000000000001', 100);
    RAISE EXCEPTION 'staff can directly read tenant follow-up summary';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- A foreign owner resolves only their own company; a generic non-member does
-- not resolve either company.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000002","session_id":"10000000-0000-0000-0000-000000000002"}', true);
DO $$
DECLARE
  resolved_company uuid;
BEGIN
  SELECT id INTO resolved_company
  FROM public.companies
  WHERE owner_id = auth.uid()
  LIMIT 1;

  IF resolved_company <> '20000000-0000-0000-0000-000000000002'::uuid
    OR (SELECT count(*) FROM public.bookings WHERE company_id = resolved_company) <> 1
    OR (SELECT count(*) FROM public.reminders WHERE company_id = resolved_company) <> 1
    OR (SELECT count(*) FROM public.followup_tasks WHERE company_id = resolved_company) <> 1 THEN
    RAISE EXCEPTION 'foreign owner did not remain isolated to tenant B';
  END IF;
  BEGIN
    PERFORM public.booking_operations_followup_summary('20000000-0000-0000-0000-000000000001', 100);
    RAISE EXCEPTION 'foreign owner can read tenant A follow-up summary';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000005","session_id":"10000000-0000-0000-0000-000000000005"}', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.companies WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid() AND role IN ('owner')) THEN
    RAISE EXCEPTION 'non-member unexpectedly passed the P1 owner-only resolver';
  END IF;
  BEGIN
    PERFORM public.booking_operations_followup_summary('20000000-0000-0000-0000-000000000001', 100);
    RAISE EXCEPTION 'non-member can read tenant follow-up summary';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000006', true);
SELECT set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"10000000-0000-0000-0000-000000000006","session_id":"10000000-0000-0000-0000-000000000006"}', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.followup_tasks WHERE company_id = '20000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'ordinary member can read raw follow-up tasks';
  END IF;
  PERFORM public.booking_operations_followup_summary('20000000-0000-0000-0000-000000000001', 100);
  RAISE EXCEPTION 'ordinary member can read tenant follow-up summary';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

RESET ROLE;
ROLLBACK;

SELECT 'P1_LOCAL_BOOKING_OPERATIONS_RLS_OK' AS result;
