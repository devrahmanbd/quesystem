
-- Form submissions captured from public CMS form blocks
CREATE TABLE public.form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  page_id uuid REFERENCES public.pages(id) ON DELETE SET NULL,
  block_id text,
  form_name text,
  name text,
  email text,
  phone text,
  subject text,
  message text,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','replied','archived')),
  reply text,
  replied_at timestamptz,
  replied_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT INSERT ON public.form_submissions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_submissions TO authenticated;
GRANT ALL ON public.form_submissions TO service_role;

ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;

-- Anyone may insert (public form). We don't return rows to anon.
CREATE POLICY "anon can submit"
  ON public.form_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Company members can read / update / delete their submissions
CREATE POLICY "members read"
  ON public.form_submissions FOR SELECT
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "members update"
  ON public.form_submissions FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "members delete"
  ON public.form_submissions FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER touch_form_submissions_updated_at
  BEFORE UPDATE ON public.form_submissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX form_submissions_company_created_idx
  ON public.form_submissions (company_id, created_at DESC);

-- Customer self-view: authenticated user can read bookings made with their email
CREATE POLICY "customer reads own bookings by email"
  ON public.bookings FOR SELECT
  TO authenticated
  USING (customer_email = (auth.jwt() ->> 'email'));
