DROP POLICY IF EXISTS "super admins manage platform settings" ON public.platform_settings;
CREATE POLICY "super admins manage platform settings" ON public.platform_settings FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
DROP TRIGGER IF EXISTS platform_settings_touch ON public.platform_settings;
CREATE TRIGGER platform_settings_touch BEFORE UPDATE ON public.platform_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.get_platform_setting(_key text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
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
DROP POLICY IF EXISTS "members read company secrets" ON public.company_secrets;
CREATE POLICY "members read company secrets" ON public.company_secrets FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "members write company secrets" ON public.company_secrets;
CREATE POLICY "members write company secrets" ON public.company_secrets FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "members update company secrets" ON public.company_secrets;
CREATE POLICY "members update company secrets" ON public.company_secrets FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "members delete company secrets" ON public.company_secrets;
CREATE POLICY "members delete company secrets" ON public.company_secrets FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS company_secrets_touch ON public.company_secrets;
CREATE TRIGGER company_secrets_touch BEFORE UPDATE ON public.company_secrets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket text NOT NULL,
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits int NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, key, window_start)
);
GRANT ALL ON public.rate_limits TO service_role;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _bucket text, _key text, _limit int, _window_seconds int
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ws timestamptz := date_trunc('second', now()) - (extract(epoch from now())::int % _window_seconds) * interval '1 second';
  current_hits int;
BEGIN
  INSERT INTO public.rate_limits(bucket, key, window_start, hits)
  VALUES (_bucket, _key, ws, 1)
  ON CONFLICT (bucket, key, window_start)
  DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO current_hits;
  DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 day';
  RETURN current_hits <= _limit;
END $$;

CREATE TABLE IF NOT EXISTS public.backup_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stamp text NOT NULL,
  status text NOT NULL CHECK (status IN ('ok','partial','failed')),
  bytes bigint NOT NULL DEFAULT 0,
  sha256 text NOT NULL,
  object_key text,
  destinations jsonb NOT NULL DEFAULT '[]'::jsonb,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS backup_runs_created_at_idx ON public.backup_runs (created_at DESC);
GRANT SELECT ON public.backup_runs TO authenticated;
GRANT ALL ON public.backup_runs TO service_role;
ALTER TABLE public.backup_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view backup runs" ON public.backup_runs;
CREATE POLICY "Admins view backup runs" ON public.backup_runs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.external_calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'ical' CHECK (kind IN ('ical','caldav')),
  url text NOT NULL,
  username text, password text, etag text,
  busy_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  sync_status text NOT NULL DEFAULT 'idle',
  last_sync_at timestamptz,
  last_sync_error text,
  last_event_count integer NOT NULL DEFAULT 0,
  writable boolean NOT NULL DEFAULT false,
  caldav_home text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_calendar_feeds TO authenticated;
GRANT ALL ON public.external_calendar_feeds TO service_role;
ALTER TABLE public.external_calendar_feeds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "feeds: members read" ON public.external_calendar_feeds;
CREATE POLICY "feeds: members read" ON public.external_calendar_feeds FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));
DROP POLICY IF EXISTS "feeds: members write" ON public.external_calendar_feeds;
CREATE POLICY "feeds: members write" ON public.external_calendar_feeds FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP POLICY IF EXISTS "feeds: members update" ON public.external_calendar_feeds;
CREATE POLICY "feeds: members update" ON public.external_calendar_feeds FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP POLICY IF EXISTS "feeds: members delete" ON public.external_calendar_feeds;
CREATE POLICY "feeds: members delete" ON public.external_calendar_feeds FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS trg_ecf_updated_at ON public.external_calendar_feeds;
CREATE TRIGGER trg_ecf_updated_at BEFORE UPDATE ON public.external_calendar_feeds FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS idx_ecf_staff ON public.external_calendar_feeds(staff_id);

CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  host_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  provider TEXT NOT NULL DEFAULT 'manual',
  join_url TEXT,
  gcal_event_id TEXT,
  gcal_calendar_id TEXT,
  attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meetings_company_time_idx ON public.meetings(company_id, scheduled_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meetings TO authenticated;
GRANT ALL ON public.meetings TO service_role;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members manage company meetings" ON public.meetings;
CREATE POLICY "members manage company meetings" ON public.meetings FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS meetings_touch ON public.meetings;
CREATE TRIGGER meetings_touch BEFORE UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.staff_hour_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  is_closed boolean NOT NULL DEFAULT false,
  start_time time,
  end_time time,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, override_date)
);
GRANT SELECT ON public.staff_hour_overrides TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_hour_overrides TO authenticated;
GRANT ALL ON public.staff_hour_overrides TO service_role;
ALTER TABLE public.staff_hour_overrides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read staff overrides for booking" ON public.staff_hour_overrides;
CREATE POLICY "Public can read staff overrides for booking" ON public.staff_hour_overrides FOR SELECT USING (true);
DROP POLICY IF EXISTS "Company members manage staff overrides" ON public.staff_hour_overrides;
CREATE POLICY "Company members manage staff overrides" ON public.staff_hour_overrides FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS tg_staff_hour_overrides_updated ON public.staff_hour_overrides;
CREATE TRIGGER tg_staff_hour_overrides_updated BEFORE UPDATE ON public.staff_hour_overrides FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS idx_staff_hour_overrides_lookup ON public.staff_hour_overrides (staff_id, override_date);

CREATE TABLE IF NOT EXISTS public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  trigger text NOT NULL CHECK (trigger IN ('booking_created','before_booking','after_booking','no_show','cancelled')),
  offset_minutes int NOT NULL DEFAULT 0,
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email','sms')),
  subject text,
  body text NOT NULL,
  service_id uuid REFERENCES public.services(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workflows TO authenticated;
GRANT ALL ON public.workflows TO service_role;
ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members manage workflows" ON public.workflows;
CREATE POLICY "members manage workflows" ON public.workflows FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS workflows_touch ON public.workflows;
CREATE TRIGGER workflows_touch BEFORE UPDATE ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  scheduled_for timestamptz NOT NULL,
  sent_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.workflow_runs TO authenticated;
GRANT ALL ON public.workflow_runs TO service_role;
ALTER TABLE public.workflow_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read workflow runs" ON public.workflow_runs;
CREATE POLICY "members read workflow runs" ON public.workflow_runs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workflows w WHERE w.id = workflow_runs.workflow_id AND public.is_company_member(w.company_id, auth.uid())));
CREATE INDEX IF NOT EXISTS workflow_runs_due_idx ON public.workflow_runs(status, scheduled_for) WHERE status='pending';

CREATE TABLE IF NOT EXISTS public.waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text,
  preferred_from timestamptz,
  preferred_to timestamptz,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','notified','booked','expired','cancelled')),
  notified_at timestamptz,
  notify_token text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.waitlist TO authenticated;
GRANT SELECT, INSERT ON public.waitlist TO anon;
GRANT ALL ON public.waitlist TO service_role;
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public can join waitlist" ON public.waitlist;
CREATE POLICY "public can join waitlist" ON public.waitlist FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "members manage waitlist" ON public.waitlist;
CREATE POLICY "members manage waitlist" ON public.waitlist FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS waitlist_touch ON public.waitlist;
CREATE TRIGGER waitlist_touch BEFORE UPDATE ON public.waitlist FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.routing_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name text NOT NULL,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  routes jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, slug)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.routing_forms TO authenticated;
GRANT SELECT ON public.routing_forms TO anon;
GRANT ALL ON public.routing_forms TO service_role;
ALTER TABLE public.routing_forms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public read enabled routing forms" ON public.routing_forms;
CREATE POLICY "public read enabled routing forms" ON public.routing_forms FOR SELECT TO anon, authenticated USING (enabled = true);
DROP POLICY IF EXISTS "members manage routing forms" ON public.routing_forms;
CREATE POLICY "members manage routing forms" ON public.routing_forms FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS routing_forms_touch ON public.routing_forms;
CREATE TRIGGER routing_forms_touch BEFORE UPDATE ON public.routing_forms FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.routing_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.routing_forms(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  matched_service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  matched_staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.routing_submissions TO authenticated;
GRANT INSERT ON public.routing_submissions TO anon, authenticated;
GRANT ALL ON public.routing_submissions TO service_role;
ALTER TABLE public.routing_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public submit routing" ON public.routing_submissions;
CREATE POLICY "public submit routing" ON public.routing_submissions FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "members read routing submissions" ON public.routing_submissions;
CREATE POLICY "members read routing submissions" ON public.routing_submissions FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.outbound_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  events text[] NOT NULL DEFAULT '{}',
  secret text,
  headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  kind text NOT NULL DEFAULT 'generic' CHECK (kind IN ('generic','zapier','make','n8n','hubspot','salesforce','slack')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outbound_webhooks TO authenticated;
GRANT ALL ON public.outbound_webhooks TO service_role;
ALTER TABLE public.outbound_webhooks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members manage webhooks" ON public.outbound_webhooks;
CREATE POLICY "members manage webhooks" ON public.outbound_webhooks FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS outbound_webhooks_touch ON public.outbound_webhooks;
CREATE TRIGGER outbound_webhooks_touch BEFORE UPDATE ON public.outbound_webhooks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES public.outbound_webhooks(id) ON DELETE CASCADE,
  event text NOT NULL,
  payload jsonb NOT NULL,
  status_code int,
  response_body text,
  attempts int NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  delivered_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.webhook_deliveries TO authenticated;
GRANT ALL ON public.webhook_deliveries TO service_role;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read deliveries" ON public.webhook_deliveries;
CREATE POLICY "members read deliveries" ON public.webhook_deliveries FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.outbound_webhooks w WHERE w.id = webhook_deliveries.webhook_id AND public.is_company_member(w.company_id, auth.uid())));
CREATE INDEX IF NOT EXISTS webhook_deliveries_retry_idx ON public.webhook_deliveries(next_retry_at) WHERE delivered_at IS NULL;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  category public.support_ticket_category NOT NULL DEFAULT 'other',
  status public.support_ticket_status NOT NULL DEFAULT 'open',
  priority smallint NOT NULL DEFAULT 3,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT INSERT ON public.support_tickets TO anon;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone can create ticket" ON public.support_tickets;
CREATE POLICY "anyone can create ticket" ON public.support_tickets FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "users read own tickets" ON public.support_tickets;
CREATE POLICY "users read own tickets" ON public.support_tickets FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "users update own ticket" ON public.support_tickets;
CREATE POLICY "users update own ticket" ON public.support_tickets FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "admins manage tickets" ON public.support_tickets;
CREATE POLICY "admins manage tickets" ON public.support_tickets FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));
DROP TRIGGER IF EXISTS support_tickets_touch ON public.support_tickets;
CREATE TRIGGER support_tickets_touch BEFORE UPDATE ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_user_idx ON public.support_tickets(user_id);

CREATE TABLE IF NOT EXISTS public.customer_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, company_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_accounts TO authenticated;
GRANT ALL ON public.customer_accounts TO service_role;
ALTER TABLE public.customer_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "customer reads own" ON public.customer_accounts;
CREATE POLICY "customer reads own" ON public.customer_accounts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_company_member(company_id, auth.uid()));
DROP POLICY IF EXISTS "customer manages own" ON public.customer_accounts;
CREATE POLICY "customer manages own" ON public.customer_accounts FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP TRIGGER IF EXISTS touch_customer_accounts ON public.customer_accounts;
CREATE TRIGGER touch_customer_accounts BEFORE UPDATE ON public.customer_accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.tenant_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subject text NOT NULL,
  body text,
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  customer_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);