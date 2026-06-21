
-- Phase 1: Booking engine parity (ported from QUE)

-- Services: add buffer, capacity, recurrence, cancellation policy
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS buffer_before_min integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buffer_after_min integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capacity integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_recurring boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_rule text,
  ADD COLUMN IF NOT EXISTS cancellation_window_hours integer NOT NULL DEFAULT 24;

-- Bookings: support group bookings (party size)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

-- Company holidays (full-day closures across all staff)
CREATE TABLE IF NOT EXISTS public.company_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  holiday_date date NOT NULL,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, holiday_date)
);

GRANT SELECT ON public.company_holidays TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_holidays TO authenticated;
GRANT ALL ON public.company_holidays TO service_role;

ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Holidays readable for published companies"
  ON public.company_holidays FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = company_holidays.company_id AND c.is_published)
    OR public.is_company_member(company_id, auth.uid())
  );

CREATE POLICY "Members can insert holidays"
  ON public.company_holidays FOR INSERT
  TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can update holidays"
  ON public.company_holidays FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can delete holidays"
  ON public.company_holidays FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER company_holidays_touch
  BEFORE UPDATE ON public.company_holidays
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Staff time off (partial-day or full-day blocks)
CREATE TABLE IF NOT EXISTS public.staff_time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

GRANT SELECT ON public.staff_time_off TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_time_off TO authenticated;
GRANT ALL ON public.staff_time_off TO service_role;

ALTER TABLE public.staff_time_off ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Time off readable for published companies"
  ON public.staff_time_off FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.staff_members s
      JOIN public.companies c ON c.id = s.company_id
      WHERE s.id = staff_time_off.staff_id AND c.is_published
    )
    OR EXISTS (
      SELECT 1 FROM public.staff_members s
      WHERE s.id = staff_time_off.staff_id
        AND public.is_company_member(s.company_id, auth.uid())
    )
  );

CREATE POLICY "Members manage time off"
  ON public.staff_time_off FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.staff_members s
    WHERE s.id = staff_time_off.staff_id
      AND public.is_company_member(s.company_id, auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.staff_members s
    WHERE s.id = staff_time_off.staff_id
      AND public.is_company_member(s.company_id, auth.uid())
  ));

CREATE TRIGGER staff_time_off_touch
  BEFORE UPDATE ON public.staff_time_off
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Helpful index for slot generation
CREATE INDEX IF NOT EXISTS bookings_company_scheduled_idx
  ON public.bookings (company_id, scheduled_at)
  WHERE status <> 'cancelled';
