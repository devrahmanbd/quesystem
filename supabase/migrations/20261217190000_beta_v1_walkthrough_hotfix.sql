-- Beta v1 walkthrough hotfix (2026-12-17).
--
-- A. Owner capability drift: production permissions held only 48 keys.
--    calendar.view, workspace.manage, billing.manage and the 2026-11-22
--    reconciliation keys were absent although their migrations are in the
--    ledger, so the route guard denied the owner Settings/Calendar/etc.
--    Re-seed every registry capability and owner grant idempotently.
--    admin.manage stays super-admin-only (never granted to owner).
-- C. Locations read: owners who are not company_members (and whose company
--    is unpublished) could not read their own locations. Add owner read.
-- D. Booking fee: admission never snapshots the service price, so
--    bookings.total_cents stayed 0 and the fee rendered as an em dash.
--    Snapshot at insert (all creation paths) and backfill zero rows from
--    the booked service price. Company timezone: when a company is still
--    on the UTC default and has exactly one location with a real timezone,
--    align the company timezone to that location.

INSERT INTO public.permissions (key, category, description)
VALUES
  ('admin.manage', 'admin', 'Manage platform administration'),
  ('analytics.view', 'analytics', 'View analytics'),
  ('billing.manage', 'billing', 'Manage billing'),
  ('bookings.view', 'bookings', 'View bookings'),
  ('branding.manage', 'branding', 'Manage workspace branding'),
  ('builder.manage', 'builder', 'Manage the page builder'),
  ('calendar.view', 'calendar', 'View calendar'),
  ('cms.manage', 'cms', 'Manage posts'),
  ('communications.manage', 'communications', 'Manage communications'),
  ('coupons.manage', 'coupons', 'Manage coupons'),
  ('developer_keys.manage', 'developers', 'Manage developer keys'),
  ('domains.manage', 'domains', 'Manage domains'),
  ('embeds.manage', 'embeds', 'Manage embeds'),
  ('forms.manage', 'forms', 'Manage forms'),
  ('gallery.manage', 'gallery', 'Manage the media gallery'),
  ('inbox.view', 'inbox', 'View the inbox'),
  ('integrations.manage', 'integrations', 'Manage integrations'),
  ('leads.view', 'leads', 'View leads'),
  ('locations.manage', 'locations', 'Manage locations'),
  ('media.delete', 'media', 'Delete media'),
  ('media.edit', 'media', 'Edit media'),
  ('media.read', 'media', 'Read media'),
  ('media.upload', 'media', 'Upload media'),
  ('meetings.manage', 'meetings', 'Manage meetings'),
  ('menus.manage', 'menus', 'Manage menus'),
  ('newsletter.manage', 'newsletter', 'Manage the newsletter'),
  ('onboarding.view', 'onboarding', 'View onboarding'),
  ('pages.create', 'pages', 'Create pages'),
  ('pages.delete', 'pages', 'Delete pages'),
  ('pages.edit', 'pages', 'Edit pages'),
  ('pages.manage', 'pages', 'Manage pages'),
  ('pages.publish', 'pages', 'Publish pages'),
  ('pages.read', 'pages', 'Read pages'),
  ('payments.manage', 'payments', 'Manage payment providers'),
  ('posts.create', 'posts', 'Create posts'),
  ('posts.delete', 'posts', 'Delete posts'),
  ('posts.edit', 'posts', 'Edit posts'),
  ('posts.publish', 'posts', 'Publish posts'),
  ('posts.read', 'posts', 'Read posts'),
  ('reviews.manage', 'reviews', 'Manage reviews'),
  ('reliability.view', 'reliability', 'View disaster-recovery health'),
  ('security.view', 'security', 'View workspace security'),
  ('seo.manage', 'seo', 'Manage SEO settings'),
  ('services.manage', 'services', 'Manage services'),
  ('staff.manage', 'staff', 'Manage staff'),
  ('support.view', 'support', 'View support conversations'),
  ('taxonomy.manage', 'taxonomy', 'Manage taxonomy'),
  ('themes.manage', 'themes', 'Manage themes'),
  ('tickets.manage', 'tickets', 'Manage support tickets'),
  ('wallet.view', 'wallet', 'View wallet'),
  ('workspace.manage', 'workspace', 'Manage workspace settings')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role, permission_key)
SELECT 'owner'::public.app_role, key
FROM public.permissions
WHERE key <> 'admin.manage'
ON CONFLICT DO NOTHING;

DROP POLICY IF EXISTS "Company owners can view their locations" ON public.locations;
CREATE POLICY "Company owners can view their locations"
  ON public.locations FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = locations.company_id
      AND (c.owner_id = auth.uid()
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  ));

CREATE OR REPLACE FUNCTION public.snapshot_booking_total_cents()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.total_cents, 0) <= 0 AND NEW.service_id IS NOT NULL THEN
    SELECT COALESCE(s.price_cents, 0)
      INTO NEW.total_cents
      FROM public.services s
     WHERE s.id = NEW.service_id;
    NEW.total_cents := COALESCE(NEW.total_cents, 0);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_snapshot_total_cents ON public.bookings;
CREATE TRIGGER bookings_snapshot_total_cents
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.snapshot_booking_total_cents();

UPDATE public.bookings b
   SET total_cents = COALESCE(s.price_cents, 0)
  FROM public.services s
 WHERE s.id = b.service_id
   AND COALESCE(b.total_cents, 0) <= 0
   AND COALESCE(s.price_cents, 0) > 0;

UPDATE public.companies c
   SET timezone = loc.timezone
  FROM (
    SELECT company_id, min(timezone) AS timezone
      FROM public.locations
     WHERE timezone IS NOT NULL AND timezone <> 'UTC'
     GROUP BY company_id
    HAVING count(*) = 1
  ) loc
 WHERE loc.company_id = c.id
   AND (c.timezone IS NULL OR c.timezone = 'UTC');
