CREATE TABLE IF NOT EXISTS public.system_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_tag text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','success','failed','rolled_back')),
  requested_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text,
  previous_tag text
);
GRANT SELECT, INSERT, UPDATE ON public.system_updates TO authenticated;
GRANT ALL ON public.system_updates TO service_role;
ALTER TABLE public.system_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "super_admin reads updates" ON public.system_updates
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "super_admin enqueues updates" ON public.system_updates
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));
CREATE INDEX IF NOT EXISTS system_updates_status_idx
  ON public.system_updates (status, created_at) WHERE status IN ('queued','running');