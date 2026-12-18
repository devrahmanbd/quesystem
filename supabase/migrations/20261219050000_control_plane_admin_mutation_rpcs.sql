-- QUE Platform Control Plane (Wave 2): atomic admin mutation RPCs.
--
-- Mutation + audit (+ subscription history) in ONE transaction,
-- replacing the app-layer pattern where recordAdminAudit could fail
-- after the mutation applied. Authorization lives inside the boundary
-- (WS12): active session + super_admin role + AAL2 claim are checked
-- in control_plane_assert_super_admin, which itself has NO client
-- EXECUTE grant. The email allowlist remains an application-layer
-- control (single source in super-admin.server.ts); these RPCs do not
-- widen the DB boundary beyond the super_admin RLS policies that
-- already exist on companies/subscriptions.
--
-- App callers migrate to these RPCs in Wave 3; authoring them now
-- (not applying to production) is the Wave 2 deliverable.

CREATE OR REPLACE FUNCTION public.control_plane_assert_super_admin()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL
     OR NOT public.current_session_active()
     OR NOT public.has_role(v_actor, 'super_admin'::public.app_role)
     OR (auth.jwt() ->> 'aal') IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'super-admin AAL2 access required' USING ERRCODE = '42501';
  END IF;
  RETURN v_actor;
END;
$$;
REVOKE ALL ON FUNCTION public.control_plane_assert_super_admin()
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_tenant_suspension(
  _company_id uuid,
  _suspended boolean,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_was boolean;
BEGIN
  SELECT is_suspended INTO v_was FROM public.companies
   WHERE id = _company_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'company not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.companies
     SET is_suspended = _suspended,
         suspended_at = CASE WHEN _suspended THEN now() ELSE NULL END,
         suspended_reason = CASE WHEN _suspended THEN _reason ELSE NULL END,
         updated_at = now()
   WHERE id = _company_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor,
          CASE WHEN _suspended THEN 'tenant.suspend' ELSE 'tenant.unsuspend' END,
          'company', _company_id::text,
          jsonb_build_object('company_id', _company_id, 'reason', _reason,
                             'was_suspended', v_was));

  RETURN jsonb_build_object('company_id', _company_id, 'is_suspended', _suspended);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_tenant_suspension(uuid, boolean, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_tenant_suspension(uuid, boolean, text)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_tenant_plan(
  _company_id uuid,
  _plan_id uuid,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_plan public.plans%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_version_id uuid;
  v_event text;
BEGIN
  SELECT * INTO v_plan FROM public.plans WHERE id = _plan_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM 1 FROM public.companies WHERE id = _company_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'company not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_version_id FROM public.plan_versions
   WHERE plan_id = _plan_id AND effective_to IS NULL;

  SELECT * INTO v_sub FROM public.subscriptions
   WHERE company_id = _company_id ORDER BY created_at DESC LIMIT 1 FOR UPDATE;

  IF v_sub.id IS NULL THEN
    INSERT INTO public.subscriptions (
      company_id, plan_id, status, plan_version_id,
      price_cents_snapshot, currency_snapshot, billing_interval_snapshot)
    VALUES (_company_id, _plan_id, 'active', v_version_id,
            v_plan.price_cents, v_plan.currency, v_plan.billing_interval)
    RETURNING * INTO v_sub;
    v_event := 'created';
  ELSE
    UPDATE public.subscriptions
       SET plan_id = _plan_id,
           status = 'active',
           plan_version_id = v_version_id,
           price_cents_snapshot = v_plan.price_cents,
           currency_snapshot = v_plan.currency,
           billing_interval_snapshot = v_plan.billing_interval,
           updated_at = now()
     WHERE id = v_sub.id
    RETURNING * INTO v_sub;
    v_event := 'plan_changed';
  END IF;

  INSERT INTO public.subscription_events (
    company_id, subscription_id, actor_id, event,
    from_plan_id, to_plan_id, to_status, reason, metadata)
  VALUES (_company_id, v_sub.id, v_actor, v_event,
          NULL, _plan_id, 'active', _reason,
          jsonb_build_object('plan_version_id', v_version_id,
                             'price_cents_snapshot', v_plan.price_cents,
                             'currency_snapshot', v_plan.currency));

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'tenant.plan_change', 'company', _company_id::text,
          jsonb_build_object('company_id', _company_id, 'plan_id', _plan_id,
                             'subscription_id', v_sub.id, 'reason', _reason));

  RETURN jsonb_build_object('subscription_id', v_sub.id,
                            'company_id', _company_id, 'plan_id', _plan_id,
                            'status', v_sub.status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_tenant_plan(uuid, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_tenant_plan(uuid, uuid, text)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_subscription_status(
  _subscription_id uuid,
  _status text,
  _reason text DEFAULT NULL,
  _cancel_at_period_end boolean DEFAULT NULL,
  _trial_ends_at timestamptz DEFAULT NULL,
  _current_period_end timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.control_plane_assert_super_admin();
  v_sub public.subscriptions%ROWTYPE;
  v_from_status text;
BEGIN
  IF _status NOT IN ('trialing', 'active', 'past_due', 'cancelled', 'paused') THEN
    RAISE EXCEPTION 'invalid subscription status: %', _status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions
   WHERE id = _subscription_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'subscription not found' USING ERRCODE = 'P0002';
  END IF;
  v_from_status := v_sub.status;

  UPDATE public.subscriptions
     SET status = _status,
         cancel_at_period_end = coalesce(_cancel_at_period_end, cancel_at_period_end),
         trial_ends_at = coalesce(_trial_ends_at, trial_ends_at),
         current_period_end = coalesce(_current_period_end, current_period_end),
         updated_at = now()
   WHERE id = _subscription_id
  RETURNING * INTO v_sub;

  INSERT INTO public.subscription_events (
    company_id, subscription_id, actor_id, event,
    from_status, to_status, reason, metadata)
  VALUES (v_sub.company_id, v_sub.id, v_actor,
          CASE WHEN _status = 'cancelled' THEN 'cancelled'
               WHEN v_from_status = 'cancelled' AND _status = 'active' THEN 'reactivated'
               WHEN _cancel_at_period_end THEN 'cancel_scheduled'
               ELSE 'status_changed' END,
          v_from_status, _status, _reason,
          jsonb_build_object('cancel_at_period_end', v_sub.cancel_at_period_end,
                             'trial_ends_at', v_sub.trial_ends_at,
                             'current_period_end', v_sub.current_period_end));

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'subscription.status_change', 'subscription',
          v_sub.id::text,
          jsonb_build_object('company_id', v_sub.company_id,
                             'from_status', v_from_status,
                             'to_status', _status, 'reason', _reason));

  RETURN jsonb_build_object('subscription_id', v_sub.id,
                            'company_id', v_sub.company_id,
                            'status', v_sub.status);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_subscription_status(
  uuid, text, text, boolean, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_subscription_status(
  uuid, text, text, boolean, timestamptz, timestamptz)
  TO authenticated, service_role;
