ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS max_custom_domains integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS domain_addon_price_cents integer NOT NULL DEFAULT 0;