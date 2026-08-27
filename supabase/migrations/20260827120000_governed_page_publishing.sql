-- Phase 5: tenant-authorized page review and publication.
-- This migration intentionally does not create form submission, subscriber, newsletter,
-- provider, webhook, queue, embed, SDK/MCP, or outbound-delivery behavior.

INSERT INTO public.permissions (key, category, description)
VALUES
  ('pages.edit', 'pages', 'Create and edit page drafts within the current workspace'),
  ('pages.publish', 'pages', 'Submit, return, and publish reviewed page versions within the current workspace')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES
  ('owner'::public.app_role, 'pages.edit'),
  ('owner'::public.app_role, 'pages.publish')
ON CONFLICT DO NOTHING;

-- Built-in staff remains read-only for governed content. Tenant custom roles may receive
-- either named permission through the established custom-role grant workflow.
DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key IN ('pages.edit', 'pages.publish');

ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS operation_version integer NOT NULL DEFAULT 1;

ALTER TABLE public.pages
  DROP CONSTRAINT IF EXISTS pages_operation_version_check;
ALTER TABLE public.pages
  ADD CONSTRAINT pages_operation_version_check CHECK (operation_version >= 1);

ALTER TABLE public.pages
  DROP CONSTRAINT IF EXISTS pages_status_check;
ALTER TABLE public.pages
  ADD CONSTRAINT pages_status_check CHECK (status IN ('draft', 'in_review', 'published', 'scheduled'));

-- A page can remain publicly served from its last published version while a newer draft is
-- being reviewed. Status therefore describes the authoring lifecycle, not public visibility.
DROP POLICY IF EXISTS "pages_anon_select_published" ON public.pages;
CREATE POLICY "pages_anon_select_published" ON public.pages
  FOR SELECT TO anon
  USING (published_version_id IS NOT NULL);

DROP POLICY IF EXISTS "page_versions_anon_select_published" ON public.page_versions;
CREATE POLICY "page_versions_anon_select_published" ON public.page_versions
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND p.published_version_id = page_versions.id
    )
  );

DROP VIEW IF EXISTS public.published_pages;
CREATE VIEW public.published_pages AS
SELECT
  p.id            AS page_id,
  p.company_id,
  p.slug,
  p.title,
  p.seo           AS page_seo,
  p.published_at,
  v.id            AS version_id,
  v.version_no,
  v.blocks,
  v.seo           AS version_seo
FROM public.pages p
JOIN public.page_versions v ON v.id = p.published_version_id
WHERE p.published_version_id IS NOT NULL;
GRANT SELECT ON public.published_pages TO anon, authenticated;
REVOKE SELECT ON public.pages FROM anon;
REVOKE SELECT ON public.page_versions FROM anon;

-- Event rows are the immutable record for all privileged authoring commands. The payload
-- fingerprint distinguishes a retry from conflicting re-use of an operation UUID.
CREATE TABLE IF NOT EXISTS public.page_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  operation_id uuid NOT NULL UNIQUE,
  command text NOT NULL CHECK (command IN ('create_draft', 'save_draft', 'submit_for_review', 'return_to_draft', 'publish_reviewed')),
  payload_fingerprint text NOT NULL CHECK (char_length(payload_fingerprint) = 32),
  version_id uuid REFERENCES public.page_versions(id) ON DELETE RESTRICT,
  previous_status text,
  next_status text NOT NULL CHECK (next_status IN ('draft', 'in_review', 'published')),
  previous_version integer NOT NULL CHECK (previous_version >= 0),
  next_version integer NOT NULL CHECK (next_version >= 1),
  reason text CHECK (reason IS NULL OR char_length(btrim(reason)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (next_version > previous_version)
);

CREATE INDEX IF NOT EXISTS page_lifecycle_events_company_created_idx
  ON public.page_lifecycle_events (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS page_lifecycle_events_page_created_idx
  ON public.page_lifecycle_events (page_id, created_at DESC);

ALTER TABLE public.page_lifecycle_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.page_lifecycle_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.page_lifecycle_events TO authenticated;
GRANT SELECT ON public.page_lifecycle_events TO service_role;

-- The RPCs below are the only runtime writers. Keep the audit record immutable even
-- for the application service role, and ensure an event cannot be paired with a
-- different tenant's page or a different page's version through a privileged write.
CREATE OR REPLACE FUNCTION public.enforce_page_lifecycle_event_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actual_company_id uuid;
  actual_version_page_id uuid;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'page_lifecycle_event_immutable' USING ERRCODE = '55000';
  END IF;

  SELECT company_id INTO actual_company_id
  FROM public.pages
  WHERE id = NEW.page_id;
  IF NOT FOUND OR actual_company_id <> NEW.company_id THEN
    RAISE EXCEPTION 'page_lifecycle_event_company_mismatch' USING ERRCODE = '23514';
  END IF;

  IF NEW.version_id IS NOT NULL THEN
    SELECT page_id INTO actual_version_page_id
    FROM public.page_versions
    WHERE id = NEW.version_id;
    IF NOT FOUND OR actual_version_page_id <> NEW.page_id THEN
      RAISE EXCEPTION 'page_lifecycle_event_version_mismatch' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS page_lifecycle_events_integrity ON public.page_lifecycle_events;
CREATE TRIGGER page_lifecycle_events_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON public.page_lifecycle_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_page_lifecycle_event_integrity();

DROP POLICY IF EXISTS "page lifecycle event governed read" ON public.page_lifecycle_events;
CREATE POLICY "page lifecycle event governed read"
  ON public.page_lifecycle_events FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(company_id, auth.uid())
      AND (
        public.has_permission(auth.uid(), 'pages.edit', company_id)
        OR public.has_permission(auth.uid(), 'pages.publish', company_id)
      )
      AND EXISTS (
        SELECT 1
        FROM public.pages p
        WHERE p.id = page_lifecycle_events.page_id
          AND p.company_id = page_lifecycle_events.company_id
      )
    )
  );

-- Authenticated clients may read a public version, but may read a draft/review page or any
-- version only with explicit page authority. Anonymous clients receive only the narrow
-- published_pages projection above; raw page/version reads are revoked. Browser writes are
-- revoked and no legacy write policy is left in place; security-definer functions below own
-- the write transaction.
REVOKE INSERT, UPDATE, DELETE ON public.pages FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.page_versions FROM authenticated;

DROP POLICY IF EXISTS "pages_auth_select_published_or_member" ON public.pages;
DROP POLICY IF EXISTS "pages_auth_select_published_or_governed_member" ON public.pages;
CREATE POLICY "pages_auth_select_published_or_governed_member" ON public.pages
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(company_id, auth.uid())
      AND (
        public.has_permission(auth.uid(), 'pages.edit', company_id)
        OR public.has_permission(auth.uid(), 'pages.publish', company_id)
      )
    )
  );

DROP POLICY IF EXISTS "pages_member_insert" ON public.pages;
DROP POLICY IF EXISTS "pages_member_update" ON public.pages;
DROP POLICY IF EXISTS "pages_member_delete" ON public.pages;

DROP POLICY IF EXISTS "page_versions_auth_select" ON public.page_versions;
DROP POLICY IF EXISTS "page_versions_auth_select_public_or_governed" ON public.page_versions;
CREATE POLICY "page_versions_auth_select_public_or_governed" ON public.page_versions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND (
          public.has_role(auth.uid(), 'super_admin'::public.app_role)
          OR (
            public.is_company_member(p.company_id, auth.uid())
            AND (
              public.has_permission(auth.uid(), 'pages.edit', p.company_id)
              OR public.has_permission(auth.uid(), 'pages.publish', p.company_id)
            )
          )
        )
    )
  );
DROP POLICY IF EXISTS "page_versions_member_insert" ON public.page_versions;

-- This is intentionally a structural second boundary rather than a copy of the React schema.
-- The server validates the complete typed registry; direct RPC callers cannot smuggle raw
-- shortcode/form payloads or arbitrary executable block types through the persistence layer.
CREATE OR REPLACE FUNCTION public.assert_governed_page_blocks(_blocks jsonb)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF jsonb_typeof(_blocks) <> 'array' OR jsonb_array_length(_blocks) > 200 THEN
    RAISE EXCEPTION 'page_blocks_invalid' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(_blocks) AS element(block)
    WHERE jsonb_typeof(block) <> 'object'
      OR jsonb_typeof(block->'id') <> 'string'
      OR char_length(block->>'id') < 1
      OR jsonb_typeof(block->'type') <> 'string'
      OR block->>'type' NOT IN ('hero', 'richText', 'featureGrid', 'servicesList', 'staffList', 'gallery', 'faq', 'cta', 'bookingWidget')
      OR jsonb_typeof(block->'props') <> 'object'
  ) THEN
    RAISE EXCEPTION 'page_blocks_invalid' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_page_draft_for_editor(
  _company_id uuid,
  _slug text,
  _title text,
  _blocks jsonb,
  _seo jsonb,
  _operation_id uuid
)
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  status text,
  operation_version integer,
  latest_version_id uuid,
  latest_version_no integer,
  published_version_id uuid,
  published_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  page_row public.pages%ROWTYPE;
  version_row public.page_versions%ROWTYPE;
  event_row public.page_lifecycle_events%ROWTYPE;
  fingerprint text;
  normalized_slug text;
  normalized_title text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'page_create_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_slug := lower(btrim(coalesce(_slug, '')));
  normalized_title := btrim(coalesce(_title, ''));
  IF normalized_slug !~ '^[a-z0-9][a-z0-9-]{0,119}$'
    OR normalized_slug IN ('api', 'auth', 'book')
    OR char_length(normalized_title) NOT BETWEEN 1 AND 120
    OR jsonb_typeof(coalesce(_seo, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'page_create_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM public.assert_governed_page_blocks(_blocks);
  fingerprint := md5(normalized_slug || '|' || normalized_title || '|' || _blocks::text || '|' || coalesce(_seo, '{}'::jsonb)::text);

  PERFORM pg_advisory_xact_lock(hashtextextended('que:page-create:' || _company_id::text || ':' || normalized_slug, 0));
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(_company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'pages.edit', _company_id)
    )
  ) THEN
    RAISE EXCEPTION 'page_create_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO event_row FROM public.page_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF event_row.actor_id <> auth.uid()
      OR event_row.company_id <> _company_id
      OR event_row.command <> 'create_draft'
      OR event_row.payload_fingerprint <> fingerprint THEN
      RAISE EXCEPTION 'page_create_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO page_row FROM public.pages WHERE pages.id = event_row.page_id;
    SELECT * INTO version_row FROM public.page_versions WHERE page_versions.id = event_row.version_id;
    IF NOT FOUND OR page_row.company_id <> _company_id OR version_row.page_id <> page_row.id THEN
      RAISE EXCEPTION 'page_create_replay_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
      version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
    RETURN;
  END IF;

  INSERT INTO public.pages (company_id, slug, title, status, seo, operation_version)
  VALUES (_company_id, normalized_slug, normalized_title, 'draft', coalesce(_seo, '{}'::jsonb), 1)
  RETURNING * INTO page_row;

  INSERT INTO public.page_versions (page_id, version_no, blocks, seo, note, created_by)
  VALUES (page_row.id, 1, _blocks, coalesce(_seo, '{}'::jsonb), 'Initial governed draft', auth.uid())
  RETURNING * INTO version_row;

  INSERT INTO public.page_lifecycle_events (
    page_id, company_id, actor_id, operation_id, command, payload_fingerprint, version_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    page_row.id, page_row.company_id, auth.uid(), _operation_id, 'create_draft', fingerprint, version_row.id,
    NULL, 'draft', 0, page_row.operation_version
  );

  RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
    version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_page_draft_for_editor(
  _page_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _title text,
  _blocks jsonb,
  _seo jsonb,
  _note text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  status text,
  operation_version integer,
  latest_version_id uuid,
  latest_version_no integer,
  published_version_id uuid,
  published_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  page_row public.pages%ROWTYPE;
  version_row public.page_versions%ROWTYPE;
  event_row public.page_lifecycle_events%ROWTYPE;
  fingerprint text;
  normalized_title text;
  normalized_note text;
  previous_page_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'page_save_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_title := btrim(coalesce(_title, ''));
  normalized_note := NULLIF(btrim(coalesce(_note, '')), '');
  IF _expected_version < 1
    OR char_length(normalized_title) NOT BETWEEN 1 AND 120
    OR (normalized_note IS NOT NULL AND char_length(normalized_note) > 200)
    OR jsonb_typeof(coalesce(_seo, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'page_save_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM public.assert_governed_page_blocks(_blocks);
  fingerprint := md5(normalized_title || '|' || _blocks::text || '|' || coalesce(_seo, '{}'::jsonb)::text || '|' || coalesce(normalized_note, ''));

  PERFORM pg_advisory_xact_lock(hashtextextended('que:page-save:' || _page_id::text, 0));
  SELECT * INTO page_row FROM public.pages WHERE pages.id = _page_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'page_save_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(page_row.company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'pages.edit', page_row.company_id)
    )
  ) THEN
    RAISE EXCEPTION 'page_save_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO event_row FROM public.page_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF event_row.page_id <> _page_id
      OR event_row.actor_id <> auth.uid()
      OR event_row.command <> 'save_draft'
      OR event_row.payload_fingerprint <> fingerprint THEN
      RAISE EXCEPTION 'page_save_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO version_row FROM public.page_versions WHERE page_versions.id = event_row.version_id;
    IF NOT FOUND OR version_row.page_id <> page_row.id THEN
      RAISE EXCEPTION 'page_save_replay_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
      version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
    RETURN;
  END IF;

  IF _expected_version <> page_row.operation_version THEN
    RAISE EXCEPTION 'page_save_version_conflict' USING ERRCODE = '40001';
  END IF;
  IF page_row.status NOT IN ('draft', 'published') THEN
    RAISE EXCEPTION 'page_save_invalid_state' USING ERRCODE = '22023';
  END IF;
  previous_page_status := page_row.status;

  INSERT INTO public.page_versions (page_id, version_no, blocks, seo, note, created_by)
  SELECT page_row.id, coalesce(max(version_no), 0) + 1, _blocks, coalesce(_seo, '{}'::jsonb), normalized_note, auth.uid()
  FROM public.page_versions
  WHERE page_id = page_row.id
  RETURNING * INTO version_row;

  UPDATE public.pages p
  SET title = normalized_title,
      seo = coalesce(_seo, '{}'::jsonb),
      status = 'draft',
      scheduled_for = NULL,
      scheduled_version_id = NULL,
      operation_version = p.operation_version + 1
  WHERE p.id = page_row.id
  RETURNING * INTO page_row;

  INSERT INTO public.page_lifecycle_events (
    page_id, company_id, actor_id, operation_id, command, payload_fingerprint, version_id,
    previous_status, next_status, previous_version, next_version
  ) VALUES (
    page_row.id, page_row.company_id, auth.uid(), _operation_id, 'save_draft', fingerprint, version_row.id,
    previous_page_status, 'draft', _expected_version, page_row.operation_version
  );

  RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
    version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_page_for_governed_publication(
  _page_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _command text,
  _reason text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  status text,
  operation_version integer,
  latest_version_id uuid,
  latest_version_no integer,
  published_version_id uuid,
  published_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  page_row public.pages%ROWTYPE;
  version_row public.page_versions%ROWTYPE;
  event_row public.page_lifecycle_events%ROWTYPE;
  required_permission text;
  next_page_status text;
  normalized_reason text;
  fingerprint text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'page_transition_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_reason := NULLIF(btrim(coalesce(_reason, '')), '');
  IF _expected_version < 1
    OR _command NOT IN ('submit_for_review', 'return_to_draft', 'publish_reviewed')
    OR (_command = 'return_to_draft' AND (normalized_reason IS NULL OR char_length(normalized_reason) > 500))
    OR (_command <> 'return_to_draft' AND normalized_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'page_transition_invalid' USING ERRCODE = '22023';
  END IF;
  fingerprint := md5(_command || '|' || coalesce(normalized_reason, ''));

  PERFORM pg_advisory_xact_lock(hashtextextended('que:page-transition:' || _page_id::text, 0));
  SELECT * INTO page_row FROM public.pages WHERE pages.id = _page_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'page_transition_not_found' USING ERRCODE = 'P0002';
  END IF;
  required_permission := CASE WHEN _command = 'submit_for_review' THEN 'pages.edit' ELSE 'pages.publish' END;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(page_row.company_id, auth.uid())
      AND public.has_permission(auth.uid(), required_permission, page_row.company_id)
    )
  ) THEN
    RAISE EXCEPTION 'page_transition_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO event_row FROM public.page_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF event_row.page_id <> _page_id
      OR event_row.actor_id <> auth.uid()
      OR event_row.command <> _command
      OR event_row.payload_fingerprint <> fingerprint THEN
      RAISE EXCEPTION 'page_transition_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO version_row FROM public.page_versions WHERE page_versions.id = event_row.version_id;
    IF NOT FOUND OR version_row.page_id <> page_row.id THEN
      RAISE EXCEPTION 'page_transition_replay_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
      version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
    RETURN;
  END IF;

  IF _expected_version <> page_row.operation_version THEN
    RAISE EXCEPTION 'page_transition_version_conflict' USING ERRCODE = '40001';
  END IF;
  IF (_command = 'submit_for_review' AND page_row.status = 'draft')
    OR (_command IN ('return_to_draft', 'publish_reviewed') AND page_row.status = 'in_review') THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'page_transition_invalid_state' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO version_row
  FROM public.page_versions
  WHERE page_id = page_row.id
  ORDER BY version_no DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'page_transition_version_missing' USING ERRCODE = 'P0001';
  END IF;

  next_page_status := CASE
    WHEN _command = 'submit_for_review' THEN 'in_review'
    WHEN _command = 'return_to_draft' THEN 'draft'
    ELSE 'published'
  END;

  UPDATE public.pages p
  SET status = next_page_status,
      published_version_id = CASE WHEN _command = 'publish_reviewed' THEN version_row.id ELSE p.published_version_id END,
      published_at = CASE WHEN _command = 'publish_reviewed' THEN now() ELSE p.published_at END,
      scheduled_for = NULL,
      scheduled_version_id = NULL,
      operation_version = p.operation_version + 1
  WHERE p.id = page_row.id
  RETURNING * INTO page_row;

  INSERT INTO public.page_lifecycle_events (
    page_id, company_id, actor_id, operation_id, command, payload_fingerprint, version_id,
    previous_status, next_status, previous_version, next_version, reason
  ) VALUES (
    page_row.id, page_row.company_id, auth.uid(), _operation_id, _command, fingerprint, version_row.id,
    CASE WHEN _command = 'submit_for_review' THEN 'draft' ELSE 'in_review' END,
    next_page_status, _expected_version, page_row.operation_version, normalized_reason
  );

  RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
    version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_page_draft_for_editor(uuid, text, text, jsonb, jsonb, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_page_draft_for_editor(uuid, integer, uuid, text, jsonb, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_page_for_governed_publication(uuid, integer, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_page_draft_for_editor(uuid, text, text, jsonb, jsonb, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_page_draft_for_editor(uuid, integer, uuid, text, jsonb, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transition_page_for_governed_publication(uuid, integer, uuid, text, text) TO authenticated, service_role;
