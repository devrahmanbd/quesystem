GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_tickets TO authenticated;
GRANT ALL ON public.tenant_tickets TO service_role;
ALTER TABLE public.tenant_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant ticket member access" ON public.tenant_tickets;
CREATE POLICY "tenant ticket member access" ON public.tenant_tickets FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS touch_tenant_tickets ON public.tenant_tickets;
CREATE TRIGGER touch_tenant_tickets BEFORE UPDATE ON public.tenant_tickets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Column additions on existing tables
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS secondary_color text,
  ADD COLUMN IF NOT EXISTS font_heading text,
  ADD COLUMN IF NOT EXISTS font_body text,
  ADD COLUMN IF NOT EXISTS custom_css text,
  ADD COLUMN IF NOT EXISTS custom_domain text,
  ADD COLUMN IF NOT EXISTS template_key text NOT NULL DEFAULT 'editorial',
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_reason text;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS google_event_id text,
  ADD COLUMN IF NOT EXISTS google_calendar_id text,
  ADD COLUMN IF NOT EXISTS recurrence_parent_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recurrence_index integer,
  ADD COLUMN IF NOT EXISTS management_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS meeting_provider text,
  ADD COLUMN IF NOT EXISTS meeting_url text,
  ADD COLUMN IF NOT EXISTS meeting_id text,
  ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_account_id uuid REFERENCES public.customer_accounts(id) ON DELETE SET NULL;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_event boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS event_start_at timestamptz,
  ADD COLUMN IF NOT EXISTS event_end_at timestamptz,
  ADD COLUMN IF NOT EXISTS max_party_size integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS allow_group boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS min_notice_minutes int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS booking_window_days int NOT NULL DEFAULT 60;

ALTER TABLE public.staff_members ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL;
ALTER TABLE public.page_versions ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;

ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS custom_roles_enabled boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS max_customers integer,
  ADD COLUMN IF NOT EXISTS max_branches integer,
  ADD COLUMN IF NOT EXISTS max_blog_posts integer,
  ADD COLUMN IF NOT EXISTS max_newsletter_subscribers integer,
  ADD COLUMN IF NOT EXISTS media_storage_mb integer,
  ADD COLUMN IF NOT EXISTS allow_remove_branding boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_custom_domain boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_white_label boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_priority_support boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_interval text NOT NULL DEFAULT 'month',
  ADD COLUMN IF NOT EXISTS trial_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stripe_price_id text;

-- Drop NOT NULL on plans.max_bookings_per_month so TS type becomes nullable-safe
DO $$ BEGIN
  ALTER TABLE public.plans ALTER COLUMN max_bookings_per_month DROP NOT NULL;
EXCEPTION WHEN undefined_column THEN NULL; WHEN others THEN NULL; END $$;

ALTER TABLE public.staff_calendar_connections
  ADD COLUMN IF NOT EXISTS sync_status text NOT NULL DEFAULT 'idle',
  ADD COLUMN IF NOT EXISTS last_sync_error text,
  ADD COLUMN IF NOT EXISTS last_sync_event_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.system_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_tag text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','success','failed','rolled_back')),
  requested_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text,
  previous_tag text,
  log text NOT NULL DEFAULT '',
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  kind text NOT NULL DEFAULT 'deploy'
);
GRANT SELECT, INSERT, UPDATE ON public.system_updates TO authenticated;
GRANT ALL ON public.system_updates TO service_role;
GRANT UPDATE (log, progress, status, started_at, finished_at, error, previous_tag) ON public.system_updates TO service_role;
ALTER TABLE public.system_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin reads updates" ON public.system_updates;
CREATE POLICY "super_admin reads updates" ON public.system_updates FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "super_admin enqueues updates" ON public.system_updates;
CREATE POLICY "super_admin enqueues updates" ON public.system_updates FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
CREATE INDEX IF NOT EXISTS system_updates_status_idx ON public.system_updates (status, created_at) WHERE status IN ('queued','running');

ALTER TABLE public.builder_sites ADD COLUMN IF NOT EXISTS theme_synced_from_company_at timestamptz;

INSERT INTO public.platform_settings(key, value, description) VALUES
  ('SCIM_DEFAULT_COMPANY_ID', '', 'Optional company UUID to bind SCIM-provisioned users to'),
  ('SCIM_DEFAULT_CUSTOM_ROLE_ID', '', 'Optional custom_roles.id to grant to SCIM-provisioned users')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.domain_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  domain text,
  outcome text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.domain_audit_log TO authenticated;
GRANT ALL ON public.domain_audit_log TO service_role;
ALTER TABLE public.domain_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read domain audit" ON public.domain_audit_log;
CREATE POLICY "members read domain audit" ON public.domain_audit_log FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "members write domain audit" ON public.domain_audit_log;
CREATE POLICY "members write domain audit" ON public.domain_audit_log FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'::app_role));
CREATE INDEX IF NOT EXISTS domain_audit_log_company_idx ON public.domain_audit_log(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON public.analytics_events (created_at);
CREATE INDEX IF NOT EXISTS platform_errors_occurred_at_idx ON public.platform_errors (occurred_at);

CREATE TABLE IF NOT EXISTS public.observability_prune_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  analytics_deleted bigint NOT NULL DEFAULT 0,
  errors_deleted bigint NOT NULL DEFAULT 0,
  notifications_deleted bigint NOT NULL DEFAULT 0,
  duration_ms integer NOT NULL DEFAULT 0,
  ok boolean NOT NULL DEFAULT true,
  error text
);
GRANT SELECT ON public.observability_prune_log TO authenticated;
GRANT ALL ON public.observability_prune_log TO service_role;
ALTER TABLE public.observability_prune_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "prune log super admin read" ON public.observability_prune_log;
CREATE POLICY "prune log super admin read" ON public.observability_prune_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));
CREATE INDEX IF NOT EXISTS observability_prune_log_ran_at_idx ON public.observability_prune_log (ran_at DESC);

CREATE OR REPLACE FUNCTION public.prune_observability(
  _analytics_days integer DEFAULT 90,
  _errors_days integer DEFAULT 30,
  _notifications_days integer DEFAULT 90
) RETURNS TABLE(table_name text, deleted_rows bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE n bigint; started timestamptz := clock_timestamp(); a bigint := 0; e bigint := 0; nn bigint := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.analytics_events WHERE created_at < now() - make_interval(days => _analytics_days);
  GET DIAGNOSTICS n = ROW_COUNT; a := n;
  table_name := 'analytics_events'; deleted_rows := n; RETURN NEXT;
  DELETE FROM public.platform_errors WHERE occurred_at < now() - make_interval(days => _errors_days);
  GET DIAGNOSTICS n = ROW_COUNT; e := n;
  table_name := 'platform_errors'; deleted_rows := n; RETURN NEXT;
  DELETE FROM public.notification_log WHERE created_at < now() - make_interval(days => _notifications_days);
  GET DIAGNOSTICS n = ROW_COUNT; nn := n;
  table_name := 'notification_log'; deleted_rows := n; RETURN NEXT;
  INSERT INTO public.observability_prune_log(analytics_deleted, errors_deleted, notifications_deleted, duration_ms, ok)
    VALUES (a, e, nn, (EXTRACT(EPOCH FROM (clock_timestamp() - started)) * 1000)::int, true);
  RETURN;
END $function$;

CREATE TABLE IF NOT EXISTS public.experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  description text,
  enabled boolean NOT NULL DEFAULT true,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.experiments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.experiments TO authenticated;
GRANT ALL ON public.experiments TO service_role;
ALTER TABLE public.experiments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read enabled experiments" ON public.experiments;
CREATE POLICY "Anyone can read enabled experiments" ON public.experiments FOR SELECT
  USING (enabled = true OR public.has_role(auth.uid(), 'super_admin'::app_role));
DROP POLICY IF EXISTS "Super admins manage experiments" ON public.experiments;
CREATE POLICY "Super admins manage experiments" ON public.experiments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
DROP TRIGGER IF EXISTS experiments_touch_updated_at ON public.experiments;
CREATE TRIGGER experiments_touch_updated_at BEFORE UPDATE ON public.experiments FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Missing RPC referenced by booking.functions.ts
CREATE OR REPLACE FUNCTION public.count_service_bookings(_service_id uuid, _from timestamptz, _to timestamptz)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(count(*),0)::int FROM public.bookings
   WHERE service_id = _service_id
     AND scheduled_at >= _from AND scheduled_at < _to
     AND status <> 'cancelled'::public.booking_status
$$;

-- Hardened public insert policies
DROP POLICY IF EXISTS "analytics anon insert" ON public.analytics_events;
CREATE POLICY "analytics anon insert" ON public.analytics_events FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());
DROP POLICY IF EXISTS "Anyone can submit a marketing lead" ON public.marketing_leads;
CREATE POLICY "Anyone can submit a marketing lead" ON public.marketing_leads FOR INSERT TO anon, authenticated
  WITH CHECK (email IS NOT NULL AND char_length(email) <= 320 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
DROP POLICY IF EXISTS "Anyone can subscribe" ON public.newsletter_subscribers;
CREATE POLICY "Anyone can subscribe" ON public.newsletter_subscribers FOR INSERT TO anon, authenticated
  WITH CHECK (company_id IS NOT NULL AND email IS NOT NULL AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
DROP POLICY IF EXISTS "anyone can report errors" ON public.platform_errors;
CREATE POLICY "anyone can report errors" ON public.platform_errors FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());
DROP POLICY IF EXISTS "public submit routing" ON public.routing_submissions;
CREATE POLICY "public submit routing" ON public.routing_submissions FOR INSERT TO anon, authenticated
  WITH CHECK (form_id IS NOT NULL);
DROP POLICY IF EXISTS "anyone can create ticket" ON public.support_tickets;
CREATE POLICY "anyone can create ticket" ON public.support_tickets FOR INSERT TO anon, authenticated
  WITH CHECK ((auth.uid() IS NULL AND user_id IS NULL AND contact_email IS NOT NULL) OR user_id = auth.uid());