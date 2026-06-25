
-- Phase 1: CMS scheduling + version history --------------------------------

ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS scheduled_version_id uuid REFERENCES public.page_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

ALTER TABLE public.page_versions
  ADD COLUMN IF NOT EXISTS note text;

CREATE INDEX IF NOT EXISTS page_versions_page_id_version_no_idx
  ON public.page_versions (page_id, version_no DESC);

CREATE INDEX IF NOT EXISTS pages_scheduled_for_idx
  ON public.pages (scheduled_for)
  WHERE status = 'scheduled';

-- Convenience view: published pages joined with their published version.
CREATE OR REPLACE VIEW public.published_pages AS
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
WHERE p.status = 'published';

GRANT SELECT ON public.published_pages TO anon, authenticated;

-- Promote any due scheduled pages. Called from the existing reminders cron.
CREATE OR REPLACE FUNCTION public.promote_scheduled_pages()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  promoted integer;
BEGIN
  WITH due AS (
    SELECT id, scheduled_version_id
    FROM public.pages
    WHERE status = 'scheduled'
      AND scheduled_for IS NOT NULL
      AND scheduled_for <= now()
      AND scheduled_version_id IS NOT NULL
  )
  UPDATE public.pages p
     SET status = 'published',
         published_version_id = d.scheduled_version_id,
         published_at = now(),
         scheduled_for = NULL,
         scheduled_version_id = NULL
    FROM due d
   WHERE p.id = d.id;
  GET DIAGNOSTICS promoted = ROW_COUNT;
  RETURN promoted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.promote_scheduled_pages() TO service_role;
