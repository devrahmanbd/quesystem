-- Phase C (TODO.md steps 40 & 42) — post operation ledger + autosave cron.
--
-- 40: post transitions (submit/return/publish/schedule/unpublish/trash/restore)
--     are replay-safe through the same append-only ledger pattern as cms posts.
--     Commands extend the cms set with the governed lifecycle verbs.
-- 42: pg_cron schedules purge_stale_autosaves() daily when the extension is
--     available (self-hosted installs without pg_cron fall back to calling the
--     function from the maintenance cron documented in DEPLOYMENT.md).

CREATE TABLE IF NOT EXISTS public.post_operation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  post_id uuid,
  company_id uuid,
  command text NOT NULL CHECK (command IN (
    'create', 'save_draft', 'submit_for_review', 'return_to_draft',
    'publish_reviewed', 'schedule', 'unpublish', 'trash', 'restore'
  )),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS post_operation_events_post_idx
  ON public.post_operation_events (post_id, created_at DESC);

GRANT SELECT ON public.post_operation_events TO authenticated;
GRANT ALL ON public.post_operation_events TO service_role;
ALTER TABLE public.post_operation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "post ops members read" ON public.post_operation_events FOR SELECT TO authenticated USING (
  company_id IS NULL OR public.is_company_member(company_id, auth.uid())
);

CREATE OR REPLACE FUNCTION public.enforce_post_operation_event_integrity()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'post_operation_events is append-only';
END;
$$;
DROP TRIGGER IF EXISTS post_ops_no_update ON public.post_operation_events;
CREATE TRIGGER post_ops_no_update BEFORE UPDATE ON public.post_operation_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_operation_event_integrity();
DROP TRIGGER IF EXISTS post_ops_no_delete ON public.post_operation_events;
CREATE TRIGGER post_ops_no_delete BEFORE DELETE ON public.post_operation_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_operation_event_integrity();

-- 42: daily autosave purge when pg_cron is available (Supabase self-hosted: yes).
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron')
     AND NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    CREATE EXTENSION pg_cron;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('purge-stale-content-autosaves')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-stale-content-autosaves');
    PERFORM cron.schedule(
      'purge-stale-content-autosaves',
      '17 4 * * *',
      $$SELECT public.purge_stale_autosaves()$$
    );
  END IF;
END $do$;
