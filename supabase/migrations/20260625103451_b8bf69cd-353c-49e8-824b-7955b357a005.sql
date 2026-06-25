
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS custom_roles_enabled boolean DEFAULT false;

CREATE TABLE public.permissions (
  key text PRIMARY KEY,
  category text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.permissions TO authenticated;
GRANT SELECT ON public.permissions TO anon;
GRANT ALL ON public.permissions TO service_role;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "permissions readable to all" ON public.permissions FOR SELECT USING (true);
CREATE POLICY "permissions managed by super_admin" ON public.permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.role_permissions (
  role app_role NOT NULL,
  permission_key text NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_key)
);
GRANT SELECT ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "role_perms readable to authenticated" ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "role_perms managed by super_admin" ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.custom_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_roles TO authenticated;
GRANT ALL ON public.custom_roles TO service_role;
ALTER TABLE public.custom_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "custom_roles read by company members" ON public.custom_roles FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "custom_roles managed by company owner" ON public.custom_roles FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_custom_roles_updated BEFORE UPDATE ON public.custom_roles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.custom_role_permissions (
  custom_role_id uuid NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (custom_role_id, permission_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_role_permissions TO authenticated;
GRANT ALL ON public.custom_role_permissions TO service_role;
ALTER TABLE public.custom_role_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crp read by company members" ON public.custom_role_permissions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr WHERE cr.id = custom_role_id AND (public.is_company_member(cr.company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin')))
);
CREATE POLICY "crp managed by company owner" ON public.custom_role_permissions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

CREATE TABLE public.user_custom_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  custom_role_id uuid NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, custom_role_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_custom_roles TO authenticated;
GRANT ALL ON public.user_custom_roles TO service_role;
ALTER TABLE public.user_custom_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ucr read self or company owner" ON public.user_custom_roles FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin') OR
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND c.owner_id = auth.uid())
);
CREATE POLICY "ucr managed by company owner" ON public.user_custom_roles FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text, _company_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'super_admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.role_permissions rp
      JOIN public.user_roles ur ON ur.role = rp.role
      WHERE ur.user_id = _user_id AND rp.permission_key = _permission
    )
    OR (
      _company_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.user_custom_roles ucr
        JOIN public.custom_roles cr ON cr.id = ucr.custom_role_id
        JOIN public.custom_role_permissions crp ON crp.custom_role_id = cr.id
        WHERE ucr.user_id = _user_id
          AND cr.company_id = _company_id
          AND crp.permission_key = _permission
      )
    )
$$;

REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) TO authenticated, service_role;

INSERT INTO public.permissions (key, category, description) VALUES
  ('bookings.view', 'bookings', 'View bookings'),
  ('bookings.create', 'bookings', 'Create bookings'),
  ('bookings.edit', 'bookings', 'Edit bookings'),
  ('bookings.cancel', 'bookings', 'Cancel bookings'),
  ('bookings.refund', 'bookings', 'Refund bookings'),
  ('services.view', 'services', 'View services'),
  ('services.manage', 'services', 'Create/edit/delete services'),
  ('staff.view', 'staff', 'View staff members'),
  ('staff.manage', 'staff', 'Add/edit/remove staff'),
  ('locations.manage', 'locations', 'Manage locations'),
  ('cms.view', 'cms', 'View CMS posts'),
  ('cms.edit', 'cms', 'Edit CMS posts'),
  ('cms.publish', 'cms', 'Publish CMS posts'),
  ('cms.delete', 'cms', 'Delete CMS posts'),
  ('pages.edit', 'pages', 'Edit tenant pages'),
  ('pages.publish', 'pages', 'Publish tenant pages'),
  ('builder.edit', 'builder', 'Use the page builder'),
  ('builder.publish', 'builder', 'Publish builder pages'),
  ('builder.export', 'builder', 'Export builder archives'),
  ('forms.manage', 'forms', 'Manage forms'),
  ('leads.view', 'leads', 'View leads'),
  ('leads.export', 'leads', 'Export leads CSV'),
  ('coupons.manage', 'payments', 'Manage coupons'),
  ('wallet.view', 'payments', 'View wallet ledger'),
  ('analytics.view', 'analytics', 'View analytics'),
  ('branding.edit', 'branding', 'Edit company branding & SEO defaults'),
  ('notifications.manage', 'notifications', 'Manage notification templates'),
  ('reviews.moderate', 'reviews', 'Moderate reviews'),
  ('billing.view', 'billing', 'View billing & subscription'),
  ('team.manage', 'team', 'Manage team members & custom roles')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role, permission_key)
SELECT 'owner'::app_role, key FROM public.permissions
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role, permission_key) VALUES
  ('staff','bookings.view'),
  ('staff','bookings.create'),
  ('staff','bookings.edit'),
  ('staff','bookings.cancel'),
  ('staff','services.view'),
  ('staff','staff.view'),
  ('staff','cms.view'),
  ('staff','leads.view')
ON CONFLICT DO NOTHING;
