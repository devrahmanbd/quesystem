
CREATE TABLE public.backup_runs (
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
CREATE INDEX backup_runs_created_at_idx ON public.backup_runs (created_at DESC);
GRANT SELECT ON public.backup_runs TO authenticated;
GRANT ALL ON public.backup_runs TO service_role;
ALTER TABLE public.backup_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view backup runs" ON public.backup_runs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));
