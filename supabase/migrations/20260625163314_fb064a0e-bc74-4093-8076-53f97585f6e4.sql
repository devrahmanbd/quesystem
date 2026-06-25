
DO $$ BEGIN
  CREATE TYPE public.support_ticket_status AS ENUM ('open','in_progress','resolved','closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.support_ticket_category AS ENUM ('account_recovery','billing','technical','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  category public.support_ticket_category NOT NULL DEFAULT 'other',
  status public.support_ticket_status NOT NULL DEFAULT 'open',
  priority smallint NOT NULL DEFAULT 3,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT INSERT ON public.support_tickets TO anon;
GRANT ALL ON public.support_tickets TO service_role;

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can create ticket" ON public.support_tickets;
CREATE POLICY "anyone can create ticket" ON public.support_tickets
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "users read own tickets" ON public.support_tickets;
CREATE POLICY "users read own tickets" ON public.support_tickets
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin'));

DROP POLICY IF EXISTS "users update own ticket" ON public.support_tickets;
CREATE POLICY "users update own ticket" ON public.support_tickets
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "admins manage tickets" ON public.support_tickets;
CREATE POLICY "admins manage tickets" ON public.support_tickets
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

DROP TRIGGER IF EXISTS support_tickets_touch ON public.support_tickets;
CREATE TRIGGER support_tickets_touch BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_user_idx ON public.support_tickets(user_id);
