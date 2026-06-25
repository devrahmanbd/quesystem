
-- Extend plans with builder quotas
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS builder_pages_max integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS builder_sites_max integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS builder_widgets_premium boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS builder_export_enabled boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS builder_custom_css boolean DEFAULT false;

-- builder_sites
CREATE TABLE public.builder_sites (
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
CREATE POLICY "sites public read published" ON public.builder_sites FOR SELECT USING (is_published OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "sites owner manage" ON public.builder_sites FOR ALL TO authenticated USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin')) WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_builder_sites_updated BEFORE UPDATE ON public.builder_sites FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- builder_documents
CREATE TABLE public.builder_documents (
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
CREATE POLICY "docs public read published" ON public.builder_documents FOR SELECT USING (status = 'published' OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "docs owner manage" ON public.builder_documents FOR ALL TO authenticated USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin')) WITH CHECK (auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_builder_documents_updated BEFORE UPDATE ON public.builder_documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.builder_sites ADD CONSTRAINT builder_sites_home_doc_fk FOREIGN KEY (home_document_id) REFERENCES public.builder_documents(id) ON DELETE SET NULL;

-- builder_versions
CREATE TABLE public.builder_versions (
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
CREATE POLICY "versions read for accessible docs" ON public.builder_versions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.status='published' OR d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);
CREATE POLICY "versions write for owner" ON public.builder_versions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.builder_documents d WHERE d.id = document_id AND (d.owner_id = auth.uid() OR public.has_role(auth.uid(),'super_admin')))
);

ALTER TABLE public.builder_documents ADD CONSTRAINT builder_documents_current_version_fk FOREIGN KEY (current_version_id) REFERENCES public.builder_versions(id) ON DELETE SET NULL;
ALTER TABLE public.builder_documents ADD CONSTRAINT builder_documents_published_version_fk FOREIGN KEY (published_version_id) REFERENCES public.builder_versions(id) ON DELETE SET NULL;

-- builder_templates
CREATE TABLE public.builder_templates (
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
CREATE POLICY "templates read system or own" ON public.builder_templates FOR SELECT USING (is_system OR auth.uid() = owner_id OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "templates write own" ON public.builder_templates FOR ALL TO authenticated USING ((NOT is_system AND auth.uid() = owner_id) OR public.has_role(auth.uid(),'super_admin')) WITH CHECK ((NOT is_system AND auth.uid() = owner_id) OR public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_builder_templates_updated BEFORE UPDATE ON public.builder_templates FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX idx_builder_documents_owner ON public.builder_documents(owner_id);
CREATE INDEX idx_builder_documents_site ON public.builder_documents(site_id);
CREATE INDEX idx_builder_versions_doc ON public.builder_versions(document_id, version_number DESC);
CREATE INDEX idx_builder_sites_owner ON public.builder_sites(owner_id);
