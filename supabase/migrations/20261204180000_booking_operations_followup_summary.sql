-- P1 authorizes direct and delegated owners for a redacted summary. Raw
-- follow-up rows remain subject to the narrower recovery-task RLS policy.
CREATE FUNCTION public.booking_operations_followup_summary(_company_id uuid, _limit integer)
RETURNS TABLE (kind text, total integer, urgent integer, overdue integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() OR NOT (
    EXISTS (
      SELECT 1 FROM public.companies c WHERE c.id = _company_id AND c.owner_id = actor
    ) OR EXISTS (
      SELECT 1 FROM public.company_members m
      WHERE m.company_id = _company_id AND m.user_id = actor AND m.role = 'owner'
    )
  ) THEN
    RAISE EXCEPTION 'Booking operations are unavailable for this company.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT f.kind::text, count(*)::integer,
    count(*) FILTER (WHERE f.priority <= 1)::integer,
    count(*) FILTER (WHERE f.due_at < statement_timestamp())::integer
  FROM (
    SELECT t.kind, t.priority, t.due_at
    FROM public.followup_tasks t
    WHERE t.company_id = _company_id AND t.status IN ('open', 'in_progress')
    ORDER BY t.due_at ASC NULLS LAST, t.id
    LIMIT least(greatest(coalesce(_limit, 100), 1), 100)
  ) f
  GROUP BY f.kind;
END;
$$;

REVOKE ALL ON FUNCTION public.booking_operations_followup_summary(uuid, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.booking_operations_followup_summary(uuid, integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
