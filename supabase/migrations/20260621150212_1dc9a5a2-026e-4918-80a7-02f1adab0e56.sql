-- =========================================================================
-- Phase 7 — Hosted CMS schema
-- =========================================================================

-- pages -------------------------------------------------------------------
CREATE TABLE public.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_version_id uuid,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pages TO authenticated;
GRANT SELECT ON public.pages TO anon;
GRANT ALL ON public.pages TO service_role;

ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pages_anon_select_published" ON public.pages
  FOR SELECT TO anon
  USING (status = 'published' AND published_version_id IS NOT NULL);

CREATE POLICY "pages_auth_select_published_or_member" ON public.pages
  FOR SELECT TO authenticated
  USING (
    (status = 'published' AND published_version_id IS NOT NULL)
    OR public.is_company_member(company_id, auth.uid())
  );

CREATE POLICY "pages_member_insert" ON public.pages
  FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "pages_member_update" ON public.pages
  FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "pages_member_delete" ON public.pages
  FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER pages_touch_updated_at
  BEFORE UPDATE ON public.pages
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX pages_company_idx ON public.pages(company_id);
CREATE INDEX pages_status_idx ON public.pages(status) WHERE status = 'published';

-- page_versions -----------------------------------------------------------
CREATE TABLE public.page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_no)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_versions TO authenticated;
GRANT SELECT ON public.page_versions TO anon;
GRANT ALL ON public.page_versions TO service_role;

ALTER TABLE public.page_versions ENABLE ROW LEVEL SECURITY;

-- anon can ONLY read a version if it is the currently published version of a published page
CREATE POLICY "page_versions_anon_select_published" ON public.page_versions
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND p.status = 'published'
        AND p.published_version_id = page_versions.id
    )
  );

CREATE POLICY "page_versions_auth_select" ON public.page_versions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND (
          (p.status = 'published' AND p.published_version_id = page_versions.id)
          OR public.is_company_member(p.company_id, auth.uid())
        )
    )
  );

CREATE POLICY "page_versions_member_insert" ON public.page_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND public.is_company_member(p.company_id, auth.uid())
    )
  );

-- versions are immutable: no update/delete policies (only service_role can touch)

CREATE INDEX page_versions_page_idx ON public.page_versions(page_id);

-- Now that page_versions exists, wire FK from pages.published_version_id
ALTER TABLE public.pages
  ADD CONSTRAINT pages_published_version_fk
  FOREIGN KEY (published_version_id) REFERENCES public.page_versions(id) ON DELETE SET NULL;

CREATE INDEX pages_published_version_idx ON public.pages(published_version_id);

-- navigation --------------------------------------------------------------
CREATE TABLE public.navigation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  label text NOT NULL,
  href text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  parent_id uuid REFERENCES public.navigation(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.navigation TO authenticated;
GRANT SELECT ON public.navigation TO anon;
GRANT ALL ON public.navigation TO service_role;

ALTER TABLE public.navigation ENABLE ROW LEVEL SECURITY;

CREATE POLICY "navigation_anon_select" ON public.navigation
  FOR SELECT TO anon USING (true);

CREATE POLICY "navigation_auth_select" ON public.navigation
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "navigation_member_write" ON public.navigation
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER navigation_touch_updated_at
  BEFORE UPDATE ON public.navigation
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX navigation_company_position_idx ON public.navigation(company_id, position);
