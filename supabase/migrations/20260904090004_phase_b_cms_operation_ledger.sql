-- Phase B (TODO.md step 21) — idempotency ledger for CMS post operations.
--
-- Governed page mutations are already replay-safe (page_lifecycle_events with
-- a UNIQUE operation_id). This lands the same contract for CMS post
-- publish/unpublish/create/update/delete: callers pass an operation_id; a
-- replayed id returns the recorded result instead of re-executing.
--
-- Append-only, like page_lifecycle_events: immutability triggers at the
-- storage layer, service-role writes from the app, editor read for ops UI.

CREATE TABLE IF NOT EXISTS public.cms_operation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  command text NOT NULL CHECK (command IN ('create', 'update', 'publish', 'unpublish', 'delete')),
  post_id uuid,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cms_operation_events_post_idx
  ON public.cms_operation_events (post_id, created_at DESC);
CREATE INDEX IF NOT EXISTS cms_operation_events_actor_idx
  ON public.cms_operation_events (actor_id, created_at DESC);

GRANT SELECT ON public.cms_operation_events TO authenticated;
GRANT ALL ON public.cms_operation_events TO service_role;
ALTER TABLE public.cms_operation_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cms ops editors read" ON public.cms_operation_events
  FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));

CREATE OR REPLACE FUNCTION public.enforce_cms_operation_event_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'cms_operation_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS cms_ops_no_update ON public.cms_operation_events;
CREATE TRIGGER cms_ops_no_update
  BEFORE UPDATE ON public.cms_operation_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_cms_operation_event_integrity();

DROP TRIGGER IF EXISTS cms_ops_no_delete ON public.cms_operation_events;
CREATE TRIGGER cms_ops_no_delete
  BEFORE DELETE ON public.cms_operation_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_cms_operation_event_integrity();
