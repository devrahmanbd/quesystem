
CREATE OR REPLACE FUNCTION public.get_experiment_metrics(_days int DEFAULT 30)
RETURNS TABLE(
  ab_variant text,
  event_type text,
  event_id text,
  page text,
  n bigint,
  visitors bigint,
  first_seen timestamptz,
  last_seen timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    COALESCE(NULLIF(ae.props->>'ab_variant',''),'unknown') AS ab_variant,
    ae.event_type,
    COALESCE(NULLIF(ae.props->>'id',''), NULLIF(ae.props->>'depth',''), '') AS event_id,
    COALESCE(NULLIF(ae.path,''),'') AS page,
    COUNT(*)::bigint AS n,
    COUNT(DISTINCT NULLIF(ae.props->>'visitor_id',''))::bigint AS visitors,
    MIN(ae.created_at) AS first_seen,
    MAX(ae.created_at) AS last_seen
  FROM public.analytics_events ae
  WHERE ae.created_at >= now() - make_interval(days => _days)
    AND ae.event_type IN ('cta_click','scroll_depth','pricing_engage','page_view')
  GROUP BY 1,2,3,4
  ORDER BY n DESC
  LIMIT 5000;
END $$;

REVOKE ALL ON FUNCTION public.get_experiment_metrics(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_experiment_metrics(int) TO authenticated;
