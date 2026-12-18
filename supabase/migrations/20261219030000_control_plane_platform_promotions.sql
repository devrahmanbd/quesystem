-- QUE Platform Control Plane (Wave 2): platform promotions.
--
-- Tenant coupons (public.coupons, company-scoped) are a booking
-- discount feature and are NOT reused here. Platform promotions are
-- QUE's own commercial offers (plan discount, trial extension) with an
-- append-only redemption ledger. Truthful scope: QUE billing has no
-- live payment provider (Stripe parked), so a redemption records the
-- entitlement and the computed discount against the subscription's
-- price snapshot — it never claims a charge was discounted.
--
-- Redemption is one atomic, idempotent SECURITY DEFINER RPC with
-- authorization inside the boundary (WS12): the caller must be an
-- AAL2 super_admin OR the owner of the company redeeming. No EXECUTE
-- for anon/PUBLIC. Depends on the subscription_events/plan-versioning
-- migration (snapshot columns + append-only trigger function).

CREATE TABLE IF NOT EXISTS public.platform_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (code = upper(code) AND char_length(code) BETWEEN 3 AND 64),
  name text NOT NULL,
  description text,
  kind text NOT NULL CHECK (kind IN ('percent_discount', 'fixed_discount', 'trial_extension')),
  discount_percent numeric(5,2) CHECK (discount_percent IS NULL OR (discount_percent > 0 AND discount_percent <= 100)),
  discount_cents integer CHECK (discount_cents IS NULL OR discount_cents > 0),
  trial_days integer CHECK (trial_days IS NULL OR trial_days > 0),
  currency text CHECK (currency IS NULL OR char_length(currency) = 3),
  applies_to_plan_id uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  max_redemptions integer CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  redemption_count integer NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
  per_company_limit integer NOT NULL DEFAULT 1 CHECK (per_company_limit > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
  CHECK (
    (kind = 'percent_discount' AND discount_percent IS NOT NULL)
    OR (kind = 'fixed_discount' AND discount_cents IS NOT NULL)
    OR (kind = 'trial_extension' AND trial_days IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS platform_promotions_active_window_idx
  ON public.platform_promotions (is_active, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS public.platform_promotion_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promotion_id uuid NOT NULL REFERENCES public.platform_promotions(id) ON DELETE RESTRICT,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  redeemed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 200),
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'reversed')),
  discount_cents_applied integer CHECK (discount_cents_applied IS NULL OR discount_cents_applied >= 0),
  trial_days_applied integer CHECK (trial_days_applied IS NULL OR trial_days_applied > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key)
);
CREATE INDEX IF NOT EXISTS platform_promotion_redemptions_company_idx
  ON public.platform_promotion_redemptions (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_promotion_redemptions_promotion_idx
  ON public.platform_promotion_redemptions (promotion_id, created_at DESC);

DROP TRIGGER IF EXISTS platform_promotion_redemptions_append_only
  ON public.platform_promotion_redemptions;
CREATE TRIGGER platform_promotion_redemptions_append_only
  BEFORE UPDATE OR DELETE ON public.platform_promotion_redemptions
  FOR EACH ROW EXECUTE FUNCTION public.control_plane_forbid_mutation();

ALTER TABLE public.platform_promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_promotion_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_promotions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.platform_promotion_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_promotions TO authenticated;
GRANT SELECT ON public.platform_promotion_redemptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.platform_promotions TO service_role;
GRANT SELECT, INSERT ON public.platform_promotion_redemptions TO service_role;

DROP POLICY IF EXISTS "super admins read platform promotions" ON public.platform_promotions;
CREATE POLICY "super admins read platform promotions" ON public.platform_promotions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "super admins read promotion redemptions" ON public.platform_promotion_redemptions;
CREATE POLICY "super admins read promotion redemptions" ON public.platform_promotion_redemptions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.redeem_platform_promotion(
  _code text,
  _company_id uuid,
  _idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_promo public.platform_promotions%ROWTYPE;
  v_existing public.platform_promotion_redemptions%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_is_admin boolean;
  v_is_owner boolean;
  v_discount integer;
  v_redemption_id uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.current_session_active() THEN
    RAISE EXCEPTION 'session is no longer active' USING ERRCODE = '42501';
  END IF;

  -- Idempotent replay: same key returns the original redemption.
  SELECT * INTO v_existing FROM public.platform_promotion_redemptions
   WHERE idempotency_key = _idempotency_key;
  IF FOUND THEN
    IF v_existing.company_id <> _company_id THEN
      RAISE EXCEPTION 'idempotency key already used for another company'
        USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object(
      'redemption_id', v_existing.id, 'status', v_existing.status,
      'discount_cents_applied', v_existing.discount_cents_applied,
      'trial_days_applied', v_existing.trial_days_applied,
      'idempotent_replay', true);
  END IF;

  v_is_admin := public.has_role(v_actor, 'super_admin'::public.app_role)
    AND (auth.jwt() ->> 'aal') = 'aal2';
  SELECT EXISTS (
    SELECT 1 FROM public.companies WHERE id = _company_id AND owner_id = v_actor
  ) INTO v_is_owner;
  IF NOT (v_is_admin OR v_is_owner) THEN
    RAISE EXCEPTION 'not authorized to redeem for this company' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_promo FROM public.platform_promotions
   WHERE code = upper(_code) FOR UPDATE;
  IF NOT FOUND OR NOT v_promo.is_active
     OR (v_promo.starts_at IS NOT NULL AND v_promo.starts_at > now())
     OR (v_promo.ends_at IS NOT NULL AND v_promo.ends_at <= now()) THEN
    RAISE EXCEPTION 'promotion is not redeemable' USING ERRCODE = 'P0001';
  END IF;
  IF v_promo.max_redemptions IS NOT NULL
     AND v_promo.redemption_count >= v_promo.max_redemptions THEN
    RAISE EXCEPTION 'promotion redemption limit reached' USING ERRCODE = 'P0001';
  END IF;
  IF (SELECT count(*) FROM public.platform_promotion_redemptions
       WHERE promotion_id = v_promo.id AND company_id = _company_id
         AND status = 'applied') >= v_promo.per_company_limit THEN
    RAISE EXCEPTION 'promotion already redeemed by this company' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions
   WHERE company_id = _company_id ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF v_promo.applies_to_plan_id IS NOT NULL
     AND (v_sub.id IS NULL OR v_sub.plan_id <> v_promo.applies_to_plan_id) THEN
    RAISE EXCEPTION 'promotion does not apply to this subscription plan'
      USING ERRCODE = 'P0001';
  END IF;

  v_discount := CASE v_promo.kind
    WHEN 'fixed_discount' THEN v_promo.discount_cents
    WHEN 'percent_discount' THEN
      CASE WHEN v_sub.price_cents_snapshot IS NULL THEN NULL
           ELSE round(v_sub.price_cents_snapshot * v_promo.discount_percent / 100.0)::integer END
    ELSE NULL END;

  INSERT INTO public.platform_promotion_redemptions (
    promotion_id, company_id, subscription_id, redeemed_by,
    idempotency_key, discount_cents_applied, trial_days_applied)
  VALUES (
    v_promo.id, _company_id, v_sub.id, v_actor, _idempotency_key,
    v_discount,
    CASE WHEN v_promo.kind = 'trial_extension' THEN v_promo.trial_days END)
  RETURNING id INTO v_redemption_id;

  UPDATE public.platform_promotions
     SET redemption_count = redemption_count + 1, updated_at = now()
   WHERE id = v_promo.id;

  IF v_promo.kind = 'trial_extension' AND v_sub.id IS NOT NULL THEN
    UPDATE public.subscriptions
       SET trial_ends_at = GREATEST(coalesce(trial_ends_at, now()), now())
             + make_interval(days => v_promo.trial_days),
           updated_at = now()
     WHERE id = v_sub.id;
    INSERT INTO public.subscription_events (
      company_id, subscription_id, actor_id, event, reason, metadata)
    VALUES (_company_id, v_sub.id, v_actor, 'trial_extended',
            'platform promotion ' || v_promo.code,
            jsonb_build_object('promotion_id', v_promo.id,
                               'redemption_id', v_redemption_id,
                               'trial_days', v_promo.trial_days));
  END IF;

  RETURN jsonb_build_object(
    'redemption_id', v_redemption_id, 'status', 'applied',
    'discount_cents_applied', v_discount,
    'trial_days_applied',
      CASE WHEN v_promo.kind = 'trial_extension' THEN v_promo.trial_days END,
    'idempotent_replay', false);
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_platform_promotion(text, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_platform_promotion(text, uuid, text)
  TO authenticated, service_role;
