
ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS scheduled_version_id uuid,
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz;

ALTER TABLE public.notification_templates
  ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.promote_scheduled_pages()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE promoted integer;
BEGIN
  WITH upd AS (
    UPDATE public.pages
    SET published_version_id = scheduled_version_id,
        status = 'published',
        scheduled_version_id = NULL,
        scheduled_for = NULL
    WHERE scheduled_for IS NOT NULL
      AND scheduled_for <= now()
      AND scheduled_version_id IS NOT NULL
    RETURNING 1
  )
  SELECT count(*) INTO promoted FROM upd;
  RETURN promoted;
END $$;

CREATE OR REPLACE FUNCTION public.get_experiment_metrics(_company_id uuid, _experiment_key text)
RETURNS TABLE(variant text, impressions bigint, conversions bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    COALESCE(props->>'variant', 'control')::text AS variant,
    count(*) FILTER (WHERE event_type = 'impression')::bigint AS impressions,
    count(*) FILTER (WHERE event_type = 'conversion')::bigint AS conversions
  FROM public.analytics_events
  WHERE tenant_id = _company_id
    AND props->>'experiment' = _experiment_key
  GROUP BY 1
$$;

REVOKE ALL ON FUNCTION public.promote_scheduled_pages() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.promote_scheduled_pages() TO service_role, authenticated;
REVOKE ALL ON FUNCTION public.get_experiment_metrics(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_experiment_metrics(uuid, text) TO authenticated, service_role;
