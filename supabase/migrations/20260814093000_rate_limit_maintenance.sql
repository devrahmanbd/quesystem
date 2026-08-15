-- Rate-limit checks must remain O(1) upserts. Retention is handled separately so
-- every public request no longer scans/deletes historical windows.

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _bucket text, _key text, _limit int, _window_seconds int
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ws timestamptz := date_trunc('second', now())
    - (extract(epoch from now())::int % _window_seconds) * interval '1 second';
  current_hits int;
BEGIN
  IF _limit < 1 OR _window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit configuration.' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.rate_limits(bucket, key, window_start, hits)
  VALUES (_bucket, _key, ws, 1)
  ON CONFLICT (bucket, key, window_start)
  DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO current_hits;
  RETURN current_hits <= _limit;
END $$;

CREATE OR REPLACE FUNCTION public.cleanup_rate_limits(_retention interval DEFAULT interval '2 days')
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  removed bigint;
BEGIN
  DELETE FROM public.rate_limits WHERE window_start < now() - _retention;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION public.cleanup_rate_limits(interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_rate_limits(interval) TO service_role;

-- Self-hosted Supabase commonly includes pg_cron. Schedule this only when the
-- extension exists; managed environments can invoke the function externally.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'que-rate-limit-cleanup';
    PERFORM cron.schedule(
      'que-rate-limit-cleanup',
      '17 * * * *',
      'SELECT public.cleanup_rate_limits(interval ''2 days'')'
    );
  END IF;
EXCEPTION WHEN undefined_table OR undefined_function THEN
  -- pg_cron is optional; deployment monitoring verifies the schedule when used.
  NULL;
END $$;
