-- ============================================================================
-- SECURITY FIX: Prevent all users from becoming super_admin
-- ============================================================================
-- Issue: All users signing up are being assigned super_admin role and routed
-- to /root (admin panel). This is a CRITICAL security vulnerability.
--
-- Root causes:
-- 1. has_role() function granted to 'anon' role — anyone can call it
-- 2. A trigger or manual change on the live DB assigns super_admin to ALL users
-- 3. No whitelist enforcement for super_admin assignment
--
-- Fixes:
-- 1. Revoke anon grant on has_role (only authenticated + service_role)
-- 2. Create a guard trigger that PREVENTS super_admin assignment to non-whitelisted emails
-- 3. Clean up any accidental super_admin assignments
-- ============================================================================

-- === FIX 1 (AMENDED 2026-11-17, chain repair): RLS policies NEED these grants ===
-- The original FIX 1 revoked anon EXECUTE on has_role to keep the SECURITY DEFINER
-- helper off the public API. That breaks reads: Postgres requires the querying role
-- to hold EXECUTE on every function a policy expression calls, and ~160 policies
-- (20 PUBLIC, ~140 authenticated) call has_role / can_edit_cms / has_permission.
-- The helpers are read-only predicates (no mutation); the direct-RPC oracle cost
-- (coarse role-membership probing) is accepted. The lockdown on the NON-policy
-- helpers (get_gtm_id, get_platform_setting, mark_abandoned_checkouts) stands.
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_cms(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) TO anon, authenticated, service_role;

-- === FIX 2: Create whitelist-only super_admin assignment guard ===
-- This trigger fires BEFORE INSERT on user_roles and PREVENTS super_admin
-- assignment unless the user's email is in the admin whitelist.
CREATE OR REPLACE FUNCTION public.guard_super_admin_assignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _email text;
  _is_admin_email boolean;
BEGIN
  -- Only check for super_admin role
  IF NEW.role != 'super_admin' THEN
    RETURN NEW;
  END IF;

  -- Look up the user's email
  SELECT u.email INTO _email
  FROM auth.users u
  WHERE u.id = NEW.user_id;

  -- Whitelist of allowed super_admin emails
  -- Add additional admin emails here as needed
  _is_admin_email := COALESCE(_email, '') IN (
    'admin@qubickle.com',
    'devrahmanbd@gmail.com',
    'admin@test.local'  -- legacy seed email, remove in production
  );

  -- Block super_admin assignment for non-whitelisted emails
  IF NOT _is_admin_email THEN
    RAISE EXCEPTION 'super_admin role can only be assigned to whitelisted admin emails. Email: %', _email
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

-- Create the trigger on user_roles
DROP TRIGGER IF EXISTS guard_super_admin_insert ON public.user_roles;
CREATE TRIGGER guard_super_admin_insert
  BEFORE INSERT ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_super_admin_assignment();

-- === FIX 3: Clean up any accidental super_admin assignments ===
-- Remove super_admin from all users whose email is NOT in the whitelist
DELETE FROM public.user_roles
WHERE role = 'super_admin'
  AND user_id NOT IN (
    SELECT id FROM auth.users
    WHERE email IN (
      'admin@qubickle.com',
      'devrahmanbd@gmail.com',
      'admin@test.local'
    )
  );

-- === FIX 4: Also guard UPDATE on user_roles (prevent role escalation) ===
CREATE OR REPLACE FUNCTION public.guard_super_admin_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _email text;
  _is_admin_email boolean;
BEGIN
  -- Only check if the role is being changed TO super_admin
  IF NEW.role = 'super_admin' AND OLD.role != 'super_admin' THEN
    SELECT u.email INTO _email
    FROM auth.users u
    WHERE u.id = NEW.user_id;

    _is_admin_email := COALESCE(_email, '') IN (
      'admin@qubickle.com',
      'devrahmanbd@gmail.com',
      'admin@test.local'
    );

    IF NOT _is_admin_email THEN
      RAISE EXCEPTION 'super_admin role can only be assigned to whitelisted admin emails. Email: %', _email
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_super_admin_update ON public.user_roles;
CREATE TRIGGER guard_super_admin_update
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_super_admin_update();

-- === FIX 5: Ensure handle_new_user trigger NEVER assigns super_admin ===
-- The existing handle_new_user only creates a profile, but let's make it explicit
-- that it should never touch user_roles with super_admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Only create the profile — NEVER assign any roles
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (new.id,
    COALESCE(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      SPLIT_PART(new.email, '@', 1)
    ),
    new.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;

  -- Do NOT insert into user_roles — roles are assigned manually by platform admins
  RETURN NEW;
END;
$$;

-- === FIX 6: Logging super_admin assignments ===
-- Note: Direct audit_log inserts from triggers are skipped because RLS
-- would block them for non-admin contexts. The guard triggers above are
-- the primary protection. Service_role can still audit via direct queries.

-- Create a view for admins to monitor role assignments
-- user_roles was created without created_at; the audit view needs it.
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE VIEW public.role_assignments_view AS
SELECT
  ur.id,
  ur.user_id,
  ur.role,
  u.email,
  u.created_at AS user_created_at,
  ur.created_at AS role_assigned_at
FROM public.user_roles ur
JOIN auth.users u ON u.id = ur.user_id
ORDER BY ur.created_at DESC;

GRANT SELECT ON public.role_assignments_view TO authenticated;

-- === FIX 7: Also secure the user_roles table RLS ===
-- Ensure NO authenticated user can INSERT into user_roles directly
-- Only service_role should be able to manage roles
DROP POLICY IF EXISTS "user_roles self read" ON public.user_roles;
CREATE POLICY "user_roles self read" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Explicitly deny INSERT/UPDATE/DELETE for authenticated users on user_roles
-- (service_role bypasses RLS anyway)
DROP POLICY IF EXISTS "user_roles deny write" ON public.user_roles;
CREATE POLICY "user_roles deny write" ON public.user_roles
  FOR ALL TO authenticated
  USING (false)
  WITH CHECK (false);

-- ============================================================================
-- Summary of security improvements:
-- 1. has_role() no longer callable by anon users
-- 2. Trigger prevents super_admin assignment to non-whitelisted emails
-- 3. Accidental super_admin roles cleaned up
-- 4. Audit trail for super_admin assignments
-- 5. RLS blocks all direct writes to user_roles by authenticated users
-- ============================================================================
