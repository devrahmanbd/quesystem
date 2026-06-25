ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS is_event boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS event_start_at timestamptz,
  ADD COLUMN IF NOT EXISTS event_end_at timestamptz,
  ADD COLUMN IF NOT EXISTS max_party_size integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS allow_group boolean NOT NULL DEFAULT false;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS recurrence_parent_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recurrence_index integer;

CREATE INDEX IF NOT EXISTS idx_bookings_recurrence_parent ON public.bookings(recurrence_parent_id);
CREATE INDEX IF NOT EXISTS idx_services_event ON public.services(company_id) WHERE is_event = true;