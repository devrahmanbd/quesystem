-- Workspace notifications feed (owner dashboard bell backend).
-- public.notifications / notification_log / reminders are outbound send
-- records (recipient is an email/phone string, no read state) and cannot
-- serve as an in-app feed. This table is the per-user in-app feed:
-- recipient identity, title/body/action target, read state, dedupe.
-- Rows are produced only by the definer triggers below from real events
-- (recovery task opened, slot released, booking awaiting confirmation,
-- waitlist joined). No synthetic rows, no backfill.
CREATE TABLE IF NOT EXISTS public.workspace_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN (
    'recovery_task', 'released_slot', 'booking_pending', 'waitlist_join'
  )),
  title text NOT NULL,
  body text,
  href text NOT NULL,
  dedupe_key text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recipient_user_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS workspace_notifications_recipient_idx
  ON public.workspace_notifications (recipient_user_id, read_at, created_at DESC);

ALTER TABLE public.workspace_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_notifications FROM PUBLIC, anon;
GRANT SELECT ON public.workspace_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.workspace_notifications TO authenticated;
GRANT ALL ON public.workspace_notifications TO service_role;

DROP POLICY IF EXISTS "workspace notifications recipient read" ON public.workspace_notifications;
CREATE POLICY "workspace notifications recipient read"
  ON public.workspace_notifications FOR SELECT TO authenticated
  USING (recipient_user_id = auth.uid());
DROP POLICY IF EXISTS "workspace notifications recipient mark read" ON public.workspace_notifications;
CREATE POLICY "workspace notifications recipient mark read"
  ON public.workspace_notifications FOR UPDATE TO authenticated
  USING (recipient_user_id = auth.uid())
  WITH CHECK (recipient_user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notify_workspace_owner(
  _company_id uuid, _kind text, _title text, _body text, _href text, _dedupe_key text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  owner_id uuid;
BEGIN
  SELECT c.owner_id INTO owner_id FROM public.companies c WHERE c.id = _company_id;
  IF owner_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.workspace_notifications
    (company_id, recipient_user_id, kind, title, body, href, dedupe_key)
  VALUES (_company_id, owner_id, _kind, _title, _body, _href, _dedupe_key)
  ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_workspace_owner(uuid, text, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_workspace_owner(uuid, text, text, text, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.workspace_notify_followup_task() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.notify_workspace_owner(
    NEW.company_id, 'recovery_task', NEW.title, NEW.description,
    '/dashboard/recovery', 'followup:' || NEW.id::text);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS workspace_notify_followup_task ON public.followup_tasks;
CREATE TRIGGER workspace_notify_followup_task
  AFTER INSERT ON public.followup_tasks
  FOR EACH ROW EXECUTE FUNCTION public.workspace_notify_followup_task();

CREATE OR REPLACE FUNCTION public.workspace_notify_released_slot() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.notify_workspace_owner(
    NEW.company_id, 'released_slot', 'A booked slot was released',
    'Check eligible waitlist matches in Recovery.',
    '/dashboard/recovery', 'released-slot:' || NEW.id::text);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS workspace_notify_released_slot ON public.released_slots;
CREATE TRIGGER workspace_notify_released_slot
  AFTER INSERT ON public.released_slots
  FOR EACH ROW EXECUTE FUNCTION public.workspace_notify_released_slot();

CREATE OR REPLACE FUNCTION public.workspace_notify_booking_pending() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    PERFORM public.notify_workspace_owner(
      NEW.company_id, 'booking_pending', 'Booking awaiting confirmation',
      NULL, '/dashboard/bookings', 'booking-pending:' || NEW.id::text);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS workspace_notify_booking_pending ON public.bookings;
CREATE TRIGGER workspace_notify_booking_pending
  AFTER INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.workspace_notify_booking_pending();

CREATE OR REPLACE FUNCTION public.workspace_notify_waitlist_join() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.notify_workspace_owner(
    NEW.company_id, 'waitlist_join', 'Customer joined the waitlist',
    NEW.customer_name, '/dashboard/recovery', 'waitlist:' || NEW.id::text);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS workspace_notify_waitlist_join ON public.waitlist;
CREATE TRIGGER workspace_notify_waitlist_join
  AFTER INSERT ON public.waitlist
  FOR EACH ROW EXECUTE FUNCTION public.workspace_notify_waitlist_join();

NOTIFY pgrst, 'reload schema';
