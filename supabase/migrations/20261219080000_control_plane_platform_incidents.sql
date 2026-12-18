-- QUE Platform Control Plane (Wave 4): platform incidents.
--
-- Observability had platform_errors + alerts but no incident record:
-- nothing captured investigation notes or resolution history. Additive
-- only: platform_incidents (mutable status lifecycle) +
-- platform_incident_notes (append-only history). RLS super-admin
-- SELECT; writes via service_role from AAL2 super-admin server
-- functions (assertSuperAdmin in app layer). Authored, NOT applied
-- to production in this wave.

CREATE TABLE IF NOT EXISTS public.platform_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
  severity text NOT NULL DEFAULT 'medium'
    CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'resolved', 'closed')),
  source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'platform_error', 'alert', 'security_event')),
  source_ref text,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  opened_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_incidents_status_created_idx
  ON public.platform_incidents (status, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_incidents_severity_created_idx
  ON public.platform_incidents (severity, created_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_incident_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES public.platform_incidents(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 8000),
  status_from text,
  status_to text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_incident_notes_incident_created_idx
  ON public.platform_incident_notes (incident_id, created_at DESC);

DROP TRIGGER IF EXISTS platform_incident_notes_append_only
  ON public.platform_incident_notes;
CREATE TRIGGER platform_incident_notes_append_only
  BEFORE UPDATE OR DELETE ON public.platform_incident_notes
  FOR EACH ROW EXECUTE FUNCTION public.control_plane_forbid_mutation();

ALTER TABLE public.platform_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_incident_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_incidents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.platform_incident_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_incidents TO authenticated;
GRANT SELECT ON public.platform_incident_notes TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.platform_incidents TO service_role;
GRANT SELECT, INSERT ON public.platform_incident_notes TO service_role;

DROP POLICY IF EXISTS "super admins read platform incidents" ON public.platform_incidents;
CREATE POLICY "super admins read platform incidents" ON public.platform_incidents
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "super admins read platform incident notes" ON public.platform_incident_notes;
CREATE POLICY "super admins read platform incident notes" ON public.platform_incident_notes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
