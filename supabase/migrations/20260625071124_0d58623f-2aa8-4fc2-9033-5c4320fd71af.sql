
CREATE TABLE public.platform_observability (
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
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_observability TO authenticated;
GRANT ALL ON public.platform_observability TO service_role;

ALTER TABLE public.platform_observability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super admin read observability" ON public.platform_observability
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "super admin write observability" ON public.platform_observability
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

INSERT INTO public.platform_observability (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE public.platform_errors (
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

CREATE INDEX platform_errors_occurred_at_idx ON public.platform_errors (occurred_at DESC);
CREATE INDEX platform_errors_level_idx ON public.platform_errors (level);

GRANT SELECT, INSERT ON public.platform_errors TO authenticated;
GRANT SELECT ON public.platform_errors TO anon;
GRANT ALL ON public.platform_errors TO service_role;

ALTER TABLE public.platform_errors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone can report errors" ON public.platform_errors
  FOR INSERT TO authenticated, anon WITH CHECK (true);
CREATE POLICY "super admin reads errors" ON public.platform_errors
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
