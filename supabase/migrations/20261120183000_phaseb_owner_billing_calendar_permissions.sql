-- Phase B (core-first), item 2: owner permission seed fix.
--
-- Problem (Phase A audit, 2026-11-20): the capability registry requires
-- `billing.manage` for /dashboard/billing and `calendar.view` for
-- /dashboard/calendar (src/lib/capability-registry.ts:402,430), but the
-- live staging `role_permissions` seed gave `owner` only `billing.view`
-- and no `calendar.view` at all, so the seed owner saw "You don't have
-- access" on both surfaces. The failure was data, not code: the registry
-- requirements are left untouched (fail-closed).
--
-- Root cause, one level deeper: the two capability keys did not even
-- exist in the `permissions` registry table (only `billing.view` was
-- seeded), so a bare `role_permissions` insert would violate the
-- `permission_key -> permissions(key)` foreign key. This migration seeds
-- the missing keys first, then grants them to `owner`.
--
-- Data-level fix only. Idempotent: safe to re-run (ON CONFLICT clauses);
-- re-running only refreshes the key descriptions.
INSERT INTO public.permissions (key, category, description)
VALUES
  ('billing.manage', 'billing', 'Manage billing & subscription'),
  ('calendar.view', 'calendar', 'View calendar')
ON CONFLICT (key) DO UPDATE
  SET category = EXCLUDED.category,
      description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_key)
VALUES
  ('owner'::public.app_role, 'billing.manage'),
  ('owner'::public.app_role, 'calendar.view')
ON CONFLICT DO NOTHING;
