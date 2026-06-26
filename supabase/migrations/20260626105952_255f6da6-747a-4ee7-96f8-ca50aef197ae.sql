-- Soft-lock flag set by Stripe webhook on plan downgrade.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS quota_locked_at timestamptz;

-- Idempotency: builder_sites theme should be linkable to a company theme.
-- We keep the existing jsonb `theme` blob and add a synced flag + last-synced.
ALTER TABLE public.builder_sites
  ADD COLUMN IF NOT EXISTS theme_synced_from_company_at timestamptz;

-- SCIM provisioning: default tenant + custom role.
INSERT INTO public.platform_settings(key, value, description)
VALUES
  ('SCIM_DEFAULT_COMPANY_ID', '', 'Optional company UUID to bind SCIM-provisioned users to'),
  ('SCIM_DEFAULT_CUSTOM_ROLE_ID', '', 'Optional custom_roles.id to grant to SCIM-provisioned users')
ON CONFLICT (key) DO NOTHING;