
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

CREATE POLICY "regen jobs read" ON public.cms_regen_jobs FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
CREATE POLICY "regen jobs insert" ON public.cms_regen_jobs FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_cms(auth.uid()));
CREATE POLICY "regen jobs update" ON public.cms_regen_jobs FOR UPDATE TO authenticated
  USING (public.can_edit_cms(auth.uid()))
  WITH CHECK (public.can_edit_cms(auth.uid()));
