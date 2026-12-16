CREATE FUNCTION public.get_manager_directory(_company_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  scope record;
BEGIN
  SELECT * INTO scope FROM public.get_my_manager_scope() m WHERE m.company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'manager_scope_required' USING ERRCODE = '42501'; END IF;

  RETURN (
    WITH professionals AS MATERIALIZED (
      SELECT p.id, p.display_name, p.title, p.user_id = c.owner_id AS is_owner
      FROM public.staff_members p JOIN public.companies c ON c.id = p.company_id
      WHERE p.company_id = _company_id AND (scope.scope = 'company' OR p.location_id = scope.location_id)
    ),
    catalogue AS (
      SELECT s.id, s.name, s.description, s.duration_minutes, s.price_cents, s.currency, s.is_active,
        (
          SELECT count(*) FROM professionals p
          WHERE cardinality(coalesce(s.assigned_staff_ids, '{}'::uuid[])) = 0 OR p.id = ANY(s.assigned_staff_ids)
        ) AS professionals
      FROM public.services s
      WHERE s.company_id = _company_id
        AND (scope.scope = 'company' OR s.location_id IS NULL OR s.location_id = scope.location_id)
    )
    SELECT jsonb_build_object(
      'team', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.display_name, 'title', p.title, 'owner', coalesce(p.is_owner, false)
        ) ORDER BY p.display_name, p.id) FROM professionals p
      ), '[]'::jsonb),
      'services', coalesce((
        SELECT jsonb_agg(to_jsonb(s) ORDER BY s.name, s.id) FROM catalogue s
      ), '[]'::jsonb)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_manager_directory(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_manager_directory(uuid) TO authenticated;
