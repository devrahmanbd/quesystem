
CREATE TABLE public.platform_settings (
  key text PRIMARY KEY,
  value text,
  is_secret boolean NOT NULL DEFAULT false,
  category text NOT NULL DEFAULT 'general',
  description text,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super admins manage platform settings"
  ON public.platform_settings FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER platform_settings_touch
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.get_platform_setting(_key text)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT value FROM public.platform_settings WHERE key = _key
$$;

INSERT INTO public.platform_settings (key, value, is_secret, category, description) VALUES
  ('SITE_NAME', 'QUE', false, 'general', 'Display name across emails and meta tags'),
  ('SITE_URL', '', false, 'general', 'Canonical site URL'),
  ('SUPPORT_EMAIL', '', false, 'general', 'Public support contact email'),
  ('STRIPE_SECRET_KEY', '', true, 'payments', 'Platform Stripe secret key (sk_...)'),
  ('STRIPE_WEBHOOK_SECRET', '', true, 'payments', 'Stripe webhook signing secret (whsec_...)'),
  ('PAYPAL_CLIENT_ID', '', true, 'payments', 'PayPal Partner client ID'),
  ('PAYPAL_CLIENT_SECRET', '', true, 'payments', 'PayPal Partner client secret'),
  ('PAYPAL_PARTNER_ID', '', true, 'payments', 'PayPal Partner / BN code'),
  ('PAYPAL_ENV', 'sandbox', false, 'payments', 'sandbox or live'),
  ('SMTP_HOST', '', false, 'email', 'SMTP server hostname'),
  ('SMTP_PORT', '587', false, 'email', 'SMTP port'),
  ('SMTP_USER', '', false, 'email', 'SMTP username'),
  ('SMTP_PASSWORD', '', true, 'email', 'SMTP password'),
  ('SMTP_FROM', '', false, 'email', 'Default From: address'),
  ('GOOGLE_CLIENT_ID', '', false, 'integrations', 'Google OAuth client ID'),
  ('GOOGLE_CLIENT_SECRET', '', true, 'integrations', 'Google OAuth client secret'),
  ('GTM_CONTAINER_ID', '', false, 'analytics', 'Google Tag Manager container ID'),
  ('SENTRY_DSN', '', true, 'analytics', 'Sentry DSN for error reporting')
ON CONFLICT (key) DO NOTHING;
