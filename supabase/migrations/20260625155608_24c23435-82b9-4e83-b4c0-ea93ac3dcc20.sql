
-- 1. Self-service policies on services
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS cancellation_cutoff_hours int NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS cancellation_fee_cents int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reschedule_cutoff_hours int NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS allow_self_reschedule boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_self_cancel boolean NOT NULL DEFAULT true;

-- 2. Workflows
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
CREATE POLICY "members manage workflows" ON public.workflows
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
CREATE TRIGGER workflows_touch BEFORE UPDATE ON public.workflows
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3. Workflow runs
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
CREATE POLICY "members read workflow runs" ON public.workflow_runs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.workflows w
                  WHERE w.id = workflow_runs.workflow_id
                    AND public.is_company_member(w.company_id, auth.uid())));
CREATE INDEX IF NOT EXISTS workflow_runs_due_idx
  ON public.workflow_runs(status, scheduled_for) WHERE status='pending';

-- 4. Waitlist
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
CREATE POLICY "public can join waitlist" ON public.waitlist
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "members manage waitlist" ON public.waitlist
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
CREATE TRIGGER waitlist_touch BEFORE UPDATE ON public.waitlist
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 5. Routing forms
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
CREATE POLICY "public read enabled routing forms" ON public.routing_forms
  FOR SELECT TO anon, authenticated USING (enabled = true);
CREATE POLICY "members manage routing forms" ON public.routing_forms
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));
CREATE TRIGGER routing_forms_touch BEFORE UPDATE ON public.routing_forms
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 6. Routing submissions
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
CREATE POLICY "public submit routing" ON public.routing_submissions
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "members read routing submissions" ON public.routing_submissions
  FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));
