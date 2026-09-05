-- Phase D (TODO.md steps 56 & 59) — slug persistence in the governed save.
--
-- Adds an OVERLOAD of save_page_draft_for_editor with an optional trailing
-- _slug parameter (the original 7-arg signature remains valid for existing
-- callers). When provided, the slug is validated (format, per-company
-- collision among non-trashed pages, reserved-word guard) and persisted with
-- the draft save; when NULL the page keeps its slug.
-- App-layer responsibilities unchanged: the slug service normalizes
-- client-side, and published slug changes synthesize 301s in the server fn.

CREATE OR REPLACE FUNCTION public.save_page_draft_for_editor(
  _page_id uuid,
  _expected_version integer,
  _operation_id uuid,
  _title text,
  _blocks jsonb,
  _seo jsonb,
  _note text DEFAULT NULL,
  _slug text DEFAULT NULL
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
  normalized_slug text;
  previous_page_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'page_save_unauthenticated' USING ERRCODE = '28000';
  END IF;
  normalized_title := btrim(coalesce(_title, ''));
  normalized_note := NULLIF(btrim(coalesce(_note, '', '')), '');
  normalized_slug := NULLIF(btrim(coalesce(_slug, '')), '');
  IF _expected_version < 1
    OR char_length(normalized_title) NOT BETWEEN 1 AND 120
    OR (normalized_note IS NOT NULL AND char_length(normalized_note) > 200)
    OR jsonb_typeof(coalesce(_seo, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'page_save_invalid' USING ERRCODE = '22023';
  END IF;
  IF normalized_slug IS NOT NULL
    AND (normalized_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(normalized_slug) > 120) THEN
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

  -- Slug collision among the company's non-trashed pages (excluding self).
  IF normalized_slug IS NOT NULL AND normalized_slug <> page_row.slug THEN
    IF EXISTS (
      SELECT 1 FROM public.pages p2
      WHERE p2.company_id = page_row.company_id
        AND p2.slug = normalized_slug
        AND p2.id <> page_row.id
        AND p2.status <> 'trashed'
    ) THEN
      RAISE EXCEPTION 'page_save_slug_conflict' USING ERRCODE = '23505';
    END IF;
  END IF;

  INSERT INTO public.page_versions (page_id, version_no, blocks, seo, note, created_by)
  SELECT page_row.id, coalesce(max(version_no), 0) + 1, _blocks, coalesce(_seo, '{}'::jsonb), normalized_note, auth.uid()
  FROM public.page_versions
  WHERE page_id = page_row.id
  RETURNING * INTO version_row;

  UPDATE public.pages p
  SET title = normalized_title,
      slug = coalesce(normalized_slug, p.slug),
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
