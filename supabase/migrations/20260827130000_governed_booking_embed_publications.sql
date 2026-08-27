-- Phase 6: governed booking-embed distribution.
-- This migration creates authorization and browser-frame policy only. It creates no
-- DNS action, domain probe, analytics, provider dispatch, webhook, queue, or worker.

INSERT INTO public.permissions (key, category, description)
VALUES ('embeds.manage', 'bookings', 'Create, rotate, and revoke governed booking embed publications')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES ('owner'::public.app_role, 'embeds.manage')
ON CONFLICT DO NOTHING;

DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key = 'embeds.manage';

-- Never preserve the former singular key as an authorization alias.
DELETE FROM public.permissions WHERE key = 'embed.manage';

-- Exact public web origins only. The first governed slice deliberately excludes
-- wildcards, IP/private hosts, localhost, non-HTTPS schemes, paths, and ports.
CREATE OR REPLACE FUNCTION public.normalize_booking_embed_origin(_origin text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  normalized text := lower(btrim(coalesce(_origin, '')));
  host_value text;
BEGIN
  IF normalized !~ '^https://([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,61}$' THEN
    RAISE EXCEPTION 'booking_embed_origin_invalid' USING ERRCODE = '22023';
  END IF;

  host_value := substr(normalized, length('https://') + 1);
  IF host_value = 'localhost'
    OR host_value LIKE '%.localhost'
    OR host_value LIKE '%.local'
    OR host_value ~ '^[0-9.]+$' THEN
    RAISE EXCEPTION 'booking_embed_origin_invalid' USING ERRCODE = '22023';
  END IF;

  RETURN normalized;
END;
$$;

CREATE TABLE IF NOT EXISTS public.booking_embed_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_slug text NOT NULL CHECK (booking_slug ~ '^[a-z0-9-]{1,64}$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  operation_version integer NOT NULL DEFAULT 1 CHECK (operation_version >= 1),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  revoke_reason text,
  CHECK (
    (status = 'active' AND revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)
    OR (
      status = 'revoked'
      AND revoked_at IS NOT NULL
      AND revoked_by IS NOT NULL
      AND char_length(btrim(revoke_reason)) BETWEEN 1 AND 500
    )
  )
);

CREATE INDEX IF NOT EXISTS booking_embed_publications_company_created_idx
  ON public.booking_embed_publications (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_embed_publications_active_slug_idx
  ON public.booking_embed_publications (company_id, booking_slug)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.booking_embed_publication_origins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id uuid NOT NULL REFERENCES public.booking_embed_publications(id) ON DELETE CASCADE,
  origin text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  retired_at timestamptz,
  retired_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  CHECK (origin = public.normalize_booking_embed_origin(origin)),
  CHECK (
    (retired_at IS NULL AND retired_by IS NULL)
    OR (retired_at IS NOT NULL AND retired_by IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_embed_publication_origin_active_unique
  ON public.booking_embed_publication_origins (publication_id, origin)
  WHERE retired_at IS NULL;
CREATE INDEX IF NOT EXISTS booking_embed_publication_origins_publication_idx
  ON public.booking_embed_publication_origins (publication_id, created_at ASC);

-- This immutable event stream is also the idempotency ledger. An operation UUID is
-- globally unique, tied to one actor, command, resource, and JSON payload.
CREATE TABLE IF NOT EXISTS public.booking_embed_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id uuid NOT NULL REFERENCES public.booking_embed_publications(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('created', 'origin_added', 'origin_retired', 'revoked')),
  previous_status text,
  next_status text NOT NULL CHECK (next_status IN ('active', 'revoked')),
  previous_version integer NOT NULL CHECK (previous_version >= 0),
  next_version integer NOT NULL CHECK (next_version >= 1),
  operation_id uuid NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_version < next_version)
);

CREATE INDEX IF NOT EXISTS booking_embed_lifecycle_events_company_created_idx
  ON public.booking_embed_lifecycle_events (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS booking_embed_lifecycle_events_publication_created_idx
  ON public.booking_embed_lifecycle_events (publication_id, created_at DESC);

-- An event must retain the exact tenant and lifecycle state of its publication. This
-- prevents a privileged future maintenance path from attaching audit evidence across
-- resources or tenants.
CREATE OR REPLACE FUNCTION public.assert_booking_embed_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  publication_row public.booking_embed_publications%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'booking_embed_lifecycle_events_immutable' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO publication_row
  FROM public.booking_embed_publications
  WHERE id = NEW.publication_id;

  IF NOT FOUND
    OR publication_row.company_id <> NEW.company_id
    OR publication_row.status <> NEW.next_status
    OR publication_row.operation_version <> NEW.next_version THEN
    RAISE EXCEPTION 'booking_embed_event_integrity' USING ERRCODE = '23514';
  END IF;

  IF NEW.action = 'created' THEN
    IF NEW.previous_status IS NOT NULL
      OR NEW.next_status <> 'active'
      OR NEW.previous_version <> 0
      OR NEW.next_version <> 1 THEN
      RAISE EXCEPTION 'booking_embed_event_integrity' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.action IN ('origin_added', 'origin_retired') THEN
    IF NEW.previous_status <> 'active' OR NEW.next_status <> 'active' THEN
      RAISE EXCEPTION 'booking_embed_event_integrity' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.action = 'revoked' THEN
    IF NEW.previous_status <> 'active' OR NEW.next_status <> 'revoked' THEN
      RAISE EXCEPTION 'booking_embed_event_integrity' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS booking_embed_lifecycle_events_integrity ON public.booking_embed_lifecycle_events;
CREATE TRIGGER booking_embed_lifecycle_events_integrity
BEFORE INSERT OR UPDATE OR DELETE ON public.booking_embed_lifecycle_events
FOR EACH ROW EXECUTE FUNCTION public.assert_booking_embed_event_integrity();

ALTER TABLE public.booking_embed_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_embed_publication_origins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_embed_lifecycle_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.booking_embed_publications FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.booking_embed_publication_origins FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.booking_embed_lifecycle_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.booking_embed_publications TO authenticated;
GRANT SELECT ON public.booking_embed_publication_origins TO authenticated;
GRANT SELECT ON public.booking_embed_lifecycle_events TO authenticated;
GRANT SELECT ON public.booking_embed_publications TO service_role;
GRANT SELECT ON public.booking_embed_publication_origins TO service_role;
GRANT SELECT ON public.booking_embed_lifecycle_events TO service_role;

DROP POLICY IF EXISTS "governed booking embed publications manager read" ON public.booking_embed_publications;
CREATE POLICY "governed booking embed publications manager read"
  ON public.booking_embed_publications FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = booking_embed_publications.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'embeds.manage', company_id)
    )
  );

DROP POLICY IF EXISTS "governed booking embed origins manager read" ON public.booking_embed_publication_origins;
CREATE POLICY "governed booking embed origins manager read"
  ON public.booking_embed_publication_origins FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.booking_embed_publications publication
      WHERE publication.id = booking_embed_publication_origins.publication_id
        AND (
          public.has_role(auth.uid(), 'super_admin'::public.app_role)
          OR EXISTS (
            SELECT 1 FROM public.companies company
            WHERE company.id = publication.company_id
              AND company.owner_id = auth.uid()
          )
          OR (
            public.is_company_member(publication.company_id, auth.uid())
            AND public.has_permission(auth.uid(), 'embeds.manage', publication.company_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS "governed booking embed events manager read" ON public.booking_embed_lifecycle_events;
CREATE POLICY "governed booking embed events manager read"
  ON public.booking_embed_lifecycle_events FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = booking_embed_lifecycle_events.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'embeds.manage', company_id)
    )
  );

-- Retire legacy browser-facing authority paths. The old allowlist contained
-- wildcard/default-allow semantics and its event ingest lacked publication scope.
REVOKE ALL ON public.embed_allowlist FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.embed_analytics FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_embed_allowed(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_embed_event(text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.resolve_booking_embed_frame_policy(
  _booking_slug text,
  _publication_id uuid
)
RETURNS TABLE (frame_ancestors text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  origins text[];
BEGIN
  IF _booking_slug !~ '^[a-z0-9-]{1,64}$' OR _publication_id IS NULL THEN
    RETURN;
  END IF;

  SELECT array_agg(origin ORDER BY origin)
  INTO origins
  FROM public.booking_embed_publication_origins origin_row
  JOIN public.booking_embed_publications publication
    ON publication.id = origin_row.publication_id
  JOIN public.companies company
    ON company.id = publication.company_id
  WHERE publication.id = _publication_id
    AND publication.status = 'active'
    AND publication.booking_slug = _booking_slug
    AND company.slug = _booking_slug
    AND company.is_published = true
    AND company.is_suspended = false
    AND origin_row.retired_at IS NULL;

  IF coalesce(array_length(origins, 1), 0) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT 'frame-ancestors ' || array_to_string(origins, ' ');
END;
$$;

CREATE OR REPLACE FUNCTION public.create_booking_embed_publication(
  _company_id uuid,
  _booking_slug text,
  _origin text,
  _operation_id uuid
)
RETURNS TABLE (
  publication_id uuid,
  company_id uuid,
  booking_slug text,
  status text,
  operation_version integer,
  primary_origin text,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  company_row public.companies%ROWTYPE;
  publication_row public.booking_embed_publications%ROWTYPE;
  existing_event public.booking_embed_lifecycle_events%ROWTYPE;
  origin_value text;
  request_payload jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_embed_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _operation_id IS NULL THEN
    RAISE EXCEPTION 'booking_embed_operation_required' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:operation:' || _operation_id::text, 0));
  origin_value := public.normalize_booking_embed_origin(_origin);
  request_payload := jsonb_build_object('booking_slug', _booking_slug, 'origin', origin_value);

  SELECT * INTO company_row FROM public.companies WHERE id = _company_id FOR UPDATE;
  IF NOT FOUND OR company_row.slug <> _booking_slug THEN
    RAISE EXCEPTION 'booking_embed_company_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR company_row.owner_id = auth.uid()
    OR (
      public.is_company_member(_company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'embeds.manage', _company_id)
    )
  ) THEN
    RAISE EXCEPTION 'booking_embed_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO existing_event
  FROM public.booking_embed_lifecycle_events
  WHERE operation_id = _operation_id
  FOR UPDATE;
  IF FOUND THEN
    IF existing_event.actor_id <> auth.uid()
      OR existing_event.company_id <> _company_id
      OR existing_event.action <> 'created'
      OR existing_event.payload IS DISTINCT FROM request_payload THEN
      RAISE EXCEPTION 'booking_embed_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO publication_row
    FROM public.booking_embed_publications
    WHERE id = existing_event.publication_id;
    IF NOT FOUND
      OR publication_row.operation_version <> existing_event.next_version
      OR publication_row.company_id <> _company_id THEN
      RAISE EXCEPTION 'booking_embed_replay_unavailable' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
      publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:create:' || _company_id::text || ':' || _booking_slug, 0));
  INSERT INTO public.booking_embed_publications (company_id, booking_slug, created_by)
  VALUES (_company_id, _booking_slug, auth.uid())
  RETURNING * INTO publication_row;
  INSERT INTO public.booking_embed_publication_origins (publication_id, origin, created_by)
  VALUES (publication_row.id, origin_value, auth.uid());
  INSERT INTO public.booking_embed_lifecycle_events (
    publication_id, company_id, actor_id, action, previous_status, next_status,
    previous_version, next_version, operation_id, payload
  ) VALUES (
    publication_row.id, _company_id, auth.uid(), 'created', NULL, 'active',
    0, publication_row.operation_version, _operation_id, request_payload
  );
  RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
    publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.change_booking_embed_origin(
  _publication_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _command text,
  _origin text
)
RETURNS TABLE (
  publication_id uuid,
  company_id uuid,
  booking_slug text,
  status text,
  operation_version integer,
  primary_origin text,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  publication_row public.booking_embed_publications%ROWTYPE;
  existing_event public.booking_embed_lifecycle_events%ROWTYPE;
  origin_row public.booking_embed_publication_origins%ROWTYPE;
  origin_value text;
  next_action text;
  request_payload jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'booking_embed_unauthenticated' USING ERRCODE = '28000';
  END IF;
  IF _expected_version < 1 OR _operation_id IS NULL OR _command NOT IN ('add', 'retire') THEN
    RAISE EXCEPTION 'booking_embed_command_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:operation:' || _operation_id::text, 0));
  origin_value := public.normalize_booking_embed_origin(_origin);
  next_action := CASE WHEN _command = 'add' THEN 'origin_added' ELSE 'origin_retired' END;
  request_payload := jsonb_build_object('command', _command, 'origin', origin_value);

  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:publication:' || _publication_id::text, 0));
  SELECT * INTO publication_row FROM public.booking_embed_publications WHERE id = _publication_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_embed_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = publication_row.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(publication_row.company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'embeds.manage', publication_row.company_id)
    )
  ) THEN
    RAISE EXCEPTION 'booking_embed_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO existing_event FROM public.booking_embed_lifecycle_events WHERE operation_id = _operation_id FOR UPDATE;
  IF FOUND THEN
    IF existing_event.actor_id <> auth.uid()
      OR existing_event.company_id <> publication_row.company_id
      OR existing_event.publication_id <> _publication_id
      OR existing_event.action <> next_action
      OR existing_event.payload IS DISTINCT FROM request_payload THEN
      RAISE EXCEPTION 'booking_embed_operation_conflict' USING ERRCODE = '23505';
    END IF;
    IF publication_row.operation_version <> existing_event.next_version THEN
      RAISE EXCEPTION 'booking_embed_replay_unavailable' USING ERRCODE = 'P0001';
    END IF;
    SELECT origin INTO origin_value FROM public.booking_embed_publication_origins
    WHERE publication_id = _publication_id AND retired_at IS NULL ORDER BY created_at ASC LIMIT 1;
    IF origin_value IS NULL THEN RAISE EXCEPTION 'booking_embed_replay_unavailable' USING ERRCODE = 'P0001'; END IF;
    RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
      publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
    RETURN;
  END IF;

  IF publication_row.status <> 'active' THEN
    RAISE EXCEPTION 'booking_embed_not_active' USING ERRCODE = '22023';
  END IF;
  IF publication_row.operation_version <> _expected_version THEN
    RAISE EXCEPTION 'booking_embed_version_conflict' USING ERRCODE = '40001';
  END IF;

  IF _command = 'add' THEN
    IF EXISTS (
      SELECT 1 FROM public.booking_embed_publication_origins
      WHERE publication_id = _publication_id AND origin = origin_value AND retired_at IS NULL
    ) THEN RAISE EXCEPTION 'booking_embed_origin_already_active' USING ERRCODE = '22023'; END IF;
    INSERT INTO public.booking_embed_publication_origins (publication_id, origin, created_by)
    VALUES (_publication_id, origin_value, auth.uid());
  ELSE
    SELECT * INTO origin_row FROM public.booking_embed_publication_origins
    WHERE publication_id = _publication_id AND origin = origin_value AND retired_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'booking_embed_origin_not_found' USING ERRCODE = 'P0002'; END IF;
    IF (SELECT count(*) FROM public.booking_embed_publication_origins WHERE publication_id = _publication_id AND retired_at IS NULL) <= 1 THEN
      RAISE EXCEPTION 'booking_embed_last_origin_required' USING ERRCODE = '22023';
    END IF;
    UPDATE public.booking_embed_publication_origins
    SET retired_at = now(), retired_by = auth.uid()
    WHERE id = origin_row.id;
  END IF;

  UPDATE public.booking_embed_publications
  SET operation_version = operation_version + 1
  WHERE id = _publication_id
  RETURNING * INTO publication_row;
  INSERT INTO public.booking_embed_lifecycle_events (
    publication_id, company_id, actor_id, action, previous_status, next_status,
    previous_version, next_version, operation_id, payload
  ) VALUES (
    _publication_id, publication_row.company_id, auth.uid(), next_action, 'active', 'active',
    _expected_version, publication_row.operation_version, _operation_id, request_payload
  );
  SELECT origin INTO origin_value FROM public.booking_embed_publication_origins
  WHERE publication_id = _publication_id AND retired_at IS NULL ORDER BY created_at ASC LIMIT 1;
  RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
    publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_booking_embed_publication(
  _publication_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _reason text
)
RETURNS TABLE (
  publication_id uuid,
  company_id uuid,
  booking_slug text,
  status text,
  operation_version integer,
  primary_origin text,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  publication_row public.booking_embed_publications%ROWTYPE;
  existing_event public.booking_embed_lifecycle_events%ROWTYPE;
  origin_value text;
  reason_value text := btrim(coalesce(_reason, ''));
  request_payload jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'booking_embed_unauthenticated' USING ERRCODE = '28000'; END IF;
  IF _expected_version < 1 OR _operation_id IS NULL OR char_length(reason_value) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'booking_embed_revoke_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:operation:' || _operation_id::text, 0));
  request_payload := jsonb_build_object('reason', reason_value);
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-embed:publication:' || _publication_id::text, 0));
  SELECT * INTO publication_row FROM public.booking_embed_publications WHERE id = _publication_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_embed_not_found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.companies company
      WHERE company.id = publication_row.company_id
        AND company.owner_id = auth.uid()
    )
    OR (
      public.is_company_member(publication_row.company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'embeds.manage', publication_row.company_id)
    )
  ) THEN
    RAISE EXCEPTION 'booking_embed_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO existing_event FROM public.booking_embed_lifecycle_events WHERE operation_id = _operation_id FOR UPDATE;
  IF FOUND THEN
    IF existing_event.actor_id <> auth.uid()
      OR existing_event.company_id <> publication_row.company_id
      OR existing_event.publication_id <> _publication_id
      OR existing_event.action <> 'revoked'
      OR existing_event.payload IS DISTINCT FROM request_payload THEN
      RAISE EXCEPTION 'booking_embed_operation_conflict' USING ERRCODE = '23505';
    END IF;
    IF publication_row.operation_version <> existing_event.next_version OR publication_row.status <> 'revoked' THEN
      RAISE EXCEPTION 'booking_embed_replay_unavailable' USING ERRCODE = 'P0001';
    END IF;
    SELECT origin INTO origin_value FROM public.booking_embed_publication_origins
    WHERE publication_id = _publication_id ORDER BY created_at ASC LIMIT 1;
    IF origin_value IS NULL THEN RAISE EXCEPTION 'booking_embed_replay_unavailable' USING ERRCODE = 'P0001'; END IF;
    RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
      publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
    RETURN;
  END IF;
  IF publication_row.status <> 'active' THEN RAISE EXCEPTION 'booking_embed_not_active' USING ERRCODE = '22023'; END IF;
  IF publication_row.operation_version <> _expected_version THEN RAISE EXCEPTION 'booking_embed_version_conflict' USING ERRCODE = '40001'; END IF;

  UPDATE public.booking_embed_publications
  SET status = 'revoked', operation_version = operation_version + 1, revoked_at = now(),
      revoked_by = auth.uid(), revoke_reason = reason_value
  WHERE id = _publication_id
  RETURNING * INTO publication_row;
  INSERT INTO public.booking_embed_lifecycle_events (
    publication_id, company_id, actor_id, action, previous_status, next_status,
    previous_version, next_version, operation_id, payload
  ) VALUES (
    _publication_id, publication_row.company_id, auth.uid(), 'revoked', 'active', 'revoked',
    _expected_version, publication_row.operation_version, _operation_id, request_payload
  );
  SELECT origin INTO origin_value FROM public.booking_embed_publication_origins
  WHERE publication_id = _publication_id ORDER BY created_at ASC LIMIT 1;
  RETURN QUERY SELECT publication_row.id, publication_row.company_id, publication_row.booking_slug,
    publication_row.status, publication_row.operation_version, origin_value, publication_row.revoked_at;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_booking_embed_frame_policy(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_booking_embed_frame_policy(text, uuid) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_booking_embed_publication(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_embed_publication(uuid, text, text, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.change_booking_embed_origin(uuid, integer, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_booking_embed_origin(uuid, integer, uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.revoke_booking_embed_publication(uuid, integer, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_booking_embed_publication(uuid, integer, uuid, text) TO authenticated, service_role;
