
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS custom_domain_verify_token text,
  ADD COLUMN IF NOT EXISTS custom_domain_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS custom_domain_status text,
  ADD COLUMN IF NOT EXISTS custom_domain_last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS custom_domain_check_attempts integer DEFAULT 0;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS question_answers jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS max_forms integer,
  ADD COLUMN IF NOT EXISTS max_locations integer,
  ADD COLUMN IF NOT EXISTS max_submissions_per_month integer;
