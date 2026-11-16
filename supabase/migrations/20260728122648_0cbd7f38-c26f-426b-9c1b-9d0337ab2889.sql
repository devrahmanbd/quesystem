-- ============================================================
-- Reconciliation chunk 1/4
-- ============================================================

DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('super_admin','owner','staff','admin','manager');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.booking_status AS ENUM ('pending','confirmed','completed','cancelled','no_show');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.cms_kind AS ENUM ('blog','doc','legal');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.seo_entity_type AS ENUM (
    'landing','marketing_page','cms_post','tenant_home','tenant_page','service','event','location','blog_post'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.support_ticket_status AS ENUM ('open','in_progress','resolved','closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.support_ticket_category AS ENUM ('account_recovery','billing','technical','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Placeholder helper stubs in case referenced before real definitions land
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.can_edit_cms(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'super_admin')
$$;

CREATE TABLE IF NOT EXISTS public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  status text NOT NULL DEFAULT 'sent',
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, event_key, channel)
);
GRANT SELECT ON public.notification_log TO authenticated;
GRANT ALL ON public.notification_log TO service_role;
ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members view their company log" ON public.notification_log;
DROP POLICY IF EXISTS "Members view their company log" ON public.notification_log;
CREATE POLICY "Members view their company log" ON public.notification_log FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));
CREATE INDEX IF NOT EXISTS notification_log_booking_idx ON public.notification_log (booking_id);

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_type text NOT NULL DEFAULT 'percent',
  discount_value integer NOT NULL,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT SELECT ON public.coupons TO anon;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members manage coupons" ON public.coupons;
DROP POLICY IF EXISTS "members manage coupons" ON public.coupons;
CREATE POLICY "members manage coupons" ON public.coupons FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP POLICY IF EXISTS "anon can read active coupons for validation" ON public.coupons;
DROP POLICY IF EXISTS "anon can read active coupons for validation" ON public.coupons;
CREATE POLICY "anon can read active coupons for validation" ON public.coupons FOR SELECT TO anon USING (is_active = true);
CREATE INDEX IF NOT EXISTS coupons_company_code_idx ON public.coupons(company_id, code);

CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  kind text NOT NULL,
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  description text,
  external_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallet_ledger TO authenticated;
GRANT ALL ON public.wallet_ledger TO service_role;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read ledger" ON public.wallet_ledger;
DROP POLICY IF EXISTS "members read ledger" ON public.wallet_ledger;
CREATE POLICY "members read ledger" ON public.wallet_ledger FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));
CREATE INDEX IF NOT EXISTS wallet_ledger_company_idx ON public.wallet_ledger(company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cms_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.cms_kind NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  excerpt text,
  body_md text NOT NULL DEFAULT '',
  cover_url text,
  seo_title text,
  seo_description text,
  published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, slug)
);
GRANT SELECT ON public.cms_posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.cms_posts TO authenticated;
GRANT ALL ON public.cms_posts TO service_role;
ALTER TABLE public.cms_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cms public read published" ON public.cms_posts;
DROP POLICY IF EXISTS "cms public read published" ON public.cms_posts;
CREATE POLICY "cms public read published" ON public.cms_posts FOR SELECT USING (published = true);
DROP POLICY IF EXISTS "cms editors read all" ON public.cms_posts;
DROP POLICY IF EXISTS "cms editors read all" ON public.cms_posts;
CREATE POLICY "cms editors read all" ON public.cms_posts FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
DROP POLICY IF EXISTS "cms editors write" ON public.cms_posts;
DROP POLICY IF EXISTS "cms editors write" ON public.cms_posts;
CREATE POLICY "cms editors write" ON public.cms_posts FOR ALL TO authenticated
  USING (public.can_edit_cms(auth.uid()))
  WITH CHECK (public.can_edit_cms(auth.uid()));
DROP TRIGGER IF EXISTS cms_posts_touch_updated_at ON public.cms_posts;
DROP TRIGGER IF EXISTS cms_posts_touch_updated_at ON public.cms_posts;
CREATE TRIGGER cms_posts_touch_updated_at BEFORE UPDATE ON public.cms_posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS cms_posts_kind_published_idx ON public.cms_posts (kind, published, published_at DESC);

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id bigserial PRIMARY KEY,
  session_id text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  tenant_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  path text,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  country text,
  user_agent text,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.analytics_events TO anon, authenticated;
GRANT SELECT ON public.analytics_events TO authenticated;
GRANT ALL ON public.analytics_events TO service_role;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "analytics anon insert" ON public.analytics_events;
DROP POLICY IF EXISTS "analytics anon insert" ON public.analytics_events;
CREATE POLICY "analytics anon insert" ON public.analytics_events FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "analytics tenant + super read" ON public.analytics_events;
DROP POLICY IF EXISTS "analytics tenant + super read" ON public.analytics_events;
CREATE POLICY "analytics tenant + super read" ON public.analytics_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR (tenant_id IS NOT NULL AND public.is_company_member(tenant_id, auth.uid())));
CREATE INDEX IF NOT EXISTS analytics_events_tenant_time_idx ON public.analytics_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_type_time_idx ON public.analytics_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_session_idx ON public.analytics_events (session_id, created_at);

CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  step text NOT NULL DEFAULT 'started',
  last_path text,
  customer_email text,
  amount_cents integer,
  abandoned_at timestamptz,
  completed_at timestamptz,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT, UPDATE ON public.checkout_sessions TO anon, authenticated;
GRANT SELECT ON public.checkout_sessions TO authenticated;
GRANT ALL ON public.checkout_sessions TO service_role;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "checkout anon insert" ON public.checkout_sessions;
DROP POLICY IF EXISTS "checkout anon insert" ON public.checkout_sessions;
CREATE POLICY "checkout anon insert" ON public.checkout_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "checkout anon update by session" ON public.checkout_sessions;
DROP POLICY IF EXISTS "checkout anon update by session" ON public.checkout_sessions;
CREATE POLICY "checkout anon update by session" ON public.checkout_sessions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "checkout tenant + super read" ON public.checkout_sessions;
DROP POLICY IF EXISTS "checkout tenant + super read" ON public.checkout_sessions;
CREATE POLICY "checkout tenant + super read" ON public.checkout_sessions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.is_company_member(tenant_id, auth.uid()));
DROP TRIGGER IF EXISTS checkout_sessions_touch ON public.checkout_sessions;
DROP TRIGGER IF EXISTS checkout_sessions_touch ON public.checkout_sessions;
CREATE TRIGGER checkout_sessions_touch BEFORE UPDATE ON public.checkout_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX IF NOT EXISTS checkout_sessions_tenant_time_idx ON public.checkout_sessions (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS checkout_sessions_session_idx ON public.checkout_sessions (session_id);

CREATE OR REPLACE FUNCTION public.mark_abandoned_checkouts() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE public.checkout_sessions
     SET abandoned_at = now()
   WHERE abandoned_at IS NULL AND completed_at IS NULL
     AND updated_at < now() - interval '30 minutes';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

CREATE TABLE IF NOT EXISTS public.forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  schema jsonb NOT NULL DEFAULT '{"fields":[]}'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  submission_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.forms TO authenticated;
GRANT SELECT ON public.forms TO anon;
GRANT ALL ON public.forms TO service_role;
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "forms public read active" ON public.forms;
DROP POLICY IF EXISTS "forms public read active" ON public.forms;
CREATE POLICY "forms public read active" ON public.forms FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "forms members manage" ON public.forms;
DROP POLICY IF EXISTS "forms members manage" ON public.forms;
CREATE POLICY "forms members manage" ON public.forms FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS forms_touch ON public.forms;
DROP TRIGGER IF EXISTS forms_touch ON public.forms;
CREATE TRIGGER forms_touch BEFORE UPDATE ON public.forms FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE IF EXISTS public.form_submissions
  ADD COLUMN IF NOT EXISTS form_id uuid REFERENCES public.forms(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.platform_observability (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  sentry_dsn text,
  sentry_org_slug text,
  sentry_project_slug text,
  sentry_environment text DEFAULT 'production',
  sentry_traces_sample_rate numeric DEFAULT 0.1,
  grafana_url text,
  grafana_dashboard_url text,
  prometheus_url text,
  prometheus_pushgateway_url text,
  prometheus_scrape_token text,
  tracking_enabled boolean NOT NULL DEFAULT false,
  gtm_container_id text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_observability TO authenticated;
GRANT ALL ON public.platform_observability TO service_role;
ALTER TABLE public.platform_observability ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super admin read observability" ON public.platform_observability;
DROP POLICY IF EXISTS "super admin read observability" ON public.platform_observability;
CREATE POLICY "super admin read observability" ON public.platform_observability FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));
DROP POLICY IF EXISTS "super admin write observability" ON public.platform_observability;
DROP POLICY IF EXISTS "super admin write observability" ON public.platform_observability;
CREATE POLICY "super admin write observability" ON public.platform_observability FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
INSERT INTO public.platform_observability (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_gtm_id() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT gtm_container_id FROM public.platform_observability ORDER BY updated_at DESC NULLS LAST LIMIT 1
$$;

CREATE TABLE IF NOT EXISTS public.platform_errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  level text NOT NULL DEFAULT 'error',
  source text NOT NULL DEFAULT 'client',
  message text NOT NULL,
  stack text,
  url text,
  user_id uuid,
  company_id uuid,
  context jsonb
);
CREATE INDEX IF NOT EXISTS platform_errors_occurred_at_idx ON public.platform_errors (occurred_at DESC);
CREATE INDEX IF NOT EXISTS platform_errors_level_idx ON public.platform_errors (level);
GRANT SELECT, INSERT ON public.platform_errors TO authenticated;
GRANT SELECT ON public.platform_errors TO anon;
GRANT ALL ON public.platform_errors TO service_role;
ALTER TABLE public.platform_errors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone can report errors" ON public.platform_errors;
DROP POLICY IF EXISTS "anyone can report errors" ON public.platform_errors;
CREATE POLICY "anyone can report errors" ON public.platform_errors
  FOR INSERT TO authenticated, anon WITH CHECK (true);
DROP POLICY IF EXISTS "super admin reads errors" ON public.platform_errors;
DROP POLICY IF EXISTS "super admin reads errors" ON public.platform_errors;
CREATE POLICY "super admin reads errors" ON public.platform_errors FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE TABLE IF NOT EXISTS public.cms_post_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.cms_posts(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  snapshot jsonb NOT NULL,
  change_note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, version_number)
);
CREATE INDEX IF NOT EXISTS cms_post_versions_post_idx ON public.cms_post_versions(post_id, version_number DESC);
GRANT SELECT, INSERT ON public.cms_post_versions TO authenticated;
GRANT ALL ON public.cms_post_versions TO service_role;
ALTER TABLE public.cms_post_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cms versions read" ON public.cms_post_versions;
DROP POLICY IF EXISTS "cms versions read" ON public.cms_post_versions;
CREATE POLICY "cms versions read" ON public.cms_post_versions FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
DROP POLICY IF EXISTS "cms versions write" ON public.cms_post_versions;
DROP POLICY IF EXISTS "cms versions write" ON public.cms_post_versions;
CREATE POLICY "cms versions write" ON public.cms_post_versions FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_cms(auth.uid()));

CREATE TABLE IF NOT EXISTS public.cms_regen_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger text NOT NULL,
  post_id uuid,
  status text NOT NULL DEFAULT 'pending',
  error text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cms_regen_jobs_created_idx ON public.cms_regen_jobs(created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.cms_regen_jobs TO authenticated;
GRANT ALL ON public.cms_regen_jobs TO service_role;
ALTER TABLE public.cms_regen_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "regen jobs read" ON public.cms_regen_jobs;
DROP POLICY IF EXISTS "regen jobs read" ON public.cms_regen_jobs;
CREATE POLICY "regen jobs read" ON public.cms_regen_jobs FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
DROP POLICY IF EXISTS "regen jobs insert" ON public.cms_regen_jobs;
DROP POLICY IF EXISTS "regen jobs insert" ON public.cms_regen_jobs;
CREATE POLICY "regen jobs insert" ON public.cms_regen_jobs FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_cms(auth.uid()));
DROP POLICY IF EXISTS "regen jobs update" ON public.cms_regen_jobs;
DROP POLICY IF EXISTS "regen jobs update" ON public.cms_regen_jobs;
CREATE POLICY "regen jobs update" ON public.cms_regen_jobs FOR UPDATE TO authenticated
  USING (public.can_edit_cms(auth.uid()))
  WITH CHECK (public.can_edit_cms(auth.uid()));

CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote text NOT NULL,
  author_name text NOT NULL,
  author_role text,
  author_avatar_url text,
  rating int NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  is_published boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.testimonials TO anon, authenticated;
GRANT ALL ON public.testimonials TO service_role;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can read published testimonials" ON public.testimonials;
DROP POLICY IF EXISTS "Public can read published testimonials" ON public.testimonials;
CREATE POLICY "Public can read published testimonials" ON public.testimonials FOR SELECT USING (is_published = true);
DROP POLICY IF EXISTS "Super admin manages testimonials" ON public.testimonials;
DROP POLICY IF EXISTS "Super admin manages testimonials" ON public.testimonials;
CREATE POLICY "Super admin manages testimonials" ON public.testimonials FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TABLE IF NOT EXISTS public.seo_meta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type public.seo_entity_type NOT NULL,
  entity_id text NOT NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  focus_keyword text,
  title text,
  description text,
  canonical text,
  og_title text,
  og_description text,
  og_image text,
  twitter_card text DEFAULT 'summary_large_image',
  robots_index boolean NOT NULL DEFAULT true,
  robots_follow boolean NOT NULL DEFAULT true,
  schema_type text,
  schema_json jsonb,
  breadcrumb_label text,
  redirect_to text,
  redirect_code int,
  score int NOT NULL DEFAULT 0,
  analysis jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS seo_meta_company_idx ON public.seo_meta(company_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_meta TO authenticated;
GRANT SELECT ON public.seo_meta TO anon;
GRANT ALL ON public.seo_meta TO service_role;
ALTER TABLE public.seo_meta ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "seo_meta public read" ON public.seo_meta;
DROP POLICY IF EXISTS "seo_meta public read" ON public.seo_meta;
CREATE POLICY "seo_meta public read" ON public.seo_meta FOR SELECT USING (true);
DROP POLICY IF EXISTS "seo_meta super admin manage" ON public.seo_meta;
DROP POLICY IF EXISTS "seo_meta super admin manage" ON public.seo_meta;
CREATE POLICY "seo_meta super admin manage" ON public.seo_meta FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "seo_meta company members manage" ON public.seo_meta;
DROP POLICY IF EXISTS "seo_meta company members manage" ON public.seo_meta;
CREATE POLICY "seo_meta company members manage" ON public.seo_meta FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
DROP TRIGGER IF EXISTS seo_meta_touch ON public.seo_meta;
DROP TRIGGER IF EXISTS seo_meta_touch ON public.seo_meta;
CREATE TRIGGER seo_meta_touch BEFORE UPDATE ON public.seo_meta FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.seo_redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  from_path text NOT NULL,
  to_path text NOT NULL,
  status_code int NOT NULL DEFAULT 301,
  hits int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, from_path)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_redirects TO authenticated;
GRANT SELECT ON public.seo_redirects TO anon;
GRANT ALL ON public.seo_redirects TO service_role;
ALTER TABLE public.seo_redirects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "seo_redirects public read" ON public.seo_redirects;
DROP POLICY IF EXISTS "seo_redirects public read" ON public.seo_redirects;
CREATE POLICY "seo_redirects public read" ON public.seo_redirects FOR SELECT USING (true);
DROP POLICY IF EXISTS "seo_redirects super admin manage" ON public.seo_redirects;
DROP POLICY IF EXISTS "seo_redirects super admin manage" ON public.seo_redirects;
CREATE POLICY "seo_redirects super admin manage" ON public.seo_redirects FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "seo_redirects tenants manage" ON public.seo_redirects;
DROP POLICY IF EXISTS "seo_redirects tenants manage" ON public.seo_redirects;
CREATE POLICY "seo_redirects tenants manage" ON public.seo_redirects FOR ALL TO authenticated
  USING (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()))
  WITH CHECK (company_id IS NOT NULL AND public.is_company_member(company_id, auth.uid()));
