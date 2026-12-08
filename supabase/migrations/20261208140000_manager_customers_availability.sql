CREATE FUNCTION public.get_manager_customer_bookings(_company_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;
  RETURN (
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM public.bookings b
        WHERE b.company_id = _company_id AND (scope.scope = 'company' OR b.location_id = scope.location_id)),
      'rows', coalesce(jsonb_agg(to_jsonb(page) ORDER BY scheduled_at DESC, id), '[]'::jsonb)
    )
    FROM (
      SELECT b.id, b.customer_name, b.customer_email, b.customer_phone, b.customer_account_id,
        b.scheduled_at, b.status, s.name AS "serviceName", p.display_name AS "staffName"
      FROM public.bookings b
      LEFT JOIN public.services s ON s.company_id = b.company_id AND s.id = b.service_id
      LEFT JOIN public.staff_members p ON p.company_id = b.company_id AND p.id = b.staff_id
      WHERE b.company_id = _company_id AND (scope.scope = 'company' OR b.location_id = scope.location_id)
      ORDER BY b.scheduled_at DESC, b.id LIMIT 5000
    ) page
  );
END;
$$;

CREATE FUNCTION public.get_manager_availability_inputs(_company_id uuid, _staff_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
  today date;
  from_time timestamptz;
  through_time timestamptz;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.staff_members p WHERE p.id = _staff_id AND p.company_id = _company_id
      AND (scope.scope = 'company' OR p.location_id = scope.location_id)
  ) THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;
  today := (statement_timestamp() AT TIME ZONE coalesce(scope.timezone, 'UTC'))::date;
  from_time := today::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');
  through_time := (today + 61)::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');

  RETURN jsonb_build_object(
    'weekly', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'weekday', weekday, 'start', start_time, 'end', end_time)
        ORDER BY weekday, start_time) FROM public.staff_availability WHERE staff_id = _staff_id
    ), '[]'::jsonb),
    'companyHours', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'weekday', weekday, 'start', start_time, 'end', end_time)
        ORDER BY weekday, start_time) FROM public.company_business_hours WHERE company_id = _company_id
    ), '[]'::jsonb),
    'overrides', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'day', override_date, 'closed', is_closed,
        'start', start_time, 'end', end_time) ORDER BY override_date)
      FROM public.staff_hour_overrides WHERE staff_id = _staff_id AND override_date BETWEEN today AND today + 60
    ), '[]'::jsonb),
    'timeOff', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'startsAt', starts_at, 'endsAt', ends_at)
        ORDER BY starts_at) FROM public.staff_time_off WHERE staff_id = _staff_id
          AND ends_at >= from_time AND starts_at < through_time
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_customer_bookings(uuid), public.get_manager_availability_inputs(uuid, uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_manager_customer_bookings(uuid), public.get_manager_availability_inputs(uuid, uuid)
  TO authenticated;
