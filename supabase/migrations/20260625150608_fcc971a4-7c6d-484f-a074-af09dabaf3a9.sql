
ALTER TABLE public.staff_calendar_connections
  ADD COLUMN IF NOT EXISTS sync_status text NOT NULL DEFAULT 'idle',
  ADD COLUMN IF NOT EXISTS last_sync_error text,
  ADD COLUMN IF NOT EXISTS last_sync_event_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.external_calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'ical' CHECK (kind IN ('ical','caldav')),
  url text NOT NULL,
  username text,
  password text,
  etag text,
  busy_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  sync_status text NOT NULL DEFAULT 'idle',
  last_sync_at timestamptz,
  last_sync_error text,
  last_event_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_calendar_feeds TO authenticated;
GRANT ALL ON public.external_calendar_feeds TO service_role;

ALTER TABLE public.external_calendar_feeds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feeds: members read"
  ON public.external_calendar_feeds FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "feeds: members write"
  ON public.external_calendar_feeds FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "feeds: members update"
  ON public.external_calendar_feeds FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "feeds: members delete"
  ON public.external_calendar_feeds FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER trg_ecf_updated_at
  BEFORE UPDATE ON public.external_calendar_feeds
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_ecf_staff ON public.external_calendar_feeds(staff_id);
