-- Phase C (TODO.md steps 43–45) — versioning hardening, full-text search, integrity.
--
-- 43. page_versions becomes storage-layer append-only (owner/service bypass for
--     maintenance), matching post_revisions; publish snapshots are immutable
--     rows the RPC chain only ever appends.
-- 44. Full-text search: recursive immutable jsonb text extraction feeds
--     generated tsvector columns + GIN indexes for admin search on
--     posts (title/excerpt/content), page_versions (block text), and pages
--     (title/slug quick search).
-- 45. Integrity: published_at/scheduled_for status invariants on posts, and
--     updated_at triggers on every mutable content table still missing one.

-- ============ 43. page_versions immutability ============
CREATE OR REPLACE FUNCTION public.enforce_page_versions_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'page_versions is append-only';
END;
$$;
DROP TRIGGER IF EXISTS page_versions_no_update ON public.page_versions;
CREATE TRIGGER page_versions_no_update BEFORE UPDATE ON public.page_versions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_page_versions_integrity();
DROP TRIGGER IF EXISTS page_versions_no_delete ON public.page_versions;
CREATE TRIGGER page_versions_no_delete BEFORE DELETE ON public.page_versions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_page_versions_integrity();

-- ============ 44. full-text search ============
-- Recursive extraction of every JSON string value (immutable; safe for
-- generated columns). Tiptap docs and block trees are strings all the way down.
CREATE OR REPLACE FUNCTION public.jsonb_text(node jsonb)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE jsonb_typeof(node)
    WHEN 'string' THEN node #>> '{}'
    WHEN 'object' THEN (
      SELECT coalesce(string_agg(public.jsonb_text(v), ' '), '')
      FROM jsonb_each(node) AS e(k, v)
    )
    WHEN 'array' THEN (
      SELECT coalesce(string_agg(public.jsonb_text(v), ' '), '')
      FROM jsonb_array_elements(node) AS a(v)
    )
    ELSE ''
  END
$$;

-- 44a. posts: title + excerpt + extracted content text.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS content_text text;
CREATE OR REPLACE FUNCTION public.posts_fill_content_text()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.content_text := left(public.jsonb_text(NEW.content_json), 200000);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS posts_content_text ON public.posts;
CREATE TRIGGER posts_content_text BEFORE INSERT OR UPDATE OF content_json ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.posts_fill_content_text();

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english',
      coalesce(title, '') || ' ' || coalesce(slug, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce(content_text, ''))
  ) STORED;
CREATE INDEX IF NOT EXISTS posts_search_gin ON public.posts USING GIN (search_vector);

-- 44b. page_versions: block text (draft + history search).
ALTER TABLE public.page_versions ADD COLUMN IF NOT EXISTS block_text text;
CREATE OR REPLACE FUNCTION public.page_versions_fill_block_text()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.block_text := left(public.jsonb_text(NEW.blocks), 200000);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS page_versions_block_text ON public.page_versions;
CREATE TRIGGER page_versions_block_text BEFORE INSERT OR UPDATE OF blocks ON public.page_versions
  FOR EACH ROW EXECUTE FUNCTION public.page_versions_fill_block_text();

ALTER TABLE public.page_versions ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(block_text, '') || ' ' || coalesce(note, ''))
  ) STORED;
CREATE INDEX IF NOT EXISTS page_versions_search_gin ON public.page_versions USING GIN (search_vector);

-- 44c. pages: title + slug quick search for the admin list.
ALTER TABLE public.pages ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(slug, ''))
  ) STORED;
CREATE INDEX IF NOT EXISTS pages_search_gin ON public.pages USING GIN (search_vector);

-- ============ 45. integrity constraints + triggers ============
-- Status/timestamp invariants on posts: a published post always carries its
-- first-publication timestamp (kept on unpublish → republish cycles).
ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_published_at_check;
ALTER TABLE public.posts ADD CONSTRAINT posts_published_at_check
  CHECK (status <> 'published' OR published_at IS NOT NULL);
ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_scheduled_for_check;
ALTER TABLE public.posts ADD CONSTRAINT posts_scheduled_for_check
  CHECK ((status = 'scheduled') = (scheduled_for IS NOT NULL));

-- updated_at maintenance for mutable tables still missing their trigger.
ALTER TABLE public.categories   ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.tags         ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.media_folders ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.nav_menus    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.nav_menu_items ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.seo_redirects ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS categories_touch ON public.categories;
CREATE TRIGGER categories_touch BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS tags_touch ON public.tags;
CREATE TRIGGER tags_touch BEFORE UPDATE ON public.tags
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS media_folders_touch ON public.media_folders;
CREATE TRIGGER media_folders_touch BEFORE UPDATE ON public.media_folders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS nav_menus_touch ON public.nav_menus;
CREATE TRIGGER nav_menus_touch BEFORE UPDATE ON public.nav_menus
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS nav_menu_items_touch ON public.nav_menu_items;
CREATE TRIGGER nav_menu_items_touch BEFORE UPDATE ON public.nav_menu_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS seo_redirects_touch ON public.seo_redirects;
CREATE TRIGGER seo_redirects_touch BEFORE UPDATE ON public.seo_redirects
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
