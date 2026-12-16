-- PR #48 merge requirements (owner A/A/A + review fix list, 2026-12-11):
-- I-1 exclude managers from the six legacy AI/support FOR ALL policies,
-- I-5 location scope requires manager_location_id (incl. location deletion),
-- and invited staff must hold the user_roles row bookings.create needs.
-- Additive; not applied to production by this change.

-- ─── I-1. Legacy tenant-member policies exclude manager ────────────────────
-- These policies authorized by bare company_members membership, so a
-- location-scoped manager JWT could read/write/delete company-wide via
-- PostgREST, bypassing the scoped manager RPCs. Consistent with the
-- redefined is_company_member (20261208110000): manager is not a generic
-- company member. Owner access is unchanged in practice because owners
-- who are also members keep access; super_admin policies are untouched.
-- Public visitor INSERT policies stay (anonymous chat/ticket creation),
-- but a RESTRICTIVE insert guard stops an authenticated manager of that
-- company from writing through them.

DO $$
DECLARE
  t text;
  policy_name text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'visitor_personas', 'conversation_sessions', 'conversation_messages',
    'support_tickets', 'callback_requests', 'company_knowledge_base'
  ] LOOP
    -- support_tickets may be the platform-shaped table without company_id
    -- (see 20260910000000 collision note); skip it in that shape, where no
    -- tenant-member policy exists to narrow.
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'company_id'
    ) THEN
      CONTINUE;
    END IF;
    policy_name := CASE t
      WHEN 'visitor_personas' THEN 'Tenant members access own visitor personas'
      WHEN 'conversation_sessions' THEN 'Tenant members access own conversation sessions'
      WHEN 'conversation_messages' THEN 'Tenant members access own conversation messages'
      WHEN 'support_tickets' THEN 'Tenant members access own support tickets'
      WHEN 'callback_requests' THEN 'Tenant members access own callback requests'
      WHEN 'company_knowledge_base' THEN 'Tenant members access own company knowledge base'
    END;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', policy_name, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING ('
      || 'company_id IN (SELECT company_id FROM public.company_members '
      || 'WHERE user_id = auth.uid() AND role::text <> ''manager'')) '
      || 'WITH CHECK ('
      || 'company_id IN (SELECT company_id FROM public.company_members '
      || 'WHERE user_id = auth.uid() AND role::text <> ''manager''))',
      policy_name, t
    );
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Managers cannot insert ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated '
      || 'WITH CHECK (NOT EXISTS (SELECT 1 FROM public.company_members m '
      || 'WHERE m.company_id = %I.company_id AND m.user_id = auth.uid() '
      || 'AND m.role::text = ''manager''))',
      'Managers cannot insert ' || t, t, t
    );
  END LOOP;
END $$;

-- ─── I-5. Location scope requires a location ───────────────────────────────
-- Pre-existing location-scoped rows with NULL manager_location_id grant
-- nothing today (get_my_manager_scope filters them out, operator admission
-- rejects them). Remove those non-functional memberships/invites rather
-- than widening them to company scope, then state the invariant.
INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
SELECT NULL, 'manager.invalid_scope_membership_removed', 'company_member', m.user_id,
  jsonb_build_object('company_id', m.company_id, 'manager_scope', m.manager_scope)
FROM public.company_members m
WHERE m.role::text = 'manager' AND m.manager_scope = 'location'
  AND m.manager_location_id IS NULL;
DELETE FROM public.company_members
WHERE role::text = 'manager' AND manager_scope = 'location'
  AND manager_location_id IS NULL;
UPDATE public.invite_tokens
SET revoked = true, revoked_at = statement_timestamp()
WHERE role = 'manager' AND manager_scope = 'location'
  AND manager_location_id IS NULL AND NOT consumed AND NOT revoked;
DELETE FROM public.invite_tokens
WHERE role = 'manager' AND manager_scope = 'location'
  AND manager_location_id IS NULL AND consumed;

ALTER TABLE public.company_members
  DROP CONSTRAINT company_members_manager_scope_check,
  ADD CONSTRAINT company_members_manager_scope_check CHECK (
    (role::text = 'manager' AND manager_scope = 'company' AND manager_location_id IS NULL)
    OR (role::text = 'manager' AND manager_scope = 'location' AND manager_location_id IS NOT NULL)
    OR (role::text <> 'manager' AND manager_scope IS NULL AND manager_location_id IS NULL)
  ),
  DROP CONSTRAINT company_members_manager_location_fk,
  ADD CONSTRAINT company_members_manager_location_fk
    FOREIGN KEY (company_id, manager_location_id)
    REFERENCES public.locations (company_id, id) ON DELETE RESTRICT;
ALTER TABLE public.invite_tokens
  DROP CONSTRAINT invite_tokens_manager_scope_check,
  ADD CONSTRAINT invite_tokens_manager_scope_check CHECK (
    (role = 'manager' AND manager_scope = 'company' AND manager_location_id IS NULL)
    OR (role = 'manager' AND manager_scope = 'location' AND manager_location_id IS NOT NULL)
    OR (role <> 'manager' AND manager_scope IS NULL AND manager_location_id IS NULL)
  ),
  DROP CONSTRAINT invite_tokens_manager_location_fk,
  ADD CONSTRAINT invite_tokens_manager_location_fk
    FOREIGN KEY (company_id, manager_location_id)
    REFERENCES public.locations (company_id, id) ON DELETE RESTRICT;
-- Location deletion is now blocked (RESTRICT) while a manager membership
-- or invite is scoped to it: the owner must re-scope/remove the manager
-- first. Silent NULL demotion is no longer possible.

-- ─── Staff provisioning: user_roles row for invited staff ───────────────────
-- has_permission('bookings.create') joins role_permissions via user_roles;
-- invitation acceptance created only the membership, so a real invited
-- staff account would be denied operator booking. Grant the global staff
-- role on acceptance (manager acceptance deliberately does not), and
-- backfill existing staff memberships.
INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT m.user_id, 'staff'::public.app_role
FROM public.company_members m
WHERE m.role::text = 'staff'
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.accept_account_invitation(_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid := auth.uid();
  invite public.invite_tokens;
  verified_email text;
BEGIN
  IF actor IS NULL OR _hash IS NULL OR NOT public.current_session_active() THEN RETURN false; END IF;
  SELECT email INTO verified_email FROM auth.users
    WHERE id = actor AND email_confirmed_at IS NOT NULL FOR SHARE;
  IF verified_email IS NULL THEN RETURN false; END IF;
  SELECT * INTO STRICT invite FROM public.invite_tokens WHERE token_hash = _hash FOR UPDATE;
  IF invite.consumed OR invite.revoked OR NOT invite.single_use
     OR invite.expires_at <= clock_timestamp()
     OR lower(trim(invite.email)) <> lower(trim(verified_email))
     OR invite.role NOT IN ('staff', 'manager') THEN RETURN false; END IF;

  PERFORM 1 FROM public.companies
    WHERE id = invite.company_id AND owner_id = invite.issued_by AND owner_id <> actor FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF invite.role = 'manager' THEN
    IF invite.manager_scope = 'location' THEN
      PERFORM 1 FROM public.locations l
        WHERE l.company_id = invite.company_id AND l.id = invite.manager_location_id AND l.is_active
        FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
    END IF;
    INSERT INTO public.company_members (company_id, user_id, role, manager_scope, manager_location_id)
    VALUES (invite.company_id, actor, 'manager', invite.manager_scope, invite.manager_location_id)
    ON CONFLICT (company_id, user_id) DO NOTHING;
    IF NOT FOUND THEN RETURN false; END IF;
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
    VALUES (actor, 'manager.invitation_accepted', 'invite_token', invite.id,
      jsonb_build_object('company_id', invite.company_id, 'location_id', invite.manager_location_id));
  ELSE
    INSERT INTO public.company_members (company_id, user_id, role)
      VALUES (invite.company_id, actor, 'staff')
      ON CONFLICT (company_id, user_id) DO NOTHING;
    IF NOT FOUND THEN RETURN false; END IF;
    -- bookings.create (and other staff permissions) resolve through
    -- user_roles; membership alone is not enough.
    INSERT INTO public.user_roles (user_id, role)
    VALUES (actor, 'staff'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
    VALUES (actor, 'staff.invitation_accepted', 'invite_token', invite.id,
      jsonb_build_object('company_id', invite.company_id));
  END IF;

  UPDATE public.invite_tokens SET consumed = true, consumed_at = clock_timestamp() WHERE id = invite.id;
  RETURN true;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
  RETURN false;
END;
$$;
