-- Phase C (TODO.md steps 31–33) — revisions retention, canonical tenant posts, taxonomies.
--
-- 31. Page revisions: page_versions gains the autosave flag; retention is a
--     SECURITY DEFINER purge (autosaves > 30 days, published snapshots never).
--     Tenant post revisions get a dedicated append-only table.
-- 32. `posts`: the canonical TENANT post table (company-scoped — resolving the
--     cms_posts platform-only blocker). Classic-editor content persists as
--     Tiptap JSON (ADR 2026-09-04-classic-editor-engine). Same status
--     lifecycle as pages, including trash. Platform blog/doc/legal content
--     remains in cms_posts.
-- 33. Taxonomies: hierarchical categories and flat tags per company, join
--     tables, per-company slug uniqueness, one default category per company.

-- ============ 31a. page_versions: autosave contract + retention ============
ALTER TABLE public.page_versions
  ADD COLUMN IF NOT EXISTS is_autosave boolean NOT NULL DEFAULT false;

-- Retention: autosaves older than 30 days are purgeable; labeled manual and
-- publish snapshots are permanent history. pg_cron schedules this in
-- production; rehearsal invokes it directly.
CREATE OR REPLACE FUNCTION public.purge_stale_autosaves()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE purged integer; post_purged integer;
BEGIN
  DELETE FROM public.page_versions
   WHERE is_autosave AND created_at < now() - interval '30 days';
  GET DIAGNOSTICS purged = ROW_COUNT;
  DELETE FROM public.post_revisions
   WHERE is_autosave AND created_at < now() - interval '30 days';
  GET DIAGNOSTICS post_purged = ROW_COUNT;
  RETURN purged + post_purged;
END;
$$;
GRANT EXECUTE ON FUNCTION public.purge_stale_autosaves() TO service_role;
REVOKE EXECUTE ON FUNCTION public.purge_stale_autosaves() FROM PUBLIC, anon, authenticated;

-- ============ 32. canonical tenant posts ============
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  excerpt text,
  content_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  featured_media_id uuid REFERENCES public.media_assets(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'published', 'scheduled', 'trashed')),
  trashed_at timestamptz,
  published_at timestamptz,
  scheduled_for timestamptz,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  comment_status text NOT NULL DEFAULT 'closed'
    CHECK (comment_status IN ('open', 'closed')),
  operation_version integer NOT NULL DEFAULT 1,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Slug rules mirror pages: active uniqueness per company, trash releases it.
CREATE UNIQUE INDEX IF NOT EXISTS posts_company_slug_active_uidx
  ON public.posts (company_id, slug) WHERE status <> 'trashed';
CREATE INDEX IF NOT EXISTS posts_company_status_idx
  ON public.posts (company_id, status) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS posts_company_trashed_idx
  ON public.posts (company_id, trashed_at DESC) WHERE status = 'trashed';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_trashed_at_check') THEN
    EXECUTE $q$ALTER TABLE public.posts ADD CONSTRAINT posts_trashed_at_check CHECK ((status = 'trashed') = (trashed_at IS NOT NULL))$q$;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_comment_status_check') THEN
    EXECUTE $q$ALTER TABLE public.posts ADD CONSTRAINT posts_comment_status_check CHECK (comment_status IN ('open', 'closed'))$q$;
  END IF;
END $$;

GRANT SELECT ON public.posts TO authenticated;
GRANT ALL ON public.posts TO service_role;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- Public (anon) reads published posts of published tenants — via the view below.
CREATE POLICY "posts public read published" ON public.posts FOR SELECT TO anon USING (
  status = 'published'
  AND EXISTS (SELECT 1 FROM public.companies c
              WHERE c.id = company_id AND c.is_published AND NOT c.is_suspended)
);
-- Workspace reads: members with the posts capability (Phase B matrix).
CREATE POLICY "posts members read" ON public.posts FOR SELECT TO authenticated USING (
  status = 'published'
  OR public.has_permission(auth.uid(), 'posts.read', company_id)
);
-- Writes require the matching capability at the table layer — direct writes
-- are capability-gated, matching the server-fn guard.
CREATE POLICY "posts members write" ON public.posts FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'posts.create', company_id));
CREATE POLICY "posts members update" ON public.posts FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'posts.edit', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'posts.edit', company_id));
CREATE POLICY "posts members delete" ON public.posts FOR DELETE TO authenticated
  USING (public.has_permission(auth.uid(), 'posts.delete', company_id));

CREATE TRIGGER posts_touch BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Published-posts view for the anon render path (published_pages pattern).
CREATE OR REPLACE VIEW public.published_posts WITH (security_invoker = false) AS
SELECT p.id AS post_id, p.company_id, p.slug, p.title, p.excerpt,
       p.content_json, p.seo AS post_seo, p.published_at,
       c.slug AS company_slug
FROM public.posts p
JOIN public.companies c ON c.id = p.company_id
WHERE p.status = 'published' AND c.is_published AND NOT c.is_suspended;
GRANT SELECT ON public.published_posts TO anon, authenticated;

-- ============ 31b. post revisions (append-only) ============
CREATE TABLE IF NOT EXISTS public.post_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  snapshot jsonb NOT NULL,
  reason text,
  is_autosave boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, version_no)
);
CREATE INDEX IF NOT EXISTS post_revisions_post_idx
  ON public.post_revisions (post_id, version_no DESC);

GRANT SELECT, INSERT ON public.post_revisions TO authenticated;
GRANT ALL ON public.post_revisions TO service_role;
ALTER TABLE public.post_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "post revisions member read" ON public.post_revisions FOR SELECT TO authenticated USING (
  public.has_permission(auth.uid(), 'posts.read', (SELECT company_id FROM public.posts WHERE id = post_id))
);
CREATE POLICY "post revisions member write" ON public.post_revisions FOR INSERT TO authenticated WITH CHECK (
  public.has_permission(auth.uid(), 'posts.edit', (SELECT company_id FROM public.posts WHERE id = post_id))
);

CREATE OR REPLACE FUNCTION public.enforce_post_revisions_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Append-only for every app role; bypass only for the table owner and
  -- service maintenance (the retention purge runs as SECURITY DEFINER owner).
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'post_revisions is append-only';
END;
$$;
DROP TRIGGER IF EXISTS post_revisions_no_update ON public.post_revisions;
CREATE TRIGGER post_revisions_no_update BEFORE UPDATE ON public.post_revisions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_revisions_integrity();
DROP TRIGGER IF EXISTS post_revisions_no_delete ON public.post_revisions;
CREATE TRIGGER post_revisions_no_delete BEFORE DELETE ON public.post_revisions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_revisions_integrity();

-- ============ 33. taxonomies ============
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);
-- One default category per company.
CREATE UNIQUE INDEX IF NOT EXISTS categories_company_default_uidx
  ON public.categories (company_id) WHERE is_default;

CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);

CREATE TABLE IF NOT EXISTS public.post_categories (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, category_id)
);
CREATE TABLE IF NOT EXISTS public.post_tags (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

GRANT SELECT ON public.categories, public.tags, public.post_categories, public.post_tags TO authenticated;
-- Table grants so the capability RLS policies (not grants) decide writes.
GRANT INSERT, UPDATE, DELETE ON public.categories, public.tags, public.post_categories, public.post_tags TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated;
GRANT SELECT ON public.categories, public.tags TO anon;
GRANT ALL ON public.categories, public.tags, public.post_categories, public.post_tags TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "categories public read" ON public.categories FOR SELECT USING (true);
CREATE POLICY "categories members write" ON public.categories FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'taxonomy.manage', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'taxonomy.manage', company_id));
CREATE POLICY "tags public read" ON public.tags FOR SELECT USING (true);
CREATE POLICY "tags members write" ON public.tags FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'posts.edit', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'posts.edit', company_id));
CREATE POLICY "post_categories member write" ON public.post_categories FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'posts.edit',
           (SELECT company_id FROM public.posts WHERE id = post_id)))
  WITH CHECK (public.has_permission(auth.uid(), 'posts.edit',
           (SELECT company_id FROM public.posts WHERE id = post_id)));
CREATE POLICY "post_tags member write" ON public.post_tags FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'posts.edit',
           (SELECT company_id FROM public.posts WHERE id = post_id)))
  WITH CHECK (public.has_permission(auth.uid(), 'posts.edit',
           (SELECT company_id FROM public.posts WHERE id = post_id)));
