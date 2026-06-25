
-- payment_accounts: per-tenant provider config
CREATE TABLE public.payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('stripe','paypal','twocheckout','authorizenet')),
  mode text NOT NULL DEFAULT 'platform' CHECK (mode IN ('platform','byo')),
  account_id text,
  credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
  commission_bps integer,
  commission_flat_cents integer,
  charges_enabled boolean NOT NULL DEFAULT false,
  payouts_enabled boolean NOT NULL DEFAULT false,
  details_submitted boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, provider)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_accounts TO authenticated;
GRANT ALL ON public.payment_accounts TO service_role;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members manage payment accounts" ON public.payment_accounts
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER payment_accounts_touch BEFORE UPDATE ON public.payment_accounts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Global platform commission defaults (super admin)
CREATE TABLE public.platform_payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE CHECK (provider IN ('stripe','paypal','twocheckout','authorizenet')),
  commission_bps integer NOT NULL DEFAULT 500,
  commission_flat_cents integer NOT NULL DEFAULT 0,
  min_fee_cents integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_payment_settings TO authenticated;
GRANT ALL ON public.platform_payment_settings TO service_role;
ALTER TABLE public.platform_payment_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read settings" ON public.platform_payment_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "super admin writes settings" ON public.platform_payment_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER platform_payment_settings_touch BEFORE UPDATE ON public.platform_payment_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.platform_payment_settings (provider, commission_bps, commission_flat_cents) VALUES
  ('stripe', 500, 0),
  ('paypal', 500, 0),
  ('twocheckout', 700, 0),
  ('authorizenet', 700, 0);

-- Payouts
CREATE TABLE public.payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  provider text NOT NULL,
  amount_cents integer NOT NULL,
  commission_cents integer NOT NULL DEFAULT 0,
  net_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','paid','failed','reversed')),
  external_ref text,
  scheduled_for timestamptz,
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payouts TO authenticated;
GRANT ALL ON public.payouts TO service_role;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read payouts" ON public.payouts
  FOR SELECT TO authenticated USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "super admin manages payouts" ON public.payouts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER payouts_touch BEFORE UPDATE ON public.payouts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Extend wallet_ledger
ALTER TABLE public.wallet_ledger
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS gross_cents integer,
  ADD COLUMN IF NOT EXISTS platform_fee_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_to_tenant_cents integer,
  ADD COLUMN IF NOT EXISTS payout_id uuid REFERENCES public.payouts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payout_status text NOT NULL DEFAULT 'unpaid';

-- KYC / onboarding gate on companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS payments_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kyc_status text NOT NULL DEFAULT 'unstarted',
  ADD COLUMN IF NOT EXISTS default_payment_provider text;
