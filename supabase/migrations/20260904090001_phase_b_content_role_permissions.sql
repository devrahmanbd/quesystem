-- Phase B (TODO.md steps 13–14) — content permission vocabulary and role grants.
--
-- Registers the content-platform permission keys and grants them to the role
-- matrix that mirrors CONTENT_CAPABILITY_DESIGN (src/lib/capability-registry.ts).
-- The TypeScript mirror lives in src/lib/content-authority.server.ts
-- (CONTENT_ROLE_PERMISSION_GRANTS); a parity test pins the two together.
--
-- Grant matrix (denials are the default — nothing is granted unless listed):
--   owner             : all content keys
--   super_admin       : short-circuits in has_permission (no explicit grants, matching the governed pattern)
--   workspace_admin   : pages read/create/edit, posts read/create/edit, media all, taxonomy, menus, themes, seo
--   content_editor    : pages/posts read/create/edit, media read/upload/edit (no publish, no delete, no global SEO)
--   marketing_manager : posts read/create/edit, media read, taxonomy.manage, seo.manage
--   staff             : nothing new (explicitly kept read-only, matching the governed pattern)

INSERT INTO public.permissions (key, category, description)
VALUES
  ('pages.read',   'pages',   'Read the page list and drafts within the current workspace'),
  ('pages.create', 'pages',   'Create page drafts within the current workspace'),
  ('pages.delete', 'pages',   'Trash, restore, and permanently delete pages within the current workspace'),
  ('posts.read',   'posts',   'Read the posts list and drafts within the current workspace'),
  ('posts.create', 'posts',   'Create post drafts within the current workspace'),
  ('posts.edit',   'posts',   'Edit post drafts, categories, tags, excerpt, and featured image'),
  ('posts.publish','posts',   'Publish, schedule, and unpublish posts'),
  ('posts.delete', 'posts',   'Trash, restore, and permanently delete posts'),
  ('media.read',   'media',   'Browse the company media library'),
  ('media.upload', 'media',   'Upload media through the governed upload pipeline'),
  ('media.edit',   'media',   'Edit alt text, caption, focal point, folder, and replace files'),
  ('media.delete', 'media',   'Delete media with in-use reference scanning'),
  ('taxonomy.manage', 'taxonomy', 'Create, rename, merge, and delete categories and tags'),
  ('menus.manage',    'menus',    'Create and edit navigation menus; assign header/footer slots'),
  ('themes.manage',   'themes',   'Preview, activate, and revert the site theme'),
  ('seo.manage',      'seo',      'Manage global SEO settings, templates, sitemaps, redirects, and the 404 monitor')
ON CONFLICT (key) DO UPDATE
SET category = EXCLUDED.category,
    description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES
  -- owner: full content authority
  ('owner'::public.app_role, 'pages.read'),
  ('owner'::public.app_role, 'pages.create'),
  ('owner'::public.app_role, 'pages.delete'),
  ('owner'::public.app_role, 'posts.read'),
  ('owner'::public.app_role, 'posts.create'),
  ('owner'::public.app_role, 'posts.edit'),
  ('owner'::public.app_role, 'posts.publish'),
  ('owner'::public.app_role, 'posts.delete'),
  ('owner'::public.app_role, 'media.read'),
  ('owner'::public.app_role, 'media.upload'),
  ('owner'::public.app_role, 'media.edit'),
  ('owner'::public.app_role, 'media.delete'),
  ('owner'::public.app_role, 'taxonomy.manage'),
  ('owner'::public.app_role, 'menus.manage'),
  ('owner'::public.app_role, 'themes.manage'),
  ('owner'::public.app_role, 'seo.manage'),
  -- workspace_admin: operational content configuration, no publish
  ('workspace_admin'::public.app_role, 'pages.read'),
  ('workspace_admin'::public.app_role, 'pages.create'),
  ('workspace_admin'::public.app_role, 'pages.edit'),
  ('workspace_admin'::public.app_role, 'posts.read'),
  ('workspace_admin'::public.app_role, 'posts.create'),
  ('workspace_admin'::public.app_role, 'posts.edit'),
  ('workspace_admin'::public.app_role, 'media.read'),
  ('workspace_admin'::public.app_role, 'media.upload'),
  ('workspace_admin'::public.app_role, 'media.edit'),
  ('workspace_admin'::public.app_role, 'media.delete'),
  ('workspace_admin'::public.app_role, 'taxonomy.manage'),
  ('workspace_admin'::public.app_role, 'menus.manage'),
  ('workspace_admin'::public.app_role, 'themes.manage'),
  ('workspace_admin'::public.app_role, 'seo.manage'),
  -- content_editor: draft-and-submit vocabulary
  ('content_editor'::public.app_role, 'pages.read'),
  ('content_editor'::public.app_role, 'pages.create'),
  ('content_editor'::public.app_role, 'pages.edit'),
  ('content_editor'::public.app_role, 'posts.read'),
  ('content_editor'::public.app_role, 'posts.create'),
  ('content_editor'::public.app_role, 'posts.edit'),
  ('content_editor'::public.app_role, 'media.read'),
  ('content_editor'::public.app_role, 'media.upload'),
  ('content_editor'::public.app_role, 'media.edit'),
  -- marketing_manager: growth content without publishing
  ('marketing_manager'::public.app_role, 'posts.read'),
  ('marketing_manager'::public.app_role, 'posts.create'),
  ('marketing_manager'::public.app_role, 'posts.edit'),
  ('marketing_manager'::public.app_role, 'media.read'),
  ('marketing_manager'::public.app_role, 'taxonomy.manage'),
  ('marketing_manager'::public.app_role, 'seo.manage')
ON CONFLICT DO NOTHING;

-- Built-in staff remains read-only for content (matching the governed pattern):
-- no explicit grants are added, and any historical staff grants on the new keys
-- are removed defensively.
DELETE FROM public.role_permissions
WHERE role = 'staff'::public.app_role
  AND permission_key IN (
    'pages.read', 'pages.create', 'pages.delete',
    'posts.read', 'posts.create', 'posts.edit', 'posts.publish', 'posts.delete',
    'media.read', 'media.upload', 'media.edit', 'media.delete',
    'taxonomy.manage', 'menus.manage', 'themes.manage', 'seo.manage'
  );

-- Publishing authority is NOT granted through the base role matrix to editors:
-- pages.publish / posts.publish remain owner(+super_admin) authority, matching
-- CONTENT_CAPABILITY_DESIGN and the governed publishing contract.
DELETE FROM public.role_permissions
WHERE role IN ('content_editor'::public.app_role, 'marketing_manager'::public.app_role, 'workspace_admin'::public.app_role)
  AND permission_key IN ('pages.publish', 'posts.publish', 'pages.delete', 'posts.delete');
