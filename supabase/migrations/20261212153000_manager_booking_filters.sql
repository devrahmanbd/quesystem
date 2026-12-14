CREATE FUNCTION public.search_manager_booking_schedule(
  _company_id uuid, _from date, _through date, _page integer, _status public.booking_status,
  _search text, _professional_id uuid
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
  starts timestamptz;
  finishes timestamptz;
  search_term text := nullif(lower(btrim(_search)), '');
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;
  IF _from IS NULL OR _through IS NULL OR _through - _from NOT BETWEEN 0 AND 30
     OR _page IS NULL OR _page NOT BETWEEN 0 AND 10000
     OR length(search_term) > 120 THEN
    RAISE EXCEPTION 'manager_booking_range_invalid' USING ERRCODE = '22023';
  END IF;
  IF _professional_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.staff_members p
    WHERE p.id = _professional_id AND p.company_id = _company_id
      AND (scope.scope = 'company' OR p.location_id = scope.location_id)
  ) THEN
    RETURN jsonb_build_object('total', 0, 'rows', '[]'::jsonb);
  END IF;
  starts := _from::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');
  finishes := (_through + 1)::timestamp AT TIME ZONE coalesce(scope.timezone, 'UTC');

  RETURN (
    WITH scoped_bookings AS MATERIALIZED (
      SELECT b.id, b.scheduled_at, b.status, b.customer_name,
        coalesce(s.name, 'Appointment') AS service, p.display_name AS professional
      FROM public.bookings b
      LEFT JOIN public.services s ON s.id = b.service_id AND s.company_id = b.company_id
      LEFT JOIN public.staff_members p ON p.id = b.staff_id AND p.company_id = b.company_id
      WHERE b.company_id = _company_id AND b.scheduled_at >= starts AND b.scheduled_at < finishes
        AND (scope.scope = 'company' OR b.location_id = scope.location_id)
        AND (_status IS NULL OR b.status = _status)
        AND (_professional_id IS NULL OR b.staff_id = _professional_id
          OR _professional_id = ANY(b.assigned_staff_ids))
        AND (search_term IS NULL
          OR strpos(lower(coalesce(b.customer_name, '')), search_term) > 0
          OR strpos(lower(coalesce(s.name, 'Appointment')), search_term) > 0
          OR strpos(b.id::text, search_term) > 0)
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM scoped_bookings),
      'rows', coalesce((
        SELECT jsonb_agg(to_jsonb(page_rows) ORDER BY scheduled_at, id)
        FROM (SELECT * FROM scoped_bookings ORDER BY scheduled_at, id LIMIT 50 OFFSET (_page * 50)) page_rows
      ), '[]'::jsonb)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_manager_booking_schedule(uuid, date, date, integer, public.booking_status, text, uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.search_manager_booking_schedule(uuid, date, date, integer, public.booking_status, text, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.list_manager_booking_schedule(
  _company_id uuid, _from date, _through date, _page integer DEFAULT 0,
  _status public.booking_status DEFAULT NULL
)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
  SELECT public.search_manager_booking_schedule(_company_id, _from, _through, _page, _status, NULL, NULL);
$$;
