-- Workspace redesign (Step 4), audit blocker #15: owner route-capability
-- reconciliation.
--
-- Problem (2026-11-22 workspace audit): the capability registry
-- (src/lib/capability-registry.ts) names 19 capabilities the `permissions`
-- table never held, so no role could hold them and the route guard denied
-- every non-super-admin — including the OWNER — from their own Settings
-- (workspace.manage), Payments (payments.manage), Integrations
-- (integrations.manage), Inbox, Meetings, and 11 more routes. The failure
-- was data, not code: the registry requirements are left untouched
-- (fail-closed). The sidebar "Workspace settings" utility linked the owner
-- to a page the guard denied.
--
-- Root cause, one level deeper: the 19 capability keys did not exist in the
-- `permissions` registry table, so a bare `role_permissions` insert would
-- violate the `permission_key -> permissions(key)` foreign key. This
-- migration seeds the missing keys first, then grants the owner the 16
-- route-facing capabilities for owner-operated routes.
--
-- Deliberately NOT granted: `admin.manage` stays super-admin-only (the
-- guard bypasses super_admin; the key exists so the vocabulary is
-- complete). `onboarding.view` and `pages.manage` are vocabulary-only —
-- no route requires them today — so no grant is added for them.
--
-- Data-level fix only. Idempotent: safe to re-run (ON CONFLICT clauses);
-- re-running only refreshes the key descriptions.
INSERT INTO public.permissions (key, category, description)
VALUES
  ('admin.manage', 'admin', 'Manage platform administration'),
  ('branding.manage', 'branding', 'Manage workspace branding'),
  ('builder.manage', 'builder', 'Manage the page builder'),
  ('cms.manage', 'cms', 'Manage posts'),
  ('domains.manage', 'domains', 'Manage domains'),
  ('gallery.manage', 'gallery', 'Manage the media gallery'),
  ('inbox.view', 'inbox', 'View the inbox'),
  ('integrations.manage', 'integrations', 'Manage integrations'),
  ('meetings.manage', 'meetings', 'Manage meetings'),
  ('newsletter.manage', 'newsletter', 'Manage the newsletter'),
  ('onboarding.view', 'onboarding', 'View onboarding'),
  ('pages.manage', 'pages', 'Manage pages'),
  ('payments.manage', 'payments', 'Manage payment providers'),
  ('reliability.view', 'reliability', 'View disaster-recovery health'),
  ('reviews.manage', 'reviews', 'Manage reviews'),
  ('security.view', 'security', 'View workspace security'),
  ('support.view', 'support', 'View support conversations'),
  ('tickets.manage', 'tickets', 'Manage support tickets'),
  ('workspace.manage', 'workspace', 'Manage workspace settings')
ON CONFLICT (key) DO UPDATE
  SET category = EXCLUDED.category,
      description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES
  ('owner'::public.app_role, 'branding.manage'),
  ('owner'::public.app_role, 'builder.manage'),
  ('owner'::public.app_role, 'cms.manage'),
  ('owner'::public.app_role, 'domains.manage'),
  ('owner'::public.app_role, 'gallery.manage'),
  ('owner'::public.app_role, 'inbox.view'),
  ('owner'::public.app_role, 'integrations.manage'),
  ('owner'::public.app_role, 'meetings.manage'),
  ('owner'::public.app_role, 'newsletter.manage'),
  ('owner'::public.app_role, 'payments.manage'),
  ('owner'::public.app_role, 'reliability.view'),
  ('owner'::public.app_role, 'reviews.manage'),
  ('owner'::public.app_role, 'security.view'),
  ('owner'::public.app_role, 'support.view'),
  ('owner'::public.app_role, 'tickets.manage'),
  ('owner'::public.app_role, 'workspace.manage')
ON CONFLICT DO NOTHING;
