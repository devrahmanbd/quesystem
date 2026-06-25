
-- Profiles: restrict to authenticated
DROP POLICY IF EXISTS "profiles readable" ON public.profiles;
CREATE POLICY "profiles readable to authenticated"
  ON public.profiles FOR SELECT TO authenticated USING (true);

-- Permissions catalog: restrict to authenticated
DROP POLICY IF EXISTS "permissions readable to all" ON public.permissions;
CREATE POLICY "permissions readable to authenticated"
  ON public.permissions FOR SELECT TO authenticated USING (true);

-- Platform payment settings: super admin only
DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings;
CREATE POLICY "platform_payment_settings super admin read"
  ON public.platform_payment_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
