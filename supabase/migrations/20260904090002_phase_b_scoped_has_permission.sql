-- Phase B (TODO.md step 17) — scope role_permissions resolution to the company.
--
-- Found by the cross-tenant RLS suite: has_permission resolved role_permissions
-- through GLOBAL user_roles rows, so a persisted 'owner' (or any granted role)
-- passed permission checks — including governed-page RLS — against companies
-- they do not belong to. The custom-role branch was already company-scoped;
-- this file scopes the role_permissions branch the same way.
--
-- Semantics after this change:
--   super_admin                        : unchanged (platform-wide)
--   role_permissions (owner, editor…)  : requires company membership or ownership
--                                        of _company_id when _company_id is given
--   custom roles                       : unchanged (already company-scoped)
--   _company_id IS NULL                : unchanged (global checks like cms access)
--
-- Fail-safe: pure function rewrite, no data changes; governed RPCs inherit the
-- stricter resolution in the same deploy.

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text, _company_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'super_admin'::app_role)
    OR (
      EXISTS (
        SELECT 1 FROM public.role_permissions rp
        JOIN public.user_roles ur ON ur.role = rp.role
        WHERE ur.user_id = _user_id AND rp.permission_key = _permission
      )
      AND (
        _company_id IS NULL
        OR public.is_company_member(_company_id, _user_id)
      )
    )
    OR (
      _company_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.user_custom_roles ucr
        JOIN public.custom_roles cr ON cr.id = ucr.custom_role_id
        JOIN public.custom_role_permissions crp ON crp.custom_role_id = cr.id
        WHERE ucr.user_id = _user_id
          AND cr.company_id = _company_id
          AND crp.permission_key = _permission
      )
    )
$$;
