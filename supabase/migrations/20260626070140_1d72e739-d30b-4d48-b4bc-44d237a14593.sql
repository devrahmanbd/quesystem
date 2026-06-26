
-- Streaming log + per-stage progress for deploy jobs
ALTER TABLE public.system_updates
  ADD COLUMN IF NOT EXISTS log text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'deploy';

-- Worker (service_role) writes log/progress/status updates
GRANT UPDATE (log, progress, status, started_at, finished_at, error, previous_tag) ON public.system_updates TO service_role;

-- Audit trigger: record every state transition into audit_log
CREATE OR REPLACE FUNCTION public.system_updates_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  action_label text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    action_label := 'system.' || COALESCE(NEW.kind, 'deploy') || '.enqueued';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    action_label := 'system.' || COALESCE(NEW.kind, 'deploy') || '.' || NEW.status;
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.audit_log(actor_id, action, target_type, target_id, metadata)
  VALUES (
    NEW.requested_by,
    action_label,
    'system_update',
    NEW.id,
    jsonb_build_object(
      'tag', NEW.target_tag,
      'status', NEW.status,
      'previous_tag', NEW.previous_tag,
      'error', NEW.error,
      'started_at', NEW.started_at,
      'finished_at', NEW.finished_at
    )
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_system_updates_audit ON public.system_updates;
CREATE TRIGGER trg_system_updates_audit
  AFTER INSERT OR UPDATE OF status ON public.system_updates
  FOR EACH ROW EXECUTE FUNCTION public.system_updates_audit();
