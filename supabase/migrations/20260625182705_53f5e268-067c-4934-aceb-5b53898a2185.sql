
REVOKE SELECT ON public.companies FROM anon;
GRANT SELECT (
  id, slug, name, tagline, description, logo_url, hero_image_url,
  accent_color, secondary_color, font_heading, font_body, custom_css,
  custom_domain, template_key, timezone, default_currency, address,
  email, phone, is_published, created_at, updated_at
) ON public.companies TO anon;

REVOKE SELECT, UPDATE ON public.staff_calendar_connections FROM authenticated;
GRANT SELECT (
  id, company_id, staff_id, provider, google_email, calendar_id,
  sync_status, last_sync_at, last_sync_error, last_sync_event_count,
  token_expires_at, created_at, updated_at
) ON public.staff_calendar_connections TO authenticated;
GRANT UPDATE (
  calendar_id, sync_status, last_sync_at, last_sync_error, last_sync_event_count
) ON public.staff_calendar_connections TO authenticated;

REVOKE SELECT, UPDATE ON public.external_calendar_feeds FROM authenticated;
GRANT SELECT (
  id, company_id, staff_id, label, kind, url, username, etag, busy_blocks,
  sync_status, last_sync_at, last_sync_error, last_event_count,
  writable, caldav_home, created_at, updated_at
) ON public.external_calendar_feeds TO authenticated;
GRANT UPDATE (
  label, url, username, sync_status, last_sync_at, last_sync_error,
  last_event_count, writable, caldav_home, etag, busy_blocks
) ON public.external_calendar_feeds TO authenticated;

DROP POLICY IF EXISTS "gallery public read" ON public.gallery_items;
CREATE POLICY "gallery public read" ON public.gallery_items
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.companies c
                 WHERE c.id = gallery_items.company_id
                   AND c.is_published = true
                   AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "services public read" ON public.services;
CREATE POLICY "services public read" ON public.services
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.companies c
                 WHERE c.id = services.company_id
                   AND c.is_published = true
                   AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "availability public read" ON public.staff_availability;
CREATE POLICY "availability public read" ON public.staff_availability
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.staff_members s
                 JOIN public.companies c ON c.id = s.company_id
                 WHERE s.id = staff_availability.staff_id
                   AND c.is_published = true
                   AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "Public can read staff overrides for booking" ON public.staff_hour_overrides;
CREATE POLICY "Public can read staff overrides for booking" ON public.staff_hour_overrides
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.staff_members s
                 JOIN public.companies c ON c.id = s.company_id
                 WHERE s.id = staff_hour_overrides.staff_id
                   AND c.is_published = true
                   AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS navigation_anon_select ON public.navigation;
DROP POLICY IF EXISTS navigation_auth_select ON public.navigation;
CREATE POLICY navigation_public_select ON public.navigation
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.companies c
                 WHERE c.id = navigation.company_id
                   AND c.is_published = true
                   AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "forms public read active" ON public.forms;
CREATE POLICY "forms public read active" ON public.forms
  FOR SELECT TO anon, authenticated
  USING (is_active = true
         AND EXISTS (SELECT 1 FROM public.companies c
                     WHERE c.id = forms.company_id
                       AND c.is_published = true
                       AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "public read enabled routing forms" ON public.routing_forms;
CREATE POLICY "public read enabled routing forms" ON public.routing_forms
  FOR SELECT TO anon, authenticated
  USING (enabled = true
         AND EXISTS (SELECT 1 FROM public.companies c
                     WHERE c.id = routing_forms.company_id
                       AND c.is_published = true
                       AND c.is_suspended IS NOT TRUE));

DROP POLICY IF EXISTS "public can join waitlist" ON public.waitlist;
CREATE POLICY "public can join waitlist" ON public.waitlist
  FOR INSERT TO anon, authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.companies c
                      WHERE c.id = waitlist.company_id
                        AND c.is_published = true
                        AND c.is_suspended IS NOT TRUE));
