CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

CREATE OR REPLACE VIEW public.db_query_hotspots AS
SELECT
  md5(s.query)                                       AS query_hash,
  left(s.query, 240)                                 AS query_preview,
  s.calls                                            AS calls,
  round(s.total_exec_time::numeric, 2)               AS total_ms,
  round(s.mean_exec_time::numeric, 2)                AS mean_ms,
  round(s.max_exec_time::numeric, 2)                 AS max_ms,
  round((s.total_exec_time / NULLIF(s.calls,0))::numeric, 2) AS per_call_ms,
  s.rows                                             AS row_count,
  s.shared_blks_hit                                  AS cache_hits,
  s.shared_blks_read                                 AS disk_reads
FROM pg_stat_statements s
WHERE s.query NOT ILIKE '%pg_stat_statements%'
  AND s.query NOT ILIKE '%information_schema%'
ORDER BY s.total_exec_time DESC;

REVOKE ALL ON public.db_query_hotspots FROM PUBLIC;
REVOKE ALL ON public.db_query_hotspots FROM anon, authenticated;
GRANT SELECT ON public.db_query_hotspots TO service_role;

CREATE OR REPLACE FUNCTION public.get_db_hotspots(_limit int DEFAULT 25)
RETURNS TABLE (
  query_hash text, query_preview text, calls bigint,
  total_ms numeric, mean_ms numeric, max_ms numeric,
  per_call_ms numeric, row_count bigint,
  cache_hits bigint, disk_reads bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT * FROM public.db_query_hotspots LIMIT _limit;
END $$;

REVOKE ALL ON FUNCTION public.get_db_hotspots(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_db_hotspots(int) TO authenticated;

CREATE OR REPLACE FUNCTION public.reset_db_hotspots()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_stat_statements_reset();
END $$;

REVOKE ALL ON FUNCTION public.reset_db_hotspots() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_db_hotspots() TO authenticated;