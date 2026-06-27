CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON public.analytics_events (created_at);
CREATE INDEX IF NOT EXISTS platform_errors_occurred_at_idx ON public.platform_errors (occurred_at);

CREATE OR REPLACE FUNCTION public.prune_observability(
  _analytics_days int DEFAULT 90,
  _errors_days int DEFAULT 30,
  _notifications_days int DEFAULT 90
)
RETURNS TABLE(table_name text, deleted_rows bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n bigint;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.analytics_events
   WHERE created_at < now() - make_interval(days => _analytics_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  table_name := 'analytics_events'; deleted_rows := n; RETURN NEXT;

  DELETE FROM public.platform_errors
   WHERE occurred_at < now() - make_interval(days => _errors_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  table_name := 'platform_errors'; deleted_rows := n; RETURN NEXT;

  DELETE FROM public.notification_log
   WHERE created_at < now() - make_interval(days => _notifications_days);
  GET DIAGNOSTICS n = ROW_COUNT;
  table_name := 'notification_log'; deleted_rows := n; RETURN NEXT;

  RETURN;
END $$;

REVOKE ALL ON FUNCTION public.prune_observability(int, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_observability(int, int, int) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_observability(int, int, int) TO authenticated;