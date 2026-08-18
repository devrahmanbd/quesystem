-- Phase 16: Carding and Payment Fraud Defense
-- Migration: 20260818000002_phase16_carding.sql
--
-- Server-side velocity tracking for card attempts, disputes, and refund flags.
-- RLS: service_role only (write/read). Application layer enforces.

-- ── payment_attempts: every card charge attempt (success/fail) ──
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid,
  -- Stripe identifiers
  payment_intent_id text,
  charge_id text,
  -- Customer/card context
  customer_email text,
  customer_ip text,
  card_last4 text,
  card_brand text,
  card_fingerprint text,
  -- Outcome
  outcome text NOT NULL DEFAULT 'unknown'
    CHECK (outcome IN ('succeeded','failed','declined','generic_decline','expired_card','carding_velocity_blocked')),
  decline_code text,
  amount_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'usd',
  is_low_value boolean NOT NULL DEFAULT false,
  -- Velocity context
  session_id text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;

-- No RLS policies for public/authenticated — super_admin only via service_role.
GRANT ALL ON public.payment_attempts TO service_role;
REVOKE ALL ON public.payment_attempts FROM authenticated;
REVOKE ALL ON public.payment_attempts FROM anon;

CREATE INDEX IF NOT EXISTS idx_payment_attempts_company_created
  ON public.payment_attempts(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_customer_email
  ON public.payment_attempts(customer_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_customer_ip
  ON public.payment_attempts(customer_ip, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_card_fingerprint
  ON public.payment_attempts(card_fingerprint, created_at DESC)
  WHERE card_fingerprint IS NOT NULL;

-- ── disputes: Stripe charge disputes ──
CREATE TABLE IF NOT EXISTS public.payment_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid,
  stripe_dispute_id text UNIQUE,
  stripe_charge_id text,
  payment_intent_id text,
  -- Dispute metadata
  reason text,
  status text NOT NULL DEFAULT 'needs_response'
    CHECK (status IN ('needs_response','under_review','won','lost','warning_needs_response','warning_closed')),
  amount_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'usd',
  customer_email text,
  evidence_due_by timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolution text
);

ALTER TABLE public.payment_disputes ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.payment_disputes TO service_role;
REVOKE ALL ON public.payment_disputes FROM authenticated;
REVOKE ALL ON public.payment_disputes FROM anon;

CREATE INDEX IF NOT EXISTS idx_payment_disputes_company_created
  ON public.payment_disputes(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_disputes_status
  ON public.payment_disputes(company_id, status)
  WHERE status IN ('needs_response','warning_needs_response');

-- ── carding_velocity config: per-tenant velocity ceilings ──
CREATE TABLE IF NOT EXISTS public.carding_velocity_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  -- Max card charge attempts per IP per 24h (0 = use platform default)
  max_attempts_per_ip_24h integer NOT NULL DEFAULT 15,
  -- Max small-value charges (< low_value_threshold_cents) per tenant per hour
  max_small_value_per_hour integer NOT NULL DEFAULT 8,
  -- Amount below which a charge is flagged as "low value" (card-testing signal)
  low_value_threshold_cents integer NOT NULL DEFAULT 500,
  -- Max distinct customer emails per IP per 24h (signup-fraud signal)
  max_emails_per_ip_24h integer NOT NULL DEFAULT 10,
  -- Whether CAPTCHA is required for payment attempts after first attempt
  captcha_after_first_attempt boolean NOT NULL DEFAULT true,
  -- CAPTCHA rolling window in seconds (subsequent attempts within this window need CAPTCHA)
  captcha_window_sec integer NOT NULL DEFAULT 900,
  -- Whether auto-refund is enabled for carding-velocity-blocked payments
  auto_refund_carding_blocked boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id)
);

ALTER TABLE public.carding_velocity_config ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.carding_velocity_config TO service_role;
GRANT SELECT ON public.carding_velocity_config TO authenticated;
REVOKE ALL ON public.carding_velocity_config FROM anon;

-- Platform defaults
INSERT INTO public.carding_velocity_config (company_id, max_attempts_per_ip_24h, max_small_value_per_hour, low_value_threshold_cents, max_emails_per_ip_24h, captcha_after_first_attempt, captcha_window_sec, auto_refund_carding_blocked)
SELECT '00000000-0000-0000-0000-000000000000'::uuid, 15, 8, 500, 10, true, 900, true
WHERE NOT EXISTS (SELECT 1 FROM public.carding_velocity_config WHERE company_id = '00000000-0000-0000-0000-000000000000'::uuid);

-- ── RPC: check carding velocity for an IP ──
CREATE OR REPLACE FUNCTION public.check_carding_velocity(
  _customer_ip text,
  _window_24h int DEFAULT 86400
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  attempt_count int;
  cfg_max int;
BEGIN
  SELECT COALESCE(max_attempts_per_ip_24h, 15) INTO cfg_max
  FROM public.carding_velocity_config
  WHERE company_id = '00000000-0000-0000-0000-000000000000'::uuid;

  SELECT COUNT(*) INTO attempt_count
  FROM public.payment_attempts
  WHERE customer_ip = _customer_ip
    AND created_at >= now() - (_window_24h || ' seconds')::interval;

  RETURN attempt_count < cfg_max;
END $$;

REVOKE ALL ON FUNCTION public.check_carding_velocity(text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_carding_velocity(text, int) TO service_role;

-- ── RPC: check low-value charge velocity for a tenant ──
CREATE OR REPLACE FUNCTION public.check_small_value_velocity(
  _company_id uuid,
  _window_hours int DEFAULT 1
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  attempt_count int;
  cfg_max int;
  cfg_threshold int;
BEGIN
  SELECT COALESCE(max_small_value_per_hour, 8), COALESCE(low_value_threshold_cents, 500)
  INTO cfg_max, cfg_threshold
  FROM public.carding_velocity_config
  WHERE company_id IN (_company_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ORDER BY company_id DESC
  LIMIT 1;

  SELECT COUNT(*) INTO attempt_count
  FROM public.payment_attempts
  WHERE company_id = _company_id
    AND is_low_value = true
    AND amount_cents <= cfg_threshold
    AND created_at >= now() - (_window_hours || ' hours')::interval;

  RETURN attempt_count < cfg_max;
END $$;

REVOKE ALL ON FUNCTION public.check_small_value_velocity(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_small_value_velocity(uuid, int) TO service_role;

-- ── RPC: check distinct emails per IP ──
CREATE OR REPLACE FUNCTION public.check_emails_per_ip(
  _customer_ip text,
  _window_24h int DEFAULT 86400
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  email_count int;
  cfg_max int;
BEGIN
  SELECT COALESCE(max_emails_per_ip_24h, 10) INTO cfg_max
  FROM public.carding_velocity_config
  WHERE company_id = '00000000-0000-0000-0000-000000000000'::uuid;

  SELECT COUNT(DISTINCT customer_email) INTO email_count
  FROM public.payment_attempts
  WHERE customer_ip = _customer_ip
    AND customer_email IS NOT NULL
    AND customer_email != ''
    AND created_at >= now() - (_window_24h || ' seconds')::interval;

  RETURN email_count < cfg_max;
END $$;

REVOKE ALL ON FUNCTION public.check_emails_per_ip(text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_emails_per_ip(text, int) TO service_role;

-- ── Dispute rate metric helper (for admin dashboard) ──
CREATE OR REPLACE FUNCTION public.dispute_rate_last_30d()
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_total_charges int;
  v_total_disputes int;
BEGIN
  SELECT COUNT(*) INTO v_total_charges
  FROM public.payment_attempts
  WHERE created_at >= now() - interval '30 days'
    AND outcome = 'succeeded';

  SELECT COUNT(*) INTO v_total_disputes
  FROM public.payment_disputes
  WHERE created_at >= now() - interval '30 days';

  IF v_total_charges = 0 THEN RETURN 0; END IF;
  RETURN round(v_total_disputes::numeric / v_total_charges * 100, 4);
END $$;

REVOKE ALL ON FUNCTION public.dispute_rate_last_30d() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dispute_rate_last_30d() TO service_role;
