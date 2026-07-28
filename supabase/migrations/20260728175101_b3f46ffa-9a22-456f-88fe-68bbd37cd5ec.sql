
ALTER TABLE public.pages ADD COLUMN IF NOT EXISTS published_at timestamptz;

DROP FUNCTION IF EXISTS public.get_experiment_metrics(uuid, text);
CREATE OR REPLACE FUNCTION public.get_experiment_metrics(_days integer DEFAULT 30)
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
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    COALESCE(props->>'variant', 'control')::text AS ab_variant,
    event_type::text,
    COALESCE(props->>'experiment', '')::text AS event_id,
    COALESCE(path, '')::text AS page,
    count(*)::bigint AS n,
    count(DISTINCT session_id)::bigint AS visitors,
    min(created_at) AS first_seen,
    max(created_at) AS last_seen
  FROM public.analytics_events
  WHERE created_at >= now() - make_interval(days => _days)
  GROUP BY 1,2,3,4
$$;
REVOKE ALL ON FUNCTION public.get_experiment_metrics(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_experiment_metrics(integer) TO authenticated, service_role;
