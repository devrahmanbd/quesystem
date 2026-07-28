DROP TRIGGER IF EXISTS seo_redirects_touch ON public.seo_redirects;
CREATE TRIGGER seo_redirects_touch BEFORE UPDATE ON public.seo_redirects
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.seo_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  site_name text,
  title_template text DEFAULT '%title% | %sitename%',
  default_og_image text,
  twitter_handle text,
  organization_json jsonb,
  enable_breadcrumbs boolean NOT NULL DEFAULT true,
  enable_faq_schema boolean NOT NULL DEFAULT true,
  noindex_archives boolean NOT NULL DEFAULT false,
  auto_internal_links boolean NOT NULL DEFAULT false,
  allow_ai_bots boolean NOT NULL DEFAULT true,
  disallow_paths text[] DEFAULT ARRAY[]::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS seo_settings_platform_singleton ON public.seo_settings ((company_id IS NULL)) WHERE company_id IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_settings TO authenticated;
GRANT SELECT ON public.seo_settings TO anon;
GRANT ALL ON public.seo_settings TO service_role;
ALTER TABLE public.seo_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "seo_settings public read" ON public.seo_settings;
CREATE POLICY "seo_settings public read" ON public.seo_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS "seo_settings super admin manage" ON public.seo_settings;
CREATE POLICY "seo_settings super admin manage" ON public.seo_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "seo_settings tenants manage" ON public.seo_settings;
CREATE POLICY "seo_settings tenants manage" ON public.seo_settings FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS seo_settings_touch ON public.seo_settings;
CREATE TRIGGER seo_settings_touch BEFORE UPDATE ON public.seo_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.seo_keywords (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type public.seo_entity_type,
  entity_id text,
  keyword text NOT NULL,
  last_position int,
  last_checked timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_keywords TO authenticated;
GRANT ALL ON public.seo_keywords TO service_role;
ALTER TABLE public.seo_keywords ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "seo_keywords super admin manage" ON public.seo_keywords;
CREATE POLICY "seo_keywords super admin manage" ON public.seo_keywords FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "seo_keywords tenants manage" ON public.seo_keywords;
CREATE POLICY "seo_keywords tenants manage" ON public.seo_keywords FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.builder_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name text NOT NULL,
  theme jsonb NOT NULL DEFAULT '{}'::jsonb,
  nav jsonb NOT NULL DEFAULT '[]'::jsonb,
  footer jsonb NOT NULL DEFAULT '{}'::jsonb,
  home_document_id uuid,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, slug)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_sites TO authenticated;
GRANT SELECT ON public.builder_sites TO anon;
GRANT ALL ON public.builder_sites TO service_role;
ALTER TABLE public.builder_sites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sites public read published" ON public.builder_sites;
CREATE POLICY "sites public read published" ON public.builder_sites FOR SELECT USING (is_published OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "sites owner manage" ON public.builder_sites;
CREATE POLICY "sites owner manage" ON public.builder_sites FOR ALL TO authenticated USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin')) WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS trg_builder_sites_updated ON public.builder_sites;
CREATE TRIGGER trg_builder_sites_updated BEFORE UPDATE ON public.builder_sites FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.builder_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  site_id uuid REFERENCES public.builder_sites(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('tenant_page','site_page','cms_post','standalone','blog_archive')),
  name text NOT NULL,
  slug text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  current_version_id uuid,
  published_version_id uuid,
  thumbnail_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_documents TO authenticated;
GRANT SELECT ON public.builder_documents TO anon;
GRANT ALL ON public.builder_documents TO service_role;
ALTER TABLE public.builder_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "docs public read published" ON public.builder_documents;
CREATE POLICY "docs public read published" ON public.builder_documents FOR SELECT USING (status = 'published' OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "docs owner manage" ON public.builder_documents;
CREATE POLICY "docs owner manage" ON public.builder_documents FOR ALL TO authenticated USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin')) WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS trg_builder_documents_updated ON public.builder_documents;
CREATE TRIGGER trg_builder_documents_updated BEFORE UPDATE ON public.builder_documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DO $$ BEGIN
  ALTER TABLE public.builder_sites ADD CONSTRAINT builder_sites_home_doc_fk FOREIGN KEY (home_document_id) REFERENCES public.builder_documents(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.builder_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.builder_documents(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  tree jsonb NOT NULL DEFAULT '{"sections":[]}'::jsonb,
  label text,
  kind text NOT NULL DEFAULT 'manual' CHECK (kind IN ('auto','manual','publish')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_versions TO authenticated;
GRANT SELECT ON public.builder_versions TO anon;
GRANT ALL ON public.builder_versions TO service_role;
ALTER TABLE public.builder_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "versions read for accessible docs" ON public.builder_versions;
CREATE POLICY "versions read for accessible docs" ON public.builder_versions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.status='published' OR d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);
DROP POLICY IF EXISTS "versions write for owner" ON public.builder_versions;
CREATE POLICY "versions write for owner" ON public.builder_versions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

DO $$ BEGIN
  ALTER TABLE public.builder_documents ADD CONSTRAINT builder_documents_current_version_fk FOREIGN KEY (current_version_id) REFERENCES public.builder_versions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.builder_documents ADD CONSTRAINT builder_documents_published_version_fk FOREIGN KEY (published_version_id) REFERENCES public.builder_versions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.builder_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('section','page','block')),
  category text,
  tree jsonb NOT NULL,
  thumbnail_url text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_templates TO authenticated;
GRANT SELECT ON public.builder_templates TO anon;
GRANT ALL ON public.builder_templates TO service_role;
ALTER TABLE public.builder_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "templates read system or own" ON public.builder_templates;
CREATE POLICY "templates read system or own" ON public.builder_templates FOR SELECT USING (is_system OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "templates write own" ON public.builder_templates;
CREATE POLICY "templates write own" ON public.builder_templates FOR ALL TO authenticated USING ((NOT is_system AND auth.uid() = owner_id) OR public.has_role(auth.uid(),'super_admin')) WITH CHECK ((NOT is_system AND auth.uid() = owner_id) OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS trg_builder_templates_updated ON public.builder_templates;
CREATE TRIGGER trg_builder_templates_updated BEFORE UPDATE ON public.builder_templates FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_builder_documents_owner ON public.builder_documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_builder_documents_site ON public.builder_documents(site_id);
CREATE INDEX IF NOT EXISTS idx_builder_versions_doc ON public.builder_versions(document_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_builder_sites_owner ON public.builder_sites(owner_id);

CREATE TABLE IF NOT EXISTS public.permissions (
  key text PRIMARY KEY,
  category text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.permissions TO authenticated, anon;
GRANT ALL ON public.permissions TO service_role;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "permissions readable to all" ON public.permissions;
CREATE POLICY "permissions readable to all" ON public.permissions FOR SELECT USING (true);
DROP POLICY IF EXISTS "permissions managed by super_admin" ON public.permissions;
CREATE POLICY "permissions managed by super_admin" ON public.permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role app_role NOT NULL,
  permission_key text NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_key)
);
GRANT SELECT ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "role_perms readable to authenticated" ON public.role_permissions;
CREATE POLICY "role_perms readable to authenticated" ON public.role_permissions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "role_perms managed by super_admin" ON public.role_permissions;
CREATE POLICY "role_perms managed by super_admin" ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE IF NOT EXISTS public.custom_roles (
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
DROP POLICY IF EXISTS "custom_roles read by company members" ON public.custom_roles;
CREATE POLICY "custom_roles read by company members" ON public.custom_roles FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "custom_roles managed by company owner" ON public.custom_roles;
CREATE POLICY "custom_roles managed by company owner" ON public.custom_roles FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = company_id AND c.owner_id = auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS trg_custom_roles_updated ON public.custom_roles;
CREATE TRIGGER trg_custom_roles_updated BEFORE UPDATE ON public.custom_roles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.custom_role_permissions (
  custom_role_id uuid NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (custom_role_id, permission_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_role_permissions TO authenticated;
GRANT ALL ON public.custom_role_permissions TO service_role;
ALTER TABLE public.custom_role_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "crp read by company members" ON public.custom_role_permissions;
CREATE POLICY "crp read by company members" ON public.custom_role_permissions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr WHERE cr.id = custom_role_id AND (public.is_company_member(cr.company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin')))
);
DROP POLICY IF EXISTS "crp managed by company owner" ON public.custom_role_permissions;
CREATE POLICY "crp managed by company owner" ON public.custom_role_permissions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

CREATE TABLE IF NOT EXISTS public.user_custom_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  custom_role_id uuid NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, custom_role_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_custom_roles TO authenticated;
GRANT ALL ON public.user_custom_roles TO service_role;
ALTER TABLE public.user_custom_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ucr read self or company owner" ON public.user_custom_roles;
CREATE POLICY "ucr read self or company owner" ON public.user_custom_roles FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin') OR
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND c.owner_id = auth.uid())
);
DROP POLICY IF EXISTS "ucr managed by company owner" ON public.user_custom_roles;
CREATE POLICY "ucr managed by company owner" ON public.user_custom_roles FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.custom_roles cr JOIN public.companies c ON c.id = cr.company_id WHERE cr.id = custom_role_id AND (c.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text, _company_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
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
        WHERE ucr.user_id = _user_id AND cr.company_id = _company_id AND crp.permission_key = _permission
      )
    )
$$;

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
  ('staff','bookings.view'),('staff','bookings.create'),('staff','bookings.edit'),
  ('staff','bookings.cancel'),('staff','services.view'),('staff','staff.view'),
  ('staff','cms.view'),('staff','leads.view')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  source text DEFAULT 'website',
  tags text[] DEFAULT '{}',
  status text NOT NULL DEFAULT 'subscribed',
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid(),
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, email)
);
CREATE INDEX IF NOT EXISTS idx_newsletter_company ON public.newsletter_subscribers(company_id, status);
CREATE INDEX IF NOT EXISTS idx_newsletter_token ON public.newsletter_subscribers(unsubscribe_token);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletter_subscribers TO authenticated;
GRANT INSERT ON public.newsletter_subscribers TO anon;
GRANT ALL ON public.newsletter_subscribers TO service_role;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can subscribe" ON public.newsletter_subscribers;
CREATE POLICY "Anyone can subscribe" ON public.newsletter_subscribers FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Company members can view subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Company members can view subscribers" ON public.newsletter_subscribers FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "Company members can manage subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Company members can manage subscribers" ON public.newsletter_subscribers FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "Company members can delete subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Company members can delete subscribers" ON public.newsletter_subscribers FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));
DROP TRIGGER IF EXISTS newsletter_touch_updated ON public.newsletter_subscribers;
CREATE TRIGGER newsletter_touch_updated BEFORE UPDATE ON public.newsletter_subscribers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.marketing_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text,
  source text DEFAULT 'landing',
  page text,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  referrer text, user_agent text, ip text,
  consent_marketing boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_leads_email_idx ON public.marketing_leads(email);
CREATE INDEX IF NOT EXISTS marketing_leads_created_at_idx ON public.marketing_leads(created_at DESC);
GRANT INSERT ON public.marketing_leads TO anon, authenticated;
GRANT ALL ON public.marketing_leads TO service_role;
ALTER TABLE public.marketing_leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can submit a marketing lead" ON public.marketing_leads;
CREATE POLICY "Anyone can submit a marketing lead" ON public.marketing_leads FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Super admins can read marketing leads" ON public.marketing_leads;
CREATE POLICY "Super admins can read marketing leads" ON public.marketing_leads FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "Super admins can delete marketing leads" ON public.marketing_leads;
CREATE POLICY "Super admins can delete marketing leads" ON public.marketing_leads FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('stripe','paypal','twocheckout','authorizenet')),
  mode text NOT NULL DEFAULT 'platform' CHECK (mode IN ('platform','byo')),
  account_id text,
  credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
  commission_bps integer,
  commission_flat_cents integer,
  charges_enabled boolean NOT NULL DEFAULT false,
  payouts_enabled boolean NOT NULL DEFAULT false,
  details_submitted boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, provider)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_accounts TO authenticated;
GRANT ALL ON public.payment_accounts TO service_role;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members manage payment accounts" ON public.payment_accounts;
CREATE POLICY "members manage payment accounts" ON public.payment_accounts FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS payment_accounts_touch ON public.payment_accounts;
CREATE TRIGGER payment_accounts_touch BEFORE UPDATE ON public.payment_accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.platform_payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE CHECK (provider IN ('stripe','paypal','twocheckout','authorizenet')),
  commission_bps integer NOT NULL DEFAULT 500,
  commission_flat_cents integer NOT NULL DEFAULT 0,
  min_fee_cents integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_payment_settings TO authenticated;
GRANT ALL ON public.platform_payment_settings TO service_role;
ALTER TABLE public.platform_payment_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings;
CREATE POLICY "read settings" ON public.platform_payment_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "super admin writes settings" ON public.platform_payment_settings;
CREATE POLICY "super admin writes settings" ON public.platform_payment_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS platform_payment_settings_touch ON public.platform_payment_settings;
CREATE TRIGGER platform_payment_settings_touch BEFORE UPDATE ON public.platform_payment_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
INSERT INTO public.platform_payment_settings (provider, commission_bps, commission_flat_cents) VALUES
  ('stripe', 500, 0),('paypal', 500, 0),('twocheckout', 700, 0),('authorizenet', 700, 0)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  provider text NOT NULL,
  amount_cents integer NOT NULL,
  commission_cents integer NOT NULL DEFAULT 0,
  net_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','paid','failed','reversed')),
  external_ref text,
  scheduled_for timestamptz,
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payouts TO authenticated;
GRANT ALL ON public.payouts TO service_role;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read payouts" ON public.payouts;
CREATE POLICY "members read payouts" ON public.payouts FOR SELECT TO authenticated USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "super admin manages payouts" ON public.payouts;
CREATE POLICY "super admin manages payouts" ON public.payouts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS payouts_touch ON public.payouts;
CREATE TRIGGER payouts_touch BEFORE UPDATE ON public.payouts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.wallet_ledger
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS gross_cents integer,
  ADD COLUMN IF NOT EXISTS platform_fee_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_to_tenant_cents integer,
  ADD COLUMN IF NOT EXISTS payout_id uuid REFERENCES public.payouts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payout_status text NOT NULL DEFAULT 'unpaid';

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value text,
  is_secret boolean NOT NULL DEFAULT false,
  category text NOT NULL DEFAULT 'general',
  description text,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super admin reads platform settings" ON public.platform_settings;
CREATE POLICY "super admin reads platform settings" ON public.platform_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "super admin writes platform settings" ON public.platform_settings;
CREATE POLICY "super admin writes platform settings" ON public.platform_settings FOR ALL TO authenticated USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));