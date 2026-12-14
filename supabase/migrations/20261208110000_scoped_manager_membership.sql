ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'manager';

ALTER TABLE public.locations ADD CONSTRAINT locations_company_and_id_key UNIQUE (company_id, id);
ALTER TABLE public.company_members
  ADD COLUMN manager_scope text,
  ADD COLUMN manager_location_id uuid,
  ADD CONSTRAINT company_members_manager_scope_check CHECK (
    (role::text = 'manager' AND manager_scope IS NOT NULL AND manager_scope IN ('company', 'location')
      AND (manager_scope = 'location' OR manager_location_id IS NULL))
    OR (role::text <> 'manager' AND manager_scope IS NULL AND manager_location_id IS NULL)
  ),
  ADD CONSTRAINT company_members_manager_location_fk
    FOREIGN KEY (company_id, manager_location_id)
    REFERENCES public.locations (company_id, id) ON DELETE SET NULL (manager_location_id);
ALTER TABLE public.invite_tokens
  ADD COLUMN manager_scope text,
  ADD COLUMN manager_location_id uuid,
  ADD CONSTRAINT invite_tokens_manager_scope_check CHECK (
    (role = 'manager' AND manager_scope IS NOT NULL AND manager_scope IN ('company', 'location')
      AND (manager_scope = 'location' OR manager_location_id IS NULL))
    OR (role <> 'manager' AND manager_scope IS NULL AND manager_location_id IS NULL)
  ),
  ADD CONSTRAINT invite_tokens_manager_location_fk
    FOREIGN KEY (company_id, manager_location_id)
    REFERENCES public.locations (company_id, id) ON DELETE SET NULL (manager_location_id);

-- Older policies treat ordinary company membership as company-wide access.
-- Manager operations use an explicit scope instead of inheriting those policies.
CREATE OR REPLACE FUNCTION public.is_company_member(_company uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_members m
    WHERE m.company_id = _company AND m.user_id = _user AND m.role::text <> 'manager'
  ) OR EXISTS (SELECT 1 FROM public.companies WHERE id = _company AND owner_id = _user);
$$;

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text, _company_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'super_admin'::app_role)
    OR (
      NOT EXISTS (
        SELECT 1 FROM public.company_members m
        WHERE m.company_id = _company_id AND m.user_id = _user_id AND m.role::text = 'manager'
      )
      AND (
        (
          EXISTS (
            SELECT 1 FROM public.role_permissions rp
            JOIN public.user_roles ur ON ur.role = rp.role
            WHERE ur.user_id = _user_id AND rp.permission_key = _permission
          ) AND (_company_id IS NULL OR public.is_company_member(_company_id, _user_id))
        )
        OR (_company_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.user_custom_roles ucr
          JOIN public.custom_roles cr ON cr.id = ucr.custom_role_id
          JOIN public.custom_role_permissions crp ON crp.custom_role_id = cr.id
          WHERE ucr.user_id = _user_id AND cr.company_id = _company_id
            AND crp.permission_key = _permission
        ))
      )
    );
$$;

CREATE FUNCTION public.issue_manager_invitation(_email text, _hash text, _location_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid := auth.uid();
  owned_company_id uuid;
  email_address text := lower(btrim(_email));
  invite_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN RETURN false; END IF;
  SELECT id INTO owned_company_id FROM public.companies WHERE owner_id = actor AND NOT is_suspended FOR SHARE;
  IF owned_company_id IS NULL OR email_address IS NULL OR char_length(email_address) > 254
     OR email_address !~ '^[^[:space:]@]+@[^[:space:]@]+$'
     OR _hash IS NULL OR _hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id = actor AND lower(btrim(email)) = email_address) THEN
    RETURN false;
  END IF;
  IF _location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.id = _location_id AND l.company_id = owned_company_id AND l.is_active
  ) THEN RETURN false; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:invite:' || owned_company_id::text, 0));
  IF (
    SELECT count(*) FROM public.invite_tokens i
    WHERE i.company_id = owned_company_id
      AND i.created_at >= statement_timestamp() - interval '24 hours'
  ) >= 20 THEN RETURN false; END IF;

  INSERT INTO public.invite_tokens AS previous (
    company_id, token_hash, email, role, issued_by, expires_at, manager_scope, manager_location_id
  ) VALUES (
    owned_company_id, _hash, email_address, 'manager', actor, statement_timestamp() + interval '72 hours',
    CASE WHEN _location_id IS NULL THEN 'company' ELSE 'location' END, _location_id
  )
  ON CONFLICT ON CONSTRAINT invite_tokens_company_id_email_key DO UPDATE SET
    token_hash = excluded.token_hash, issued_by = excluded.issued_by, expires_at = excluded.expires_at,
    created_at = statement_timestamp(), revoked = false, revoked_at = NULL, manager_scope = excluded.manager_scope,
    manager_location_id = excluded.manager_location_id
  WHERE previous.role = 'manager' AND NOT previous.consumed
    AND (previous.revoked OR previous.expires_at <= statement_timestamp())
  RETURNING id INTO invite_id;
  IF invite_id IS NULL THEN RETURN false; END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'manager.invitation_issued', 'invite_token', invite_id,
    jsonb_build_object('company_id', owned_company_id, 'location_id', _location_id));
  RETURN true;
END;
$$;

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
  END IF;

  UPDATE public.invite_tokens SET consumed = true, consumed_at = clock_timestamp() WHERE id = invite.id;
  RETURN true;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
  RETURN false;
END;
$$;

CREATE FUNCTION public.get_my_manager_scope()
RETURNS TABLE (company_id uuid, company_name text, timezone text, scope text, location_id uuid, location_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.id, c.name, c.timezone, m.manager_scope, l.id, l.name
  FROM public.company_members m
  JOIN public.companies c ON c.id = m.company_id
  LEFT JOIN public.locations l ON l.company_id = c.id AND l.id = m.manager_location_id AND l.is_active
  WHERE m.user_id = auth.uid() AND m.role::text = 'manager'
    AND public.current_session_active() AND NOT c.is_suspended
    AND (m.manager_scope = 'company' OR l.id IS NOT NULL);
$$;

REVOKE ALL ON FUNCTION public.issue_manager_invitation(text, text, uuid), public.get_my_manager_scope()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.issue_manager_invitation(text, text, uuid), public.get_my_manager_scope()
  TO authenticated;

CREATE FUNCTION public.get_manager_overview(_company_id uuid, _day date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
  view_day date;
  starts timestamptz;
  finishes timestamptz;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;
  view_day := coalesce(_day, (statement_timestamp() AT TIME ZONE coalesce(scope.timezone, 'UTC'))::date);
  starts := view_day::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');
  finishes := (view_day + 1)::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');

  RETURN (
    WITH day_bookings AS (
      SELECT b.id, b.scheduled_at, b.status, b.customer_name, coalesce(s.name, 'Appointment') AS service
      FROM public.bookings b
      LEFT JOIN public.services s ON s.id = b.service_id AND s.company_id = b.company_id
      WHERE b.company_id = _company_id AND b.scheduled_at >= starts AND b.scheduled_at < finishes
        AND (scope.scope = 'company' OR b.location_id = scope.location_id)
    )
    SELECT jsonb_build_object(
      'day', view_day,
      'total', (SELECT count(*) FROM day_bookings),
      'statuses', coalesce((
        SELECT jsonb_object_agg(status, count)
        FROM (SELECT status, count(*) FROM day_bookings GROUP BY status) grouped
      ), '{}'::jsonb),
      'services', coalesce((
        SELECT jsonb_agg(to_jsonb(grouped) ORDER BY count DESC, service)
        FROM (SELECT service, count(*) FROM day_bookings GROUP BY service) grouped
      ), '[]'::jsonb),
      'bookings', coalesce((
        SELECT jsonb_agg(to_jsonb(upcoming) ORDER BY scheduled_at, id)
        FROM (
          SELECT * FROM day_bookings WHERE scheduled_at >= statement_timestamp() AND status <> 'cancelled'
          ORDER BY scheduled_at, id LIMIT 20
        ) upcoming
      ), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_manager_overview(uuid, date) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_manager_overview(uuid, date) TO authenticated;
