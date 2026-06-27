
CREATE TABLE IF NOT EXISTS public.observability_prune_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  analytics_deleted bigint NOT NULL DEFAULT 0,
  errors_deleted bigint NOT NULL DEFAULT 0,
  notifications_deleted bigint NOT NULL DEFAULT 0,
  duration_ms integer NOT NULL DEFAULT 0,
  ok boolean NOT NULL DEFAULT true,
  error text
);

GRANT SELECT ON public.observability_prune_log TO authenticated;
GRANT ALL ON public.observability_prune_log TO service_role;

ALTER TABLE public.observability_prune_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prune log super admin read"
ON public.observability_prune_log FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE INDEX IF NOT EXISTS observability_prune_log_ran_at_idx
  ON public.observability_prune_log (ran_at DESC);

-- Updated prune fn: writes to log
CREATE OR REPLACE FUNCTION public.prune_observability(
  _analytics_days integer DEFAULT 90,
  _errors_days integer DEFAULT 30,
  _notifications_days integer DEFAULT 90
)
RETURNS TABLE(table_name text, deleted_rows bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  n bigint;
  started timestamptz := clock_timestamp();
  a bigint := 0; e bigint := 0; nn bigint := 0;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.analytics_events
   WHERE created_at < now() - make_interval(days => _analytics_days);
  GET DIAGNOSTICS n = ROW_COUNT; a := n;
  table_name := 'analytics_events'; deleted_rows := n; RETURN NEXT;

  DELETE FROM public.platform_errors
   WHERE occurred_at < now() - make_interval(days => _errors_days);
  GET DIAGNOSTICS n = ROW_COUNT; e := n;
  table_name := 'platform_errors'; deleted_rows := n; RETURN NEXT;

  DELETE FROM public.notification_log
   WHERE created_at < now() - make_interval(days => _notifications_days);
  GET DIAGNOSTICS n = ROW_COUNT; nn := n;
  table_name := 'notification_log'; deleted_rows := n; RETURN NEXT;

  INSERT INTO public.observability_prune_log(
    analytics_deleted, errors_deleted, notifications_deleted, duration_ms, ok
  ) VALUES (
    a, e, nn,
    EXTRACT(MILLISECOND FROM (clock_timestamp() - started))::int
      + EXTRACT(SECOND FROM (clock_timestamp() - started))::int * 1000,
    true
  );

  RETURN;
END $function$;

-- Hard cap on analytics_events: prevents unbounded growth if cron fails.
CREATE OR REPLACE FUNCTION public.enforce_analytics_events_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  cap bigint := 10000000; -- 10M rows hard cap
  cur bigint;
  to_delete bigint;
BEGIN
  -- sample only every ~1000 inserts to keep overhead low
  IF (random() * 1000)::int <> 0 THEN
    RETURN NULL;
  END IF;
  SELECT reltuples::bigint INTO cur
    FROM pg_class WHERE oid = 'public.analytics_events'::regclass;
  IF cur > cap THEN
    to_delete := GREATEST((cur - cap), cap / 100); -- trim at least 1%
    DELETE FROM public.analytics_events
     WHERE id IN (
       SELECT id FROM public.analytics_events
        ORDER BY created_at ASC
        LIMIT to_delete
     );
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS analytics_events_cap_trigger ON public.analytics_events;
CREATE TRIGGER analytics_events_cap_trigger
  AFTER INSERT ON public.analytics_events
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.enforce_analytics_events_cap();
