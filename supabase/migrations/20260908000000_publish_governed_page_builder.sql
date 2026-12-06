-- Phase 5 / Phase E builder publication pipeline (TODO.md step 96).
-- Atomically snapshots the page version, bumps operation_version/render_version,
-- updates status to 'published', updates published_version_id, and writes an
-- immutable page_lifecycle_event with replay protection.

CREATE OR REPLACE FUNCTION public."publish_governed_page_builder_atomic"(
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
  next_vno integer;
  fingerprint text;
  normalized_title text;
  normalized_note text;
  previous_page_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'page_publish_unauthenticated' USING ERRCODE = '28000';
  END IF;

  normalized_title := btrim(coalesce(_title, ''));
  normalized_note := NULLIF(btrim(coalesce(_note, '')), '');

  IF _expected_version < 1
    OR char_length(normalized_title) NOT BETWEEN 1 AND 120
    OR (normalized_note IS NOT NULL AND char_length(normalized_note) > 200)
    OR jsonb_typeof(coalesce(_seo, '{}'::jsonb)) <> 'object'
    OR jsonb_typeof(_blocks) <> 'array' THEN
    RAISE EXCEPTION 'page_publish_invalid' USING ERRCODE = '22023';
  END IF;

  fingerprint := md5('publish_builder|' || normalized_title || '|' || _blocks::text || '|' || coalesce(_seo, '{}'::jsonb)::text || '|' || coalesce(normalized_note, ''));

  PERFORM pg_advisory_xact_lock(hashtextextended('que:page-publish:' || _page_id::text, 0));

  SELECT * INTO page_row FROM public.pages WHERE pages.id = _page_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'page_publish_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR (
      public.is_company_member(page_row.company_id, auth.uid())
      AND public.has_permission(auth.uid(), 'pages.publish', page_row.company_id)
    )
  ) THEN
    RAISE EXCEPTION 'page_publish_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Idempotency / replay protection
  SELECT * INTO event_row FROM public.page_lifecycle_events WHERE operation_id = _operation_id;
  IF FOUND THEN
    IF event_row.page_id <> _page_id
      OR event_row.actor_id <> auth.uid()
      OR event_row.command <> 'publish_reviewed'
      OR event_row.payload_fingerprint <> fingerprint THEN
      RAISE EXCEPTION 'page_publish_operation_conflict' USING ERRCODE = '23505';
    END IF;
    SELECT * INTO version_row FROM public.page_versions WHERE page_versions.id = event_row.version_id;
    IF NOT FOUND OR version_row.page_id <> page_row.id THEN
      RAISE EXCEPTION 'page_publish_replay_inconsistent' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
      version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
    RETURN;
  END IF;

  -- Optimistic concurrency check
  IF _expected_version <> page_row.operation_version THEN
    RAISE EXCEPTION 'page_publish_version_conflict' USING ERRCODE = '40001';
  END IF;

  previous_page_status := page_row.status;

  -- Determine next version number monotonically
  SELECT coalesce(max(version_no), 0) + 1 INTO next_vno
  FROM public.page_versions
  WHERE page_id = page_row.id;

  -- Insert snapshot revision
  INSERT INTO public.page_versions (
    page_id, version_no, blocks, seo, note, created_by
  ) VALUES (
    page_row.id, next_vno, _blocks, coalesce(_seo, '{}'::jsonb), coalesce(normalized_note, 'Published from page builder'), auth.uid()
  )
  RETURNING * INTO version_row;

  -- Atomically bump operation_version (render_version) and set status = published
  UPDATE public.pages p
  SET title = normalized_title,
      seo = coalesce(_seo, p.seo),
      status = 'published',
      published_version_id = version_row.id,
      published_at = now(),
      scheduled_for = NULL,
      scheduled_version_id = NULL,
      operation_version = p.operation_version + 1,
      updated_at = now()
  WHERE p.id = page_row.id
  RETURNING * INTO page_row;

  -- Append immutable event record
  INSERT INTO public.page_lifecycle_events (
    page_id, company_id, actor_id, operation_id, command, payload_fingerprint, version_id,
    previous_status, next_status, previous_version, next_version, reason
  ) VALUES (
    page_row.id, page_row.company_id, auth.uid(), _operation_id, 'publish_reviewed', fingerprint, version_row.id,
    previous_page_status, 'published', _expected_version, page_row.operation_version, normalized_note
  );

  RETURN QUERY SELECT page_row.id, page_row.slug, page_row.title, page_row.status, page_row.operation_version,
    version_row.id, version_row.version_no, page_row.published_version_id, page_row.published_at, page_row.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public."publish_governed_page_builder_atomic"(uuid, integer, uuid, text, jsonb, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public."publish_governed_page_builder_atomic"(uuid, integer, uuid, text, jsonb, jsonb, text) TO authenticated, service_role;
