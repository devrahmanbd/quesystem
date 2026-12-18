-- QUE Platform Control Plane (Wave 2): support ticket indexes + notes.
--
-- support_tickets already has assigned_to/admin_notes and
-- (status, created_at) + (user_id) indexes; tenant_tickets has
-- assigned_to but no admin search indexes. Missing: priority/category/
-- assignee queue indexes and an append-only internal notes thread for
-- platform support tickets (admin_notes is a single overwritten field,
-- so note history was lost on every edit). Additive only.

CREATE INDEX IF NOT EXISTS support_tickets_priority_created_idx
  ON public.support_tickets (priority, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_category_created_idx
  ON public.support_tickets (category, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_assigned_status_idx
  ON public.support_tickets (assigned_to, status)
  WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS tenant_tickets_company_status_created_idx
  ON public.tenant_tickets (company_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS tenant_tickets_assigned_status_idx
  ON public.tenant_tickets (assigned_to, status)
  WHERE assigned_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS tenant_tickets_priority_created_idx
  ON public.tenant_tickets (priority, created_at DESC);

CREATE TABLE IF NOT EXISTS public.support_ticket_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 8000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_ticket_notes_ticket_created_idx
  ON public.support_ticket_notes (ticket_id, created_at DESC);

DROP TRIGGER IF EXISTS support_ticket_notes_append_only ON public.support_ticket_notes;
CREATE TRIGGER support_ticket_notes_append_only
  BEFORE UPDATE OR DELETE ON public.support_ticket_notes
  FOR EACH ROW EXECUTE FUNCTION public.control_plane_forbid_mutation();

ALTER TABLE public.support_ticket_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_ticket_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.support_ticket_notes TO authenticated;
GRANT SELECT, INSERT ON public.support_ticket_notes TO service_role;

DROP POLICY IF EXISTS "super admins read support ticket notes"
  ON public.support_ticket_notes;
CREATE POLICY "super admins read support ticket notes"
  ON public.support_ticket_notes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
