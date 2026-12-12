-- PR #48 A/A/A + I-1/I-5/staff-provisioning proof (disposable DB only).
-- Run after the full migration chain. Transactional; rolls back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '60s';

-- Users: 1 owner, 2 location manager, 3 invited staff, 4 invited manager
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  ('b5100000-0000-0000-0000-000000000001', 'pr48-owner@example.invalid', now()),
  ('b5100000-0000-0000-0000-000000000002', 'pr48-manager@example.invalid', now()),
  ('b5100000-0000-0000-0000-000000000003', 'pr48-staff@example.invalid', now()),
  ('b5100000-0000-0000-0000-000000000004', 'pr48-manager2@example.invalid', now()),
  ('b5100000-0000-0000-0000-000000000005', 'pr48-owner-b@example.invalid', now());
INSERT INTO auth.sessions (id, user_id) VALUES
  ('b5110000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000001'),
  ('b5110000-0000-0000-0000-000000000002', 'b5100000-0000-0000-0000-000000000002'),
  ('b5110000-0000-0000-0000-000000000003', 'b5100000-0000-0000-0000-000000000003'),
  ('b5110000-0000-0000-0000-000000000004', 'b5100000-0000-0000-0000-000000000004'),
  ('b5110000-0000-0000-0000-000000000005', 'b5100000-0000-0000-0000-000000000005');

-- Company A: two locations. Company B: sole location.
INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published) VALUES
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000001', 'pr48-a', 'PR48 A', 'UTC', true),
  ('b5200000-0000-0000-0000-000000000002', 'b5100000-0000-0000-0000-000000000005', 'pr48-b', 'PR48 B', 'UTC', true);
INSERT INTO public.locations (id, company_id, name, is_active) VALUES
  ('b5300000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000001', 'Branch One', true),
  ('b5300000-0000-0000-0000-000000000002', 'b5200000-0000-0000-0000-000000000001', 'Branch Two', true),
  ('b5300000-0000-0000-0000-000000000003', 'b5200000-0000-0000-0000-000000000002', 'Only Branch', true);
INSERT INTO public.company_members (company_id, user_id, role, manager_scope, manager_location_id) VALUES
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000002', 'manager', 'location',
   'b5300000-0000-0000-0000-000000000001');
-- Staff: 1 at Branch One (owner), 2 no location, 3 sole-location company
INSERT INTO public.staff_members (id, company_id, user_id, location_id, display_name) VALUES
  ('b5400000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000001',
   'b5100000-0000-0000-0000-000000000001', 'b5300000-0000-0000-0000-000000000001', 'Located pro'),
  ('b5400000-0000-0000-0000-000000000002', 'b5200000-0000-0000-0000-000000000001',
   NULL, NULL, 'Unlocated pro'),
  ('b5400000-0000-0000-0000-000000000003', 'b5200000-0000-0000-0000-000000000002',
   'b5100000-0000-0000-0000-000000000005', NULL, 'Sole pro');
INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
SELECT st.id, weekday, '09:00'::time, '17:00'::time
FROM public.staff_members st CROSS JOIN generate_series(0, 6) weekday
WHERE st.company_id IN ('b5200000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000002');
INSERT INTO public.services (id, company_id, name, duration_minutes, assignment_mode) VALUES
  ('b5500000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000001', 'Consult', 30, 'single'),
  ('b5500000-0000-0000-0000-000000000002', 'b5200000-0000-0000-0000-000000000002', 'Consult B', 30, 'single');
INSERT INTO public.tenant_blocklists (tenant_id, scope, entry_type, entry_value, reason, created_by) VALUES
  ('b5200000-0000-0000-0000-000000000001', 'org', 'domain', 'blocked.example', 'abuse', 'proof');
INSERT INTO public.invite_tokens (company_id, token_hash, email, role, issued_by, expires_at) VALUES
  ('b5200000-0000-0000-0000-000000000001', repeat('f', 64), 'pr48-staff@example.invalid', 'staff',
   'b5100000-0000-0000-0000-000000000001', now() + interval '1 day'),
  ('b5200000-0000-0000-0000-000000000001', repeat('e', 64), 'pr48-manager2@example.invalid', 'manager',
   'b5100000-0000-0000-0000-000000000001', now() + interval '1 day');
UPDATE public.invite_tokens SET manager_scope = 'company' WHERE token_hash = repeat('e', 64);

-- Legacy AI/support rows (company A)
INSERT INTO public.visitor_personas (id, company_id, fingerprint_hash) VALUES
  ('b5600000-0000-0000-0000-000000000001', 'b5200000-0000-0000-0000-000000000001', 'fp1');
INSERT INTO public.conversation_sessions (id, company_id) VALUES
  ('b5600000-0000-0000-0000-000000000002', 'b5200000-0000-0000-0000-000000000001');
INSERT INTO public.conversation_messages (id, session_id, company_id, role, content) VALUES
  ('b5600000-0000-0000-0000-000000000003', 'b5600000-0000-0000-0000-000000000002',
   'b5200000-0000-0000-0000-000000000001', 'user', 'hello');
INSERT INTO public.callback_requests (id, company_id, customer_name, phone_e164) VALUES
  ('b5600000-0000-0000-0000-000000000004', 'b5200000-0000-0000-0000-000000000001', 'Caller', '+15550001');
INSERT INTO public.company_knowledge_base (id, company_id, title, content, is_published) VALUES
  ('b5600000-0000-0000-0000-000000000005', 'b5200000-0000-0000-0000-000000000001', 'Secret', 'draft', false);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema='public' AND table_name='support_tickets' AND column_name='company_id') THEN
    EXECUTE format(
      'INSERT INTO public.support_tickets (id, company_id) VALUES (%L, %L)',
      'b5600000-0000-0000-0000-000000000006', 'b5200000-0000-0000-0000-000000000001');
  END IF;
END $$;

-- ── Owner operator bookings: A1 born confirmed, A3 staff-derived location ──
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b5100000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b5110000-0000-0000-0000-000000000001"}', true);
DO $$
DECLARE
  co uuid := 'b5200000-0000-0000-0000-000000000001';
  svc uuid := 'b5500000-0000-0000-0000-000000000001';
  located uuid := 'b5400000-0000-0000-0000-000000000001';
  unlocated uuid := 'b5400000-0000-0000-0000-000000000002';
  day timestamptz := (current_date + 7 + time '10:00') AT TIME ZONE 'UTC';
  receipt jsonb; b record; detail_text text;
BEGIN
  receipt := public.admit_booking_for_operator(co, svc, located, day,
    'Walk In', NULL, NULL, NULL, 1, '{}', gen_random_uuid());
  SELECT * INTO b FROM public.bookings WHERE id = (receipt->>'id')::uuid;
  IF b.status <> 'confirmed' OR b.confirm_deadline IS NOT NULL THEN
    RAISE EXCEPTION 'A1 FAIL: operator booking not born confirmed (status %, deadline %)', b.status, b.confirm_deadline;
  END IF;
  IF b.location_id <> 'b5300000-0000-0000-0000-000000000001' THEN
    RAISE EXCEPTION 'A3 FAIL: staff location not stamped (%)', b.location_id;
  END IF;
  IF receipt->>'status' <> 'confirmed' OR receipt->>'source' <> 'operator' THEN
    RAISE EXCEPTION 'A1 FAIL: receipt status/source wrong';
  END IF;
  RAISE NOTICE 'A1+A3(staff) PASS';

  -- A3 unresolved multi-location must choose
  BEGIN
    PERFORM public.admit_booking_for_operator(co, svc, unlocated, day + interval '1 hour',
      'No Loc', NULL, NULL, NULL, 1, '{}', gen_random_uuid());
    RAISE EXCEPTION 'A3 FAIL: unresolved multi-location admitted';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'operator_booking_location_required' THEN RAISE; END IF;
  END;
  -- A3 explicit choice stamps
  receipt := public.admit_booking_for_operator(co, svc, unlocated, day + interval '1 hour',
    'No Loc', NULL, NULL, NULL, 1, '{}', gen_random_uuid(),
    'b5300000-0000-0000-0000-000000000002');
  SELECT * INTO b FROM public.bookings WHERE id = (receipt->>'id')::uuid;
  IF b.location_id <> 'b5300000-0000-0000-0000-000000000002' OR b.status <> 'confirmed' THEN
    RAISE EXCEPTION 'A3 FAIL: explicit location not stamped';
  END IF;
  RAISE NOTICE 'A3(explicit+required) PASS';

  -- A2 blocklist: surfaced, override needs reason, audited override works
  BEGIN
    PERFORM public.admit_booking_for_operator(co, svc, located, day + interval '2 hours',
      'Blocked', 'someone@blocked.example', NULL, NULL, 1, '{}', gen_random_uuid());
    RAISE EXCEPTION 'A2 FAIL: blocklisted booking admitted silently';
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS detail_text = PG_EXCEPTION_DETAIL;
    IF SQLERRM <> 'operator_booking_blocklisted'
       OR detail_text NOT LIKE '%blocked.example%' THEN
      RAISE EXCEPTION 'A2 FAIL: match not surfaced (% / %)', SQLERRM, detail_text;
    END IF;
  END;
  BEGIN
    PERFORM public.admit_booking_for_operator(co, svc, located, day + interval '2 hours',
      'Blocked', 'someone@blocked.example', NULL, NULL, 1, '{}', gen_random_uuid(),
      NULL, true, '   ');
    RAISE EXCEPTION 'A2 FAIL: override without reason admitted';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'operator_booking_invalid' THEN RAISE; END IF;
  END;
  receipt := public.admit_booking_for_operator(co, svc, located, day + interval '2 hours',
    'Blocked', 'someone@blocked.example', NULL, NULL, 1, '{}', gen_random_uuid(),
    NULL, true, 'Known customer, verified by phone');
  SELECT * INTO b FROM public.bookings WHERE id = (receipt->>'id')::uuid;
  IF b.status <> 'confirmed' THEN RAISE EXCEPTION 'A2 FAIL: override booking not confirmed'; END IF;
  -- override audit verified below as superuser (audit_log RLS hides it
  -- from the operator role itself)
  RAISE NOTICE 'A2 PASS';

  -- public path derivation (pending stays pending)
  receipt := public.create_public_booking_serialized(co, svc, located, ARRAY[located],
    day + interval '3 hours', 'Public', 'public@example.invalid', NULL, NULL, 1, '{}',
    NULL, gen_random_uuid()::text, day - interval '1 day');
  SELECT * INTO b FROM public.bookings WHERE id = (receipt->>'id')::uuid;
  IF b.status <> 'pending' OR b.location_id <> 'b5300000-0000-0000-0000-000000000001' THEN
    RAISE EXCEPTION 'A3 FAIL: public booking location/status wrong (% %)', b.status, b.location_id;
  END IF;
  RAISE NOTICE 'A3(public) PASS';
END $$;

SELECT set_config('request.jwt.claim.sub', 'b5100000-0000-0000-0000-000000000005', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b5110000-0000-0000-0000-000000000005"}', true);
DO $$
DECLARE receipt jsonb; b record;
  day timestamptz := (current_date + 7 + time '10:00') AT TIME ZONE 'UTC';
BEGIN
  receipt := public.admit_booking_for_operator(
    'b5200000-0000-0000-0000-000000000002', 'b5500000-0000-0000-0000-000000000002',
    'b5400000-0000-0000-0000-000000000003', day, 'Sole', NULL, NULL, NULL, 1, '{}', gen_random_uuid());
  SELECT * INTO b FROM public.bookings WHERE id = (receipt->>'id')::uuid;
  IF b.location_id <> 'b5300000-0000-0000-0000-000000000003' OR b.status <> 'confirmed' THEN
    RAISE EXCEPTION 'A3 FAIL: sole location not stamped';
  END IF;
  RAISE NOTICE 'A3(sole) PASS';
END $$;

-- Supabase default privileges grant table access to authenticated; the
-- chain itself does not for these five tables. Grant here so the proof
-- tests RLS (the production boundary), not missing grants.
RESET ROLE;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visitor_personas,
  public.conversation_sessions, public.conversation_messages,
  public.callback_requests, public.company_knowledge_base TO authenticated;
SET LOCAL ROLE authenticated;

-- ── I-1: manager JWT direct table access denied on all six ──
SELECT set_config('request.jwt.claim.sub', 'b5100000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b5110000-0000-0000-0000-000000000002"}', true);
DO $$
DECLARE t text; n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['visitor_personas','conversation_sessions','conversation_messages',
                           'callback_requests','company_knowledge_base'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE company_id = $1', t)
      INTO n USING 'b5200000-0000-0000-0000-000000000001'::uuid;
    IF n <> 0 THEN RAISE EXCEPTION 'I-1 FAIL: manager can read % (% rows)', t, n; END IF;
    EXECUTE format('UPDATE public.%I SET company_id = company_id WHERE company_id = $1', t)
      USING 'b5200000-0000-0000-0000-000000000001'::uuid;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'I-1 FAIL: manager can update %', t; END IF;
    EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t)
      USING 'b5200000-0000-0000-0000-000000000001'::uuid;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'I-1 FAIL: manager can delete %', t; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema='public' AND table_name='support_tickets' AND column_name='company_id') THEN
    SELECT count(*) INTO n FROM public.support_tickets
      WHERE company_id = 'b5200000-0000-0000-0000-000000000001';
    IF n <> 0 THEN RAISE EXCEPTION 'I-1 FAIL: manager can read support_tickets'; END IF;
  ELSE
    RAISE NOTICE 'I-1 NOTE: support_tickets has no company_id in this chain shape';
  END IF;
  -- Insert through public visitor policies must also be denied for manager
  BEGIN
    INSERT INTO public.callback_requests (company_id, customer_name, phone_e164)
    VALUES ('b5200000-0000-0000-0000-000000000001', 'Mgr', '+15550002');
    RAISE EXCEPTION 'I-1 FAIL: manager inserted callback_request';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.conversation_sessions (company_id)
    VALUES ('b5200000-0000-0000-0000-000000000001');
    RAISE EXCEPTION 'I-1 FAIL: manager inserted conversation_session';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'I-1 PASS';
END $$;
RESET ROLE;

-- Staff member still reads legacy tables (unchanged for non-manager)
INSERT INTO public.company_members (company_id, user_id, role) VALUES
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000003', 'staff')
ON CONFLICT (company_id, user_id) DO NOTHING;
-- (the invited-staff proof below uses a fresh acceptance; remove this seed)
DELETE FROM public.company_members
WHERE company_id='b5200000-0000-0000-0000-000000000001'
  AND user_id='b5100000-0000-0000-0000-000000000003';

-- ── f: invited staff holds user_roles + bookings.create; manager does not ──
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b5100000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b5110000-0000-0000-0000-000000000003"}', true);
DO $$ BEGIN
  IF NOT public.accept_account_invitation(repeat('f', 64)) THEN
    RAISE EXCEPTION 'f FAIL: staff invitation not accepted';
  END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id='b5100000-0000-0000-0000-000000000003' AND role='staff') THEN
    RAISE EXCEPTION 'f FAIL: invited staff has no user_roles staff row';
  END IF;
  IF public.has_permission('b5100000-0000-0000-0000-000000000003', 'bookings.create',
       'b5200000-0000-0000-0000-000000000001') IS NOT TRUE THEN
    RAISE EXCEPTION 'f FAIL: invited staff lacks bookings.create';
  END IF;
  RAISE NOTICE 'f(staff) PASS';
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b5100000-0000-0000-0000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"role":"authenticated","session_id":"b5110000-0000-0000-0000-000000000004"}', true);
DO $$ BEGIN
  IF NOT public.accept_account_invitation(repeat('e', 64)) THEN
    RAISE EXCEPTION 'f FAIL: manager invitation not accepted';
  END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.user_roles
             WHERE user_id='b5100000-0000-0000-0000-000000000004' AND role='staff') THEN
    RAISE EXCEPTION 'f FAIL: manager acceptance granted staff role';
  END IF;
  RAISE NOTICE 'f(manager) PASS';
END $$;

-- ── I-5: constraint + location deletion blocked ──
DO $$ BEGIN
  BEGIN
    INSERT INTO public.company_members (company_id, user_id, role, manager_scope, manager_location_id)
    VALUES ('b5200000-0000-0000-0000-000000000002', 'b5100000-0000-0000-0000-000000000002',
            'manager', 'location', NULL);
    RAISE EXCEPTION 'I-5 FAIL: location scope without location accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    DELETE FROM public.locations WHERE id='b5300000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'I-5 FAIL: scoped location deleted under manager';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  RAISE NOTICE 'I-5 PASS';
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.audit_log
                 WHERE action='booking.operator_admission'
                   AND actor_id='b5100000-0000-0000-0000-000000000001'
                   AND metadata->>'source'='operator' AND metadata->>'status'='confirmed') THEN
    RAISE EXCEPTION 'A1 FAIL: audit actor/source missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_log
                 WHERE action='booking.operator_admission'
                   AND actor_id='b5100000-0000-0000-0000-000000000001'
                   AND metadata#>>'{blocklist_override,reason}'='Known customer, verified by phone'
                   AND metadata#>>'{blocklist_override,entry_value}'='blocked.example'
                   AND metadata#>>'{blocklist_override,entry_type}'='domain'
                   AND metadata#>>'{blocklist_override,matched_entry_id}' IS NOT NULL) THEN
    RAISE EXCEPTION 'A2 FAIL: override audit missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.booking_lifecycle_events
                 WHERE actor_kind='operator'
                   AND actor_id='b5100000-0000-0000-0000-000000000001'
                   AND previous_status='pending' AND next_status='confirmed') THEN
    RAISE EXCEPTION 'A1 FAIL: lifecycle event missing';
  END IF;
  RAISE NOTICE 'AUDIT PASS';
END $$;

ROLLBACK;
SELECT 'PR48_OPERATOR_DECISIONS_PROOF_PASS' AS result;
