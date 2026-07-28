ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS duration_minutes int NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS capacity int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS buffer_before_min int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buffer_after_min int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS booking_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_booking_cap int,
  ADD COLUMN IF NOT EXISTS weekly_booking_cap int,
  ADD COLUMN IF NOT EXISTS assignment_mode text NOT NULL DEFAULT 'single',
  ADD COLUMN IF NOT EXISTS assigned_staff_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS assigned_staff_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS party_size int NOT NULL DEFAULT 1;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT column_name FROM information_schema.columns
     WHERE table_schema='public' AND table_name='plans'
       AND is_nullable='NO'
       AND (column_name LIKE 'max_%' OR column_name IN ('trial_days'))
  LOOP
    EXECUTE format('ALTER TABLE public.plans ALTER COLUMN %I DROP NOT NULL', r.column_name);
  END LOOP;
END $$;