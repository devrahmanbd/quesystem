-- Phase B (TODO.md step 13) — content role schema + membership lifecycle.
--
-- Adds the planned workspace role vocabulary to app_role and lands an
-- append-only membership history so grant/change/revoke is auditable.
-- IMPORTANT: enum values added here are first USED by the follow-up migration
-- 20260904090001_phase_b_content_role_permissions.sql — Postgres forbids using
-- a newly added enum value inside the same transaction that adds it.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'workspace_admin';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'content_editor';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'marketing_manager';

-- ============ membership lifecycle history ============
-- Append-only. The trigger below records every company_members change; rows are
-- never updated or deleted (no UPDATE/DELETE policies, no grants).

CREATE TABLE IF NOT EXISTS public.company_member_role_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  action text NOT NULL CHECK (action IN ('granted', 'changed', 'revoked')),
  previous_role public.app_role,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS company_member_role_history_company_idx
  ON public.company_member_role_history (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS company_member_role_history_user_idx
  ON public.company_member_role_history (user_id, created_at DESC);

GRANT SELECT ON public.company_member_role_history TO authenticated;
GRANT ALL ON public.company_member_role_history TO service_role;
ALTER TABLE public.company_member_role_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cmrh members read own company" ON public.company_member_role_history
  FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

-- Append-only integrity: reject UPDATE/DELETE at the storage layer too.
CREATE OR REPLACE FUNCTION public.enforce_company_member_role_history_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'company_member_role_history is append-only';
END;
$$;

DROP TRIGGER IF EXISTS cmrh_no_update ON public.company_member_role_history;
CREATE TRIGGER cmrh_no_update
  BEFORE UPDATE ON public.company_member_role_history
  FOR EACH ROW EXECUTE FUNCTION public.enforce_company_member_role_history_integrity();

DROP TRIGGER IF EXISTS cmrh_no_delete ON public.company_member_role_history;
CREATE TRIGGER cmrh_no_delete
  BEFORE DELETE ON public.company_member_role_history
  FOR EACH ROW EXECUTE FUNCTION public.enforce_company_member_role_history_integrity();

-- Membership lifecycle recorder: INSERT => granted, role change => changed,
-- DELETE => revoked (after-delete rewrite into a BEFORE delete insert).
CREATE OR REPLACE FUNCTION public.record_company_member_role_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.company_member_role_history
      (company_id, user_id, role, action, previous_role, actor_id)
    VALUES
      (NEW.company_id, NEW.user_id, NEW.role, 'granted', NULL, NEW.user_id);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
    INSERT INTO public.company_member_role_history
      (company_id, user_id, role, action, previous_role, actor_id)
    VALUES
      (NEW.company_id, NEW.user_id, NEW.role, 'changed', OLD.role, NEW.user_id);
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.company_member_role_history
      (company_id, user_id, role, action, previous_role, actor_id)
    VALUES
      (OLD.company_id, OLD.user_id, OLD.role, 'revoked', OLD.role, OLD.user_id);
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS cmrh_record ON public.company_members;
CREATE TRIGGER cmrh_record
  AFTER INSERT OR UPDATE OF role OR DELETE ON public.company_members
  FOR EACH ROW EXECUTE FUNCTION public.record_company_member_role_history();
