
-- analytics_events: anon may insert event rows but cannot spoof a user
DROP POLICY IF EXISTS "analytics anon insert" ON public.analytics_events;
CREATE POLICY "analytics anon insert" ON public.analytics_events
  FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- form_submissions: require a real form_id
DROP POLICY IF EXISTS "anon can submit" ON public.form_submissions;
CREATE POLICY "anon can submit" ON public.form_submissions
  FOR INSERT TO anon, authenticated
  WITH CHECK (form_id IS NOT NULL);

-- marketing_leads: cap payload + require email format
DROP POLICY IF EXISTS "Anyone can submit a marketing lead" ON public.marketing_leads;
CREATE POLICY "Anyone can submit a marketing lead" ON public.marketing_leads
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    email IS NOT NULL
    AND char_length(email) <= 320
    AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

-- newsletter_subscribers: must scope to an existing tenant
DROP POLICY IF EXISTS "Anyone can subscribe" ON public.newsletter_subscribers;
CREATE POLICY "Anyone can subscribe" ON public.newsletter_subscribers
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    company_id IS NOT NULL
    AND email IS NOT NULL
    AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

-- platform_errors: anon may report, cannot spoof user
DROP POLICY IF EXISTS "anyone can report errors" ON public.platform_errors;
CREATE POLICY "anyone can report errors" ON public.platform_errors
  FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- routing_submissions: must reference a form
DROP POLICY IF EXISTS "public submit routing" ON public.routing_submissions;
CREATE POLICY "public submit routing" ON public.routing_submissions
  FOR INSERT TO anon, authenticated
  WITH CHECK (form_id IS NOT NULL);

-- support_tickets: signed-in users tie to themselves; anon must omit user_id
DROP POLICY IF EXISTS "anyone can create ticket" ON public.support_tickets;
CREATE POLICY "anyone can create ticket" ON public.support_tickets
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    (auth.uid() IS NULL AND user_id IS NULL AND contact_email IS NOT NULL)
    OR user_id = auth.uid()
  );

-- ------------------------------------------------------------
-- Lock SECURITY DEFINER fns away from anon / PUBLIC
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_db_hotspots(integer)  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reset_db_hotspots()        FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.prune_observability(integer,integer,integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_db_hotspots(integer)   TO authenticated;
GRANT  EXECUTE ON FUNCTION public.reset_db_hotspots()        TO authenticated;
GRANT  EXECUTE ON FUNCTION public.prune_observability(integer,integer,integer) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.enforce_analytics_events_cap() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.system_updates_audit()         FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role)      FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.count_service_bookings(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.has_role(uuid, app_role)      TO authenticated;
GRANT  EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) TO authenticated;
GRANT  EXECUTE ON FUNCTION public.count_service_bookings(uuid, timestamptz, timestamptz) TO authenticated;
