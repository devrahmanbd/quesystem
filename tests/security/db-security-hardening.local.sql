-- DB security hardening contract evidence (migration 20261219130000).
-- Runner: scripts/run-db-security-hardening-disposable.sh (throwaway
-- supabase/postgres container, full migration chain, loopback only).
-- Transaction rolls back every seed row and simulated grant.
--
-- Coverage:
--   DBS-1 role_assignments_view: security_invoker, no anon/authenticated
--         SELECT (privilege + live read attempt), service_role keeps it.
--   DBS-2 purge_trashed_pages: anon/authenticated cannot execute; the
--         owner (pg_cron's identity) still can.
--   DBS-3 client-supplied _confirm_deadline ignored in both public
--         wrappers; stored deadline = scheduled_at - company
--         confirm_deadline_hours (48h here, proving policy is read).
--   DBS-4 AI-support public inserts gone: anon denied on
--         conversation_sessions/messages, callback_requests and
--         unscoped support_tickets; authenticated non-member denied;
--         service_role (the real app path) still writes; tenant member
--         still reads own-company sessions.
--   DBS-5 training vault: decoupled (company_id IS NULL) sessions/
--         messages invisible to anon and plain authenticated, visible
--         to super_admin.
--   DBS-6 form_submissions anon cannot read, insert needs form_id;
--         post_revisions UPDATE/DELETE denied for authenticated;
--         nav_menu_items anon cannot write, public read is
--         published-tenant-only and scoped TO anon, authenticated.
--
-- Grant simulation: the disposable chain has no Supabase default
-- privileges, so authenticated/service_role table grants that production
-- gets from default privileges are granted inside this transaction
-- (rolled back) where a proof needs RLS — not the grant layer — to be
-- the deciding control. Anon is never re-granted: the migration's
-- revokes are part of what is being proven.
BEGIN;
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE
  owner_u uuid := 'a1000000-0000-0000-0000-000000000001';
  plain_u uuid := 'a1000000-0000-0000-0000-000000000002';
  admin_u uuid := 'a1000000-0000-0000-0000-000000000003';
  member_u uuid := 'a1000000-0000-0000-0000-000000000004';
  unpub_owner_u uuid := 'a1000000-0000-0000-0000-000000000005';
  company_a uuid := 'a2000000-0000-0000-0000-000000000001';
  company_unpub uuid := 'a2000000-0000-0000-0000-000000000002';
  staff_a uuid := 'a3000000-0000-0000-0000-000000000001';
  service_a uuid := 'a4000000-0000-0000-0000-000000000001';
  session_a uuid := 'a5000000-0000-0000-0000-000000000001';
  session_decoupled uuid := 'a5000000-0000-0000-0000-000000000002';
  menu_a uuid := 'a6000000-0000-0000-0000-000000000001';
  menu_unpub uuid := 'a6000000-0000-0000-0000-000000000002';
  slot timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    + interval '7 days' + interval '12 hours';
  slot2 timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    + interval '14 days' + interval '12 hours';
  rpc_result jsonb;
  stored_deadline timestamptz;
  n integer;
BEGIN
  -- ── Seed ─────────────────────────────────────────────────────────────
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (owner_u, 'authenticated', 'authenticated', 'dbs-owner@example.invalid', '{}', '{}', now(), now()),
    (plain_u, 'authenticated', 'authenticated', 'dbs-plain@example.invalid', '{}', '{}', now(), now()),
    (admin_u, 'authenticated', 'authenticated', 'admin@test.local', '{}', '{}', now(), now()),
    (member_u, 'authenticated', 'authenticated', 'dbs-member@example.invalid', '{}', '{}', now(), now()),
    (unpub_owner_u, 'authenticated', 'authenticated', 'dbs-unpub-owner@example.invalid', '{}', '{}', now(), now());
  INSERT INTO public.user_roles (user_id, role) VALUES (admin_u, 'super_admin');

  INSERT INTO public.companies (id, owner_id, slug, name, timezone, is_published, confirm_deadline_hours)
  VALUES
    (company_a, owner_u, 'dbs-a', 'DBS A', 'America/Toronto', true, 48),
    (company_unpub, unpub_owner_u, 'dbs-unpub', 'DBS Unpub', 'America/Toronto', false, NULL);
  INSERT INTO public.company_members (company_id, user_id, role)
  VALUES (company_a, member_u, 'owner');
  INSERT INTO public.staff_members (id, company_id, display_name)
  VALUES (staff_a, company_a, 'DBS staff');
  INSERT INTO public.services (
    id, company_id, name, duration_minutes, buffer_before_min, buffer_after_min,
    capacity, allow_group, max_party_size, min_notice_minutes, booking_window_days,
    is_active, assignment_mode, assigned_staff_ids
  ) VALUES
    (service_a, company_a, 'DBS service', 30, 0, 0, 1, false, 1, 0, 1000, true, 'single', ARRAY[staff_a]);
  INSERT INTO public.staff_availability (staff_id, weekday, start_time, end_time)
  SELECT staff_a, w, time '00:00', time '23:59' FROM generate_series(0, 6) AS w;

  INSERT INTO public.conversation_sessions (id, company_id, status)
  VALUES (session_a, company_a, 'active');
  INSERT INTO public.conversation_sessions (id, company_id, status)
  VALUES (session_decoupled, NULL, 'closed');
  INSERT INTO public.conversation_messages (session_id, company_id, role, content)
  VALUES (session_a, company_a, 'user', 'tenant message'),
         (NULL, NULL, 'user', 'decoupled vault message');

  INSERT INTO public.nav_menus (id, company_id, name, slug)
  VALUES (menu_a, company_a, 'Main', 'main'), (menu_unpub, company_unpub, 'Main', 'main');
  INSERT INTO public.nav_menu_items (menu_id, label, target_type, href)
  VALUES (menu_a, 'Published item', 'custom', '/x'),
         (menu_unpub, 'Unpublished item', 'custom', '/y');

  INSERT INTO public.form_submissions (company_id, form_id, email, fields)
  VALUES (company_a, NULL, 'lead@example.invalid', '{}'::jsonb);

  -- Simulated production default-privilege grants (see header).
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_sessions,
    public.conversation_messages, public.callback_requests,
    public.visitor_personas TO authenticated;
  GRANT ALL ON public.conversation_sessions, public.conversation_messages,
    public.callback_requests, public.support_tickets TO service_role;

  -- ── DBS-1 role_assignments_view ──────────────────────────────────────
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
                 WHERE ns.nspname = 'public' AND c.relname = 'role_assignments_view'
                   AND 'security_invoker=true' = ANY (c.reloptions)) THEN
    RAISE EXCEPTION 'DBS-1: role_assignments_view lacks security_invoker=true';
  END IF;
  IF has_table_privilege('anon', 'public.role_assignments_view', 'SELECT')
     OR has_table_privilege('authenticated', 'public.role_assignments_view', 'SELECT')
     OR has_table_privilege('public', 'public.role_assignments_view', 'SELECT') THEN
    RAISE EXCEPTION 'DBS-1: anon/authenticated/PUBLIC still hold SELECT on role_assignments_view';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.role_assignments_view', 'SELECT') THEN
    RAISE EXCEPTION 'DBS-1: service_role lost SELECT on role_assignments_view';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', plain_u::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM count(*) FROM public.role_assignments_view;
    RAISE EXCEPTION 'DBS-1: plain authenticated user read role_assignments_view';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  -- ── DBS-2 purge_trashed_pages ────────────────────────────────────────
  IF has_function_privilege('anon', 'public.purge_trashed_pages()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.purge_trashed_pages()', 'EXECUTE')
     OR has_function_privilege('public', 'public.purge_trashed_pages()', 'EXECUTE') THEN
    RAISE EXCEPTION 'DBS-2: PUBLIC/anon/authenticated still hold EXECUTE on purge_trashed_pages';
  END IF;
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM public.purge_trashed_pages();
    RAISE EXCEPTION 'DBS-2: anon executed purge_trashed_pages';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;
  PERFORM public.purge_trashed_pages(); -- owner/cron identity still works

  -- ── DBS-3 server-derived confirm deadline ────────────────────────────
  SET LOCAL ROLE anon;
  SELECT public.create_public_booking_serialized(
    company_a, service_a, staff_a, ARRAY[staff_a], slot,
    'DBS Serialized', 'dbs-ser@example.invalid', NULL, NULL, 1, '{}'::jsonb,
    NULL, 'dbs-ser-1', now() + interval '365 days', NULL
  ) INTO rpc_result;
  RESET ROLE;
  SELECT confirm_deadline INTO stored_deadline FROM public.bookings
   WHERE id = (rpc_result->>'id')::uuid;
  IF stored_deadline IS DISTINCT FROM slot - interval '48 hours' THEN
    RAISE EXCEPTION 'DBS-3: serialized wrapper stored % instead of server deadline %',
      stored_deadline, slot - interval '48 hours';
  END IF;

  SET LOCAL ROLE anon;
  SELECT public.create_public_booking_series(
    company_a, service_a, staff_a, ARRAY[staff_a], slot2,
    'DBS Series', 'dbs-series@example.invalid', NULL, NULL, 1, '{}'::jsonb,
    NULL, 'dbs-series-1', now() - interval '1 day', 1, 7, NULL
  ) INTO rpc_result;
  RESET ROLE;
  SELECT confirm_deadline INTO stored_deadline FROM public.bookings
   WHERE id = (rpc_result->>'id')::uuid;
  IF stored_deadline IS DISTINCT FROM slot2 - interval '48 hours' THEN
    RAISE EXCEPTION 'DBS-3: series wrapper stored % instead of server deadline %',
      stored_deadline, slot2 - interval '48 hours';
  END IF;

  -- ── DBS-4 AI-support inserts ─────────────────────────────────────────
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
             AND policyname IN ('Public insert conversation sessions',
                                'Public insert conversation messages',
                                'Public insert support tickets',
                                'Public insert callback requests')) THEN
    RAISE EXCEPTION 'DBS-4: a public-insert AI-support policy survives';
  END IF;
  SET LOCAL ROLE anon;
  BEGIN
    INSERT INTO public.conversation_sessions (company_id) VALUES (company_a);
    RAISE EXCEPTION 'DBS-4: anon inserted conversation_sessions';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.conversation_messages (session_id, company_id, role, content)
    VALUES (session_a, company_a, 'user', 'anon spam');
    RAISE EXCEPTION 'DBS-4: anon inserted conversation_messages';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.callback_requests (company_id, customer_name, phone_e164)
    VALUES (company_a, 'Anon', '+10000000000');
    RAISE EXCEPTION 'DBS-4: anon inserted callback_requests';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    -- Unscoped ticket (no contact_email, no user): the surviving scoped
    -- policy must refuse it.
    INSERT INTO public.support_tickets (subject, message) VALUES ('spam', 'spam body');
    RAISE EXCEPTION 'DBS-4: anon inserted unscoped support_tickets row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', plain_u::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.conversation_sessions (company_id) VALUES (company_a);
    RAISE EXCEPTION 'DBS-4: authenticated non-member inserted conversation_sessions';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  SELECT count(*) INTO n FROM public.conversation_sessions WHERE id = session_a;
  IF n <> 0 THEN
    RAISE EXCEPTION 'DBS-4: authenticated non-member read tenant session';
  END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', member_u::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.conversation_sessions WHERE id = session_a;
  IF n <> 1 THEN
    RAISE EXCEPTION 'DBS-4: tenant member lost read of own-company session';
  END IF;
  RESET ROLE;

  SET LOCAL ROLE service_role;
  INSERT INTO public.conversation_sessions (company_id) VALUES (company_a);
  INSERT INTO public.conversation_messages (session_id, company_id, role, content)
  VALUES (session_a, company_a, 'assistant', 'service-role write');
  INSERT INTO public.callback_requests (company_id, customer_name, phone_e164)
  VALUES (company_a, 'Svc', '+10000000001');
  INSERT INTO public.support_tickets (contact_email, subject, message)
  VALUES ('svc@example.invalid', 'svc ticket', 'svc body');
  RESET ROLE;

  -- ── DBS-5 training vault ─────────────────────────────────────────────
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM count(*) FROM public.conversation_messages WHERE company_id IS NULL;
    RAISE EXCEPTION 'DBS-5: anon read decoupled conversation_messages';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', plain_u::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.conversation_sessions WHERE id = session_decoupled;
  IF n <> 0 THEN
    RAISE EXCEPTION 'DBS-5: plain authenticated read decoupled session';
  END IF;
  SELECT count(*) INTO n FROM public.conversation_messages WHERE company_id IS NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'DBS-5: plain authenticated read decoupled messages';
  END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', admin_u::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.conversation_sessions WHERE id = session_decoupled;
  IF n <> 1 THEN
    RAISE EXCEPTION 'DBS-5: super_admin lost decoupled session access';
  END IF;
  RESET ROLE;

  -- ── DBS-6a form_submissions ──────────────────────────────────────────
  IF has_table_privilege('anon', 'public.form_submissions', 'SELECT') THEN
    RAISE EXCEPTION 'DBS-6a: anon holds SELECT on form_submissions';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM count(*) FROM public.form_submissions;
    RAISE EXCEPTION 'DBS-6a: anon read form_submissions';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.form_submissions (company_id, form_id, fields)
    VALUES (company_a, NULL, '{}'::jsonb);
    RAISE EXCEPTION 'DBS-6a: anon inserted form_submissions without form_id';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  -- ── DBS-6b post_revisions append-only ────────────────────────────────
  IF has_table_privilege('authenticated', 'public.post_revisions', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.post_revisions', 'DELETE')
     OR has_table_privilege('anon', 'public.post_revisions', 'UPDATE') THEN
    RAISE EXCEPTION 'DBS-6b: UPDATE/DELETE grant survives on post_revisions';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', plain_u::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    UPDATE public.post_revisions SET reason = 'tampered' WHERE false;
    RAISE EXCEPTION 'DBS-6b: authenticated UPDATE on post_revisions allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  -- ── DBS-6c nav_menu_items ────────────────────────────────────────────
  IF has_table_privilege('anon', 'public.nav_menu_items', 'INSERT')
     OR has_table_privilege('anon', 'public.nav_menu_items', 'UPDATE')
     OR has_table_privilege('anon', 'public.nav_menu_items', 'DELETE') THEN
    RAISE EXCEPTION 'DBS-6c: anon write grant survives on nav_menu_items';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'nav_menu_items'
                 AND policyname = 'nav_menu_items public read'
                 AND roles = ARRAY['anon', 'authenticated']::name[]) THEN
    RAISE EXCEPTION 'DBS-6c: nav_menu_items public read not scoped TO anon, authenticated';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', plain_u::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.nav_menu_items WHERE menu_id = menu_a;
  IF n <> 1 THEN
    RAISE EXCEPTION 'DBS-6c: published tenant menu item not readable';
  END IF;
  SELECT count(*) INTO n FROM public.nav_menu_items WHERE menu_id = menu_unpub;
  IF n <> 0 THEN
    RAISE EXCEPTION 'DBS-6c: unpublished tenant menu item readable';
  END IF;
  RESET ROLE;

  RAISE NOTICE 'DB_SECURITY_HARDENING_OK';
END $$;

ROLLBACK;
