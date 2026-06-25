
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS max_customers integer,
  ADD COLUMN IF NOT EXISTS max_branches integer,
  ADD COLUMN IF NOT EXISTS max_blog_posts integer,
  ADD COLUMN IF NOT EXISTS max_newsletter_subscribers integer,
  ADD COLUMN IF NOT EXISTS media_storage_mb integer,
  ADD COLUMN IF NOT EXISTS allow_remove_branding boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_custom_domain boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_white_label boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_priority_support boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_interval text NOT NULL DEFAULT 'month',
  ADD COLUMN IF NOT EXISTS trial_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stripe_price_id text;

ALTER TABLE public.plans
  DROP CONSTRAINT IF EXISTS plans_billing_interval_chk;
ALTER TABLE public.plans
  ADD CONSTRAINT plans_billing_interval_chk
  CHECK (billing_interval IN ('month','year','week','one_time'));
