
-- Scheduling core: team assignment, caps, staff overrides, per-service questions

-- 1) Services: assignment mode, caps, questions
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS assignment_mode text NOT NULL DEFAULT 'single'
    CHECK (assignment_mode IN ('single','round_robin','collective')),
  ADD COLUMN IF NOT EXISTS assigned_staff_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS daily_booking_cap integer,
  ADD COLUMN IF NOT EXISTS weekly_booking_cap integer,
  ADD COLUMN IF NOT EXISTS booking_questions jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.services.assignment_mode IS
  'single = pick the configured staff; round_robin = fairly rotate among assigned_staff_ids; collective = require ALL assigned_staff_ids to be free';
COMMENT ON COLUMN public.services.booking_questions IS
  'Array of {id,label,type,required,options?,visibleIf?:{questionId,equals}}';

-- 2) Bookings: track which staff fulfilled & collective participants
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS assigned_staff_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS question_answers jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 3) Staff working-hour overrides (one-off date exceptions)
CREATE TABLE IF NOT EXISTS public.staff_hour_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  is_closed boolean NOT NULL DEFAULT false,
  start_time time,
  end_time time,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, override_date)
);

GRANT SELECT ON public.staff_hour_overrides TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_hour_overrides TO authenticated;
GRANT ALL ON public.staff_hour_overrides TO service_role;

ALTER TABLE public.staff_hour_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read staff overrides for booking"
  ON public.staff_hour_overrides FOR SELECT
  USING (true);

CREATE POLICY "Company members manage staff overrides"
  ON public.staff_hour_overrides FOR ALL
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER tg_staff_hour_overrides_updated
  BEFORE UPDATE ON public.staff_hour_overrides
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS idx_staff_hour_overrides_lookup
  ON public.staff_hour_overrides (staff_id, override_date);

-- 4) Helper: count bookings for a service in a window (for cap enforcement)
CREATE OR REPLACE FUNCTION public.count_service_bookings(
  _service_id uuid, _from timestamptz, _to timestamptz
) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COUNT(*)::int FROM public.bookings
  WHERE service_id = _service_id
    AND status NOT IN ('cancelled','no_show')
    AND scheduled_at >= _from AND scheduled_at < _to;
$$;
