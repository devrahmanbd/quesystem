-- 20261219130000 — DB security hardening (audit fix round, shard A,
-- 2026-12-19). One combined migration: every change is a grant / policy /
-- function-boundary tightening with no data migration, so they land and
-- roll back as one ledger entry; each section is independently described
-- below for a targeted manual rollback if ever needed.
--
-- 1. role_assignments_view (20260819000012) joins user_roles to auth.users
--    (emails) and was GRANTed SELECT to authenticated with no
--    security_invoker: any signed-in user could read every user's email
--    and role. Zero consumers in src/apps/packages/tests on fdf5e3e0.
--    Fix: security_invoker + SELECT for service_role only.
--    Rollback: ALTER VIEW ... SET (security_invoker = false);
--    GRANT SELECT ... TO authenticated.
--
-- 2. purge_trashed_pages() (20260904091160) is SECURITY DEFINER and was
--    executable by PUBLIC (Postgres default), so anon could permanently
--    delete trashed pages past retention. Only caller is the pg_cron job
--    'purge-trashed-pages' (runs as the job owner, unaffected by revokes).
--    Fix: REVOKE EXECUTE from PUBLIC/anon/authenticated.
--    Rollback: GRANT EXECUTE ... TO PUBLIC.
--
-- 3. create_public_booking_serialized / _series (20261215120000) accepted
--    a caller-supplied _confirm_deadline and passed it through verbatim:
--    an anon caller could set a far-future deadline (slot never released)
--    or a past one. Fix: both wrappers derive the deadline server-side
--    with the existing sibling formula
--      GREATEST(scheduled_at - COALESCE(company.confirm_deadline_hours,24)h,
--               now() + 60 minutes)
--    and ignore the client value. The parameter stays in the signature
--    for RPC compatibility; legitimate app callers
--    (booking.functions.ts, confirm-release.server.ts) compute the same
--    formula (confirm-release-config.ts: 24h default, 60m grace), so
--    their stored deadlines are unchanged. The internal function keeps
--    its parameter (no PUBLIC grant; only the wrappers call it).
--    Rollback: recreate both wrappers from 20261215120000 verbatim.
--
-- 4. AI-support public INSERT policies WITH CHECK (true)
--    (20260910000000: conversation_sessions, support_tickets,
--    callback_requests; conversation_messages role='user'). Every app
--    write path is server-side service-role (conversation.functions.ts
--    injects supabaseAdmin into conversation-handlers/action-tools;
--    tickets.functions.ts submitSupportTicket uses supabaseAdmin), which
--    bypasses RLS, and no browser code inserts into these tables
--    directly. Fix: drop the four public-insert policies and revoke
--    anon's table privileges on the AI-support tables (Supabase default
--    privileges may have granted them at creation; explicit grants in
--    the chain never did). Tenant-member and super-admin policies are
--    untouched, so the authenticated support dashboard/realtime reads
--    keep working. support_tickets keeps the scoped
--    "anyone can create ticket" policy (20260728123405: anon only with
--    user_id NULL + contact_email, or own user_id) — that one is not
--    WITH CHECK (true).
--    Rollback: recreate the four policies from 20260910000000.
--
-- 5. Training-vault SELECT policies (20260910000001) had no TO clause
--    (apply to PUBLIC, incl. anon) and USING (company_id IS NULL OR
--    super_admin): anyone could read decoupled (company_id IS NULL)
--    conversation sessions/messages — the exact rows preserved after
--    tenant deletion. Fix: TO authenticated, super_admin only; tenant
--    members keep their own-company policies.
--    Rollback: recreate from 20260910000001 verbatim.
--
-- 6. Baselined leak shapes, grant layer (RLS already denied these; the
--    explicit grants in the chain are narrower than Supabase default
--    privileges, which may have granted ALL to anon/authenticated at
--    table creation in production):
--    a. form_submissions: REVOKE SELECT/UPDATE/DELETE from anon/PUBLIC
--       (anon keeps INSERT for the public form; the app path is
--       service-role), and restore the form_id IS NOT NULL insert check
--       from 20260627103756 that 20260728092319 overwrote with
--       WITH CHECK (true).
--    b. post_revisions is append-only (SELECT/INSERT grants + integrity
--       trigger): REVOKE UPDATE/DELETE from anon/authenticated/PUBLIC so
--       the grant layer matches.
--    c. nav_menus/nav_menu_items public read is published-tenant-only by
--       design; scope it TO anon, authenticated explicitly and REVOKE
--       INSERT/UPDATE/DELETE from anon/PUBLIC (writes stay
--       menus.manage members + service_role).
--    Rollback: re-grant as needed; policies recreated from the cited
--    migrations.

-- ─── 1. role_assignments_view ────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_views
             WHERE schemaname = 'public' AND viewname = 'role_assignments_view') THEN
    EXECUTE 'ALTER VIEW public.role_assignments_view SET (security_invoker = true)';
    EXECUTE 'REVOKE SELECT ON public.role_assignments_view FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.role_assignments_view TO service_role';
  END IF;
END $$;

-- ─── 2. purge_trashed_pages ──────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.purge_trashed_pages() FROM PUBLIC, anon, authenticated;

-- ─── 3. Confirm deadline is server-derived ───────────────────────────
CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _assigned_staff_ids uuid[],
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb DEFAULT '{}'::jsonb,
  _customer_account_id uuid DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _confirm_deadline timestamptz DEFAULT NULL,
  _location_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deadline_hours integer := 24;
  server_deadline timestamptz;
BEGIN
  PERFORM public.que_check_booking_abuse(_company_id, _customer_email);
  -- _confirm_deadline is caller-supplied and ignored (20261219130000):
  -- the deadline is derived from company policy, sibling formula.
  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c WHERE c.id = _company_id;
  server_deadline := GREATEST(
    _scheduled_at - make_interval(hours => COALESCE(deadline_hours, 24)),
    now() + interval '60 minutes'
  );
  RETURN public.create_public_booking_serialized_internal(
    _company_id, _service_id, _staff_id, _assigned_staff_ids, _scheduled_at,
    _customer_name, _customer_email, _customer_phone, _notes, _party_size,
    _question_answers, _customer_account_id, _idempotency_key, server_deadline, NULL, 0, _location_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_public_booking_series(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _assigned_staff_ids uuid[],
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb DEFAULT '{}'::jsonb,
  _customer_account_id uuid DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _confirm_deadline timestamptz DEFAULT NULL,
  _repeat_count integer DEFAULT 0,
  _repeat_interval_days integer DEFAULT 7,
  _location_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent jsonb;
  parent_id uuid;
  deadline_hours integer := 24;
  parent_deadline timestamptz;
  sibling_at timestamptz;
  sibling_deadline timestamptz;
  sibling_key text;
  sibling jsonb;
  siblings jsonb := '[]'::jsonb;
  admitted_count integer := 0;
  rejected_count integer := 0;
  i integer;
BEGIN
  IF _repeat_count IS NULL OR _repeat_count < 0 OR _repeat_count > 52 THEN
    RAISE EXCEPTION 'Invalid repeat count.' USING ERRCODE = '22023';
  END IF;
  IF _repeat_interval_days IS NULL OR _repeat_interval_days < 1 OR _repeat_interval_days > 180 THEN
    RAISE EXCEPTION 'Invalid repeat interval.' USING ERRCODE = '22023';
  END IF;
  PERFORM public.que_check_booking_abuse(_company_id, _customer_email);
  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c WHERE c.id = _company_id;
  deadline_hours := COALESCE(deadline_hours, 24);

  -- _confirm_deadline is caller-supplied and ignored (20261219130000):
  -- the parent deadline uses the same server formula as the siblings.
  parent_deadline := GREATEST(
    _scheduled_at - make_interval(hours => deadline_hours),
    now() + interval '60 minutes'
  );
  parent := public.create_public_booking_serialized_internal(
    _company_id, _service_id, _staff_id, _assigned_staff_ids, _scheduled_at,
    _customer_name, _customer_email, _customer_phone, _notes, _party_size,
    _question_answers, _customer_account_id, _idempotency_key, parent_deadline,
    NULL, 0, _location_id
  );
  parent_id := (parent->>'id')::uuid;

  FOR i IN 1.._repeat_count LOOP
    sibling_at := _scheduled_at + make_interval(days => i * _repeat_interval_days);
    sibling_deadline := GREATEST(
      sibling_at - make_interval(hours => deadline_hours),
      now() + interval '60 minutes'
    );
    sibling_key := CASE WHEN _idempotency_key IS NOT NULL
      THEN _idempotency_key || ':recurrence:' || i::text ELSE NULL END;
    BEGIN
      sibling := public.create_public_booking_serialized_internal(
        _company_id, _service_id, _staff_id, _assigned_staff_ids, sibling_at,
        _customer_name, _customer_email, _customer_phone, _notes, _party_size,
        _question_answers, _customer_account_id, sibling_key, sibling_deadline,
        parent_id, i, _location_id
      );
      admitted_count := admitted_count + 1;
      siblings := siblings || jsonb_build_object(
        'index', i, 'scheduled_at', sibling_at, 'status', 'admitted',
        'booking_id', sibling->>'id'
      );
    EXCEPTION WHEN OTHERS THEN
      rejected_count := rejected_count + 1;
      siblings := siblings || jsonb_build_object(
        'index', i, 'scheduled_at', sibling_at, 'status', 'rejected',
        'reason', SQLERRM
      );
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'id', parent_id,
    'scheduled_at', _scheduled_at,
    'location_id', parent->'location_id',
    'recurrence', jsonb_build_object(
      'admitted', admitted_count, 'rejected', rejected_count, 'siblings', siblings
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer, uuid) TO anon, authenticated, service_role;

-- ─── 4. AI-support public inserts ────────────────────────────────────
DROP POLICY IF EXISTS "Public insert conversation sessions" ON public.conversation_sessions;
DROP POLICY IF EXISTS "Public insert conversation messages" ON public.conversation_messages;
DROP POLICY IF EXISTS "Public insert support tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Public insert callback requests" ON public.callback_requests;
REVOKE ALL ON public.visitor_personas, public.conversation_sessions,
  public.conversation_messages, public.callback_requests FROM anon, PUBLIC;

-- ─── 5. Training vault ───────────────────────────────────────────────
DROP POLICY IF EXISTS "Training vault access to decoupled messages" ON public.conversation_messages;
CREATE POLICY "Training vault access to decoupled messages"
    ON public.conversation_messages
    FOR SELECT
    TO authenticated
    USING ((SELECT public.has_role(auth.uid(), 'super_admin')));

DROP POLICY IF EXISTS "Training vault access to decoupled sessions" ON public.conversation_sessions;
CREATE POLICY "Training vault access to decoupled sessions"
    ON public.conversation_sessions
    FOR SELECT
    TO authenticated
    USING ((SELECT public.has_role(auth.uid(), 'super_admin')));

-- ─── 6a. form_submissions ────────────────────────────────────────────
REVOKE SELECT, UPDATE, DELETE ON public.form_submissions FROM anon, PUBLIC;
DROP POLICY IF EXISTS "anon can submit" ON public.form_submissions;
CREATE POLICY "anon can submit"
  ON public.form_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (form_id IS NOT NULL);
-- "form submissions owner manage" (20261218160000) has no TO clause, so
-- it also applies to the anon role; scope it to authenticated (the
-- predicate is unchanged).
DROP POLICY IF EXISTS "form submissions owner manage" ON public.form_submissions;
CREATE POLICY "form submissions owner manage" ON public.form_submissions
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = form_submissions.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = form_submissions.company_id AND c.owner_id = auth.uid())
  );

-- ─── 6b. post_revisions append-only, grant layer ─────────────────────
REVOKE UPDATE, DELETE ON public.post_revisions FROM anon, authenticated, PUBLIC;

-- ─── 6c. nav menus/items ─────────────────────────────────────────────
REVOKE INSERT, UPDATE, DELETE ON public.nav_menus, public.nav_menu_items FROM anon, PUBLIC;
DROP POLICY IF EXISTS "nav_menus public read" ON public.nav_menus;
CREATE POLICY "nav_menus public read" ON public.nav_menus
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = company_id AND c.is_published AND NOT c.is_suspended)
  );
DROP POLICY IF EXISTS "nav_menu_items public read" ON public.nav_menu_items;
CREATE POLICY "nav_menu_items public read" ON public.nav_menu_items
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (SELECT 1 FROM public.nav_menus m JOIN public.companies c ON c.id = m.company_id
            WHERE m.id = menu_id AND c.is_published AND NOT c.is_suspended)
  );
-- Note: the chain grants SELECT on nav_menus/nav_menu_items to
-- authenticated only; whether anon can exercise the public-read
-- policies in production depends on default privileges. This migration
-- deliberately does not add an anon SELECT grant (no new exposure from
-- a security fix); if public nav rendering needs it, that is a separate
-- functional change.
