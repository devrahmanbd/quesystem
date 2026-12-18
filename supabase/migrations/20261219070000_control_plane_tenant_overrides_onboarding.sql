-- QUE Platform Control Plane (Wave 3): tenant entitlement overrides +
-- onboarding records.
--
-- Authored, NOT applied to production (release approval + ledger
-- set-equality required). Server code degrades to an explicit
-- "unavailable" state while these objects are absent.
--
-- Overrides are governed exceptions (trial extension, quota/feature
-- grant) with mandatory justification, optional expiry, and revoke —
-- never silent plan edits. Onboarding records track the operator-side
-- setup state per tenant; derived readiness (service/staff/hours/
-- published) stays computed from live tables, not stored here.
-- Writes go through SECURITY DEFINER RPCs that audit atomically and
-- reuse control_plane_assert_super_admin() from Wave 2 (050000).

CREATE TABLE IF NOT EXISTS public.tenant_entitlement_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('trial_extension', 'quota', 'feature', 'price', 'other')),
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  justification text NOT NULL CHECK (char_length(btrim(justification)) BETWEEN 3 AND 2000),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (revoked_at IS NULL OR revoke_reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS tenant_overrides_company_created_idx
  ON public.tenant_entitlement_overrides (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tenant_overrides_active_idx
  ON public.tenant_entitlement_overrides (company_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.tenant_onboarding_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'blocked', 'complete')),
  checklist jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 4000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'complete') = (completed_at IS NOT NULL))
);

ALTER TABLE public.tenant_entitlement_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_onboarding_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_entitlement_overrides FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.tenant_onboarding_records FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tenant_entitlement_overrides TO authenticated;
GRANT SELECT ON public.tenant_onboarding_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.tenant_entitlement_overrides TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.tenant_onboarding_records TO service_role;

DROP POLICY IF EXISTS "super admins read tenant overrides" ON public.tenant_entitlement_overrides;
CREATE POLICY "super admins read tenant overrides"
  ON public.tenant_entitlement_overrides FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
DROP POLICY IF EXISTS "super admins read tenant onboarding" ON public.tenant_onboarding_records;
CREATE POLICY "super admins read tenant onboarding"
  ON public.tenant_onboarding_records FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.admin_grant_entitlement_override(
  _company_id uuid, _kind text, _value jsonb, _justification text,
  _expires_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_id uuid;
BEGIN
  IF _kind NOT IN ('trial_extension', 'quota', 'feature', 'price', 'other') THEN
    RAISE EXCEPTION 'invalid override kind: %', _kind USING ERRCODE = '22023';
  END IF;
  IF char_length(btrim(coalesce(_justification, ''))) < 3 THEN
    RAISE EXCEPTION 'justification is required' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.companies WHERE id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'company not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.tenant_entitlement_overrides
    (company_id, kind, value, justification, granted_by, expires_at)
  VALUES (_company_id, _kind, coalesce(_value, '{}'::jsonb), _justification, v_actor, _expires_at)
  RETURNING id INTO v_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'tenant.override_grant', 'company', _company_id,
          jsonb_build_object('company_id', _company_id, 'override_id', v_id,
                             'kind', _kind, 'justification', _justification,
                             'expires_at', _expires_at));
  RETURN jsonb_build_object('override_id', v_id, 'company_id', _company_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_grant_entitlement_override(uuid, text, jsonb, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_entitlement_override(uuid, text, jsonb, text, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_revoke_entitlement_override(
  _override_id uuid, _reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_company uuid;
BEGIN
  IF char_length(btrim(coalesce(_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'revoke reason is required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.tenant_entitlement_overrides
     SET revoked_at = now(), revoked_by = v_actor, revoke_reason = _reason
   WHERE id = _override_id AND revoked_at IS NULL
  RETURNING company_id INTO v_company;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'active override not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'tenant.override_revoke', 'company', v_company,
          jsonb_build_object('company_id', v_company, 'override_id', _override_id,
                             'reason', _reason));
  RETURN jsonb_build_object('override_id', _override_id, 'company_id', v_company);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_revoke_entitlement_override(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_entitlement_override(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_upsert_tenant_onboarding(
  _company_id uuid, _status text, _checklist jsonb DEFAULT '{}'::jsonb,
  _notes text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_id uuid;
BEGIN
  IF _status NOT IN ('not_started', 'in_progress', 'blocked', 'complete') THEN
    RAISE EXCEPTION 'invalid onboarding status: %', _status USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.companies WHERE id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'company not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.tenant_onboarding_records
    (company_id, status, checklist, notes, created_by, completed_by, completed_at)
  VALUES (_company_id, _status, coalesce(_checklist, '{}'::jsonb), _notes, v_actor,
          CASE WHEN _status = 'complete' THEN v_actor END,
          CASE WHEN _status = 'complete' THEN now() END)
  ON CONFLICT (company_id) DO UPDATE
     SET status = EXCLUDED.status,
         checklist = EXCLUDED.checklist,
         notes = EXCLUDED.notes,
         completed_by = CASE WHEN EXCLUDED.status = 'complete' THEN v_actor END,
         completed_at = CASE WHEN EXCLUDED.status = 'complete' THEN now() END,
         updated_at = now()
  RETURNING id INTO v_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'tenant.onboarding_update', 'company', _company_id,
          jsonb_build_object('company_id', _company_id, 'status', _status));
  RETURN jsonb_build_object('onboarding_id', v_id, 'company_id', _company_id, 'status', _status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_upsert_tenant_onboarding(uuid, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_tenant_onboarding(uuid, text, jsonb, text) TO authenticated, service_role;
