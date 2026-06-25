
-- 1) Move sensitive credentials out of `companies` (publicly readable) into a private `company_secrets` table
CREATE TABLE IF NOT EXISTS public.company_secrets (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  resend_api_key text,
  twilio_account_sid text,
  twilio_auth_token text,
  twilio_from_number text,
  ultramsg_instance_id text,
  ultramsg_token text,
  stripe_secret_key text,
  stripe_webhook_secret text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_secrets TO authenticated;
GRANT ALL ON public.company_secrets TO service_role;

ALTER TABLE public.company_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read company secrets" ON public.company_secrets
  FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));

CREATE POLICY "members write company secrets" ON public.company_secrets
  FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));

CREATE POLICY "members update company secrets" ON public.company_secrets
  FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));

CREATE POLICY "members delete company secrets" ON public.company_secrets
  FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));

CREATE TRIGGER company_secrets_touch BEFORE UPDATE ON public.company_secrets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Copy existing values
INSERT INTO public.company_secrets (
  company_id, resend_api_key, twilio_account_sid, twilio_auth_token, twilio_from_number,
  ultramsg_instance_id, ultramsg_token, stripe_secret_key, stripe_webhook_secret
)
SELECT id, resend_api_key, twilio_account_sid, twilio_auth_token, twilio_from_number,
       ultramsg_instance_id, ultramsg_token, stripe_secret_key, stripe_webhook_secret
FROM public.companies
ON CONFLICT (company_id) DO NOTHING;

-- Drop the sensitive columns from the public-readable table
ALTER TABLE public.companies
  DROP COLUMN IF EXISTS resend_api_key,
  DROP COLUMN IF EXISTS twilio_account_sid,
  DROP COLUMN IF EXISTS twilio_auth_token,
  DROP COLUMN IF EXISTS twilio_from_number,
  DROP COLUMN IF EXISTS ultramsg_instance_id,
  DROP COLUMN IF EXISTS ultramsg_token,
  DROP COLUMN IF EXISTS stripe_secret_key,
  DROP COLUMN IF EXISTS stripe_webhook_secret;

-- 2) Lock down checkout_sessions: remove the always-true anon UPDATE/INSERT policies
DROP POLICY IF EXISTS "checkout anon update by session" ON public.checkout_sessions;
DROP POLICY IF EXISTS "checkout anon insert" ON public.checkout_sessions;
-- Writes happen only via server functions using the service role; service_role bypasses RLS.

-- 3) Remove broad anon SELECT on coupons. Server-side validateCoupon switches to service-role lookup.
DROP POLICY IF EXISTS "anon can read active coupons for validation" ON public.coupons;

-- 4) Lock down SECURITY DEFINER helpers from being callable by the public API
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_edit_cms(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_gtm_id() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_platform_setting(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_abandoned_checkouts() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.promote_scheduled_pages() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.slugify(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cms_post_audit_trigger() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
