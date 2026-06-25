ALTER TABLE public.external_calendar_feeds
  ADD COLUMN IF NOT EXISTS writable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS caldav_home text;