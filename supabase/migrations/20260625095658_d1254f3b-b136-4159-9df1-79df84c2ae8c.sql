
-- SEO system: meta, redirects, settings, keyword tracking
CREATE TYPE public.seo_entity_type AS ENUM (
  'landing','marketing_page','cms_post','tenant_home','tenant_page','service','event','location','blog_post'
);

CREATE TABLE public.seo_meta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type public.seo_entity_type NOT NULL,
  entity_id text NOT NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  focus_keyword text,
  title text,
  description text,
  canonical text,
  og_title text,
  og_description text,
  og_image text,
  twitter_card text DEFAULT 'summary_large_image',
  robots_index boolean NOT NULL DEFAULT true,
  robots_follow boolean NOT NULL DEFAULT true,
  schema_type text,
  schema_json jsonb,
  breadcrumb_label text,
  redirect_to text,
  redirect_code int,
  score int NOT NULL DEFAULT 0,
  analysis jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id)
);
CREATE INDEX seo_meta_company_idx ON public.seo_meta(company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_meta TO authenticated;
GRANT SELECT ON public.seo_meta TO anon;
GRANT ALL ON public.seo_meta TO service_role;
ALTER TABLE public.seo_meta ENABLE ROW LEVEL SECURITY;

CREATE POLICY "seo_meta public read" ON public.seo_meta FOR SELECT USING (true);
CREATE POLICY "seo_meta super admin manage" ON public.seo_meta
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "seo_meta company members manage" ON public.seo_meta
  FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER seo_meta_touch BEFORE UPDATE ON public.seo_meta
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Redirects
CREATE TABLE public.seo_redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  from_path text NOT NULL,
  to_path text NOT NULL,
  status_code int NOT NULL DEFAULT 301,
  hits int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, from_path)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_redirects TO authenticated;
GRANT SELECT ON public.seo_redirects TO anon;
GRANT ALL ON public.seo_redirects TO service_role;
ALTER TABLE public.seo_redirects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seo_redirects public read" ON public.seo_redirects FOR SELECT USING (true);
CREATE POLICY "seo_redirects super admin manage" ON public.seo_redirects FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "seo_redirects tenants manage" ON public.seo_redirects FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
CREATE TRIGGER seo_redirects_touch BEFORE UPDATE ON public.seo_redirects
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Settings (per scope; company_id NULL = platform)
CREATE TABLE public.seo_settings (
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
CREATE UNIQUE INDEX seo_settings_platform_singleton ON public.seo_settings ((company_id IS NULL)) WHERE company_id IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_settings TO authenticated;
GRANT SELECT ON public.seo_settings TO anon;
GRANT ALL ON public.seo_settings TO service_role;
ALTER TABLE public.seo_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seo_settings public read" ON public.seo_settings FOR SELECT USING (true);
CREATE POLICY "seo_settings super admin manage" ON public.seo_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "seo_settings tenants manage" ON public.seo_settings FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
CREATE TRIGGER seo_settings_touch BEFORE UPDATE ON public.seo_settings
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Keyword tracking (optional)
CREATE TABLE public.seo_keywords (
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
CREATE POLICY "seo_keywords super admin manage" ON public.seo_keywords FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "seo_keywords tenants manage" ON public.seo_keywords FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
