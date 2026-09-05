-- Dev/E2E fixture seed (TODO.md step 48).
-- Idempotent: fixed UUIDs + ON CONFLICT. Run against the disposable local
-- cluster (scripts/dev-local-postgres.sh boot), as superuser:
--   psql ... -f scripts/seed-dev-fixtures.sql
-- Produces: Acme Studio workspace with owner + content editor, published home
-- page + draft about page, two posts (published + draft), categories + tags
-- + joins, media folder + assets, header nav menu, content settings.

BEGIN;

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'acme.owner@example.invalid', '{}', '{}', now(), now()),
  ('a0000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'acme.editor@example.invalid', '{}', '{}', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.companies (id, owner_id, slug, name, tagline, is_published, template_key)
VALUES ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        'acme-studio', 'Acme Studio', 'Design that ships', true, 'editorial')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'owner'),
  ('a0000000-0000-0000-0000-000000000002', 'content_editor')
ON CONFLICT DO NOTHING;

INSERT INTO public.company_members (company_id, user_id, role)
VALUES ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'content_editor')
ON CONFLICT DO NOTHING;

-- Pages: published home + draft about (direct superuser inserts; the app path
-- is the governed RPC, exercised by the E2E suites).
INSERT INTO public.pages (id, company_id, slug, title, status, template, created_by, updated_by)
VALUES
  ('a2000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'home', 'Home', 'draft', 'landing', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001'),
  ('a2000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'about', 'About', 'draft', 'about', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.page_versions (id, page_id, version_no, blocks, seo, note, created_by)
VALUES
  ('a2100000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 1,
   '[{"id":"b1","type":"hero","props":{"title":"Acme Studio","subtitle":"Design that ships","ctaLabel":"Book a call","ctaHref":"/book","align":"center"}}]'::jsonb,
   '{}'::jsonb, 'seed', 'a0000000-0000-0000-0000-000000000001'),
  ('a2100000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 1,
   '[{"id":"b1","type":"richText","props":{"body":"We design interfaces that ship."}}]'::jsonb,
   '{}'::jsonb, 'seed', 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Posts: published + draft, with taxonomies
INSERT INTO public.categories (id, company_id, name, slug, is_default)
VALUES
  ('a3000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'News', 'news', true),
  ('a3000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'Guides', 'guides', false)
ON CONFLICT (company_id, slug) DO NOTHING;

INSERT INTO public.tags (id, company_id, name, slug)
VALUES
  ('a3100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'process', 'process'),
  ('a3100000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'case-study', 'case-study')
ON CONFLICT (company_id, slug) DO NOTHING;

INSERT INTO public.posts (id, company_id, slug, title, excerpt, content_json, status, published_at, author_id, created_by, updated_by)
VALUES
  ('a4000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'hello-acme', 'Hello from Acme',
   'Our first post.', '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hello from Acme Studio."}]}]}'::jsonb,
   'published', now(), 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001'),
  ('a4000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'draft-roadmap', 'Roadmap draft',
   NULL, '{"type":"doc","content":[]}'::jsonb, 'draft', NULL,
   'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.post_categories (post_id, category_id)
VALUES
  ('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001'),
  ('a4000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;
INSERT INTO public.post_tags (post_id, tag_id)
VALUES
  ('a4000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000001'),
  ('a4000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;

INSERT INTO public.post_revisions (post_id, version_no, snapshot, reason, is_autosave, created_by)
VALUES
  ('a4000000-0000-0000-0000-000000000001', 1, '{"title":"Hello from Acme"}'::jsonb, 'seed', false, 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- Media: folder + assets
INSERT INTO public.media_folders (id, company_id, name)
VALUES ('a5000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Hero')
ON CONFLICT DO NOTHING;

INSERT INTO public.media_assets (id, company_id, storage_path, mime_type, alt, caption, folder_id, focal_point)
VALUES
  ('a5100000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001/hero.png', 'image/png', 'Studio hero', 'Our studio',
   'a5000000-0000-0000-0000-000000000001', '{"x":0.5,"y":0.4}')
ON CONFLICT (company_id, storage_path) DO NOTHING;

-- Navigation: header menu with two items
INSERT INTO public.nav_menus (id, company_id, name, slug, created_by)
VALUES ('a6000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Header', 'header', 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (company_id, slug) DO NOTHING;

INSERT INTO public.nav_menu_items (id, menu_id, label, target_type, target_id, href, position)
VALUES
  ('a6100000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'Home', 'page', 'a2000000-0000-0000-0000-000000000001', NULL, 0),
  ('a6100000-0000-0000-0000-000000000002', 'a6000000-0000-0000-0000-000000000001', 'About', 'page', 'a2000000-0000-0000-0000-000000000002', NULL, 1),
  ('a6100000-0000-0000-0000-000000000003', 'a6000000-0000-0000-0000-000000000001', 'Book', 'custom', NULL, '/book', 2)
ON CONFLICT (id) DO NOTHING;

-- Content settings: identity + homepage/blog pointers
INSERT INTO public.content_settings (company_id, site_title, tagline, timezone, permalink_structure, home_page_id, blog_index_id, social)
VALUES ('a1000000-0000-0000-0000-000000000001', 'Acme Studio', 'Design that ships', 'UTC', 'post_name',
        'a2000000-0000-0000-0000-000000000001', NULL, '{"twitter":"@acme"}')
ON CONFLICT (company_id) DO NOTHING;

COMMIT;
