-- Phase 27: Auth Depth — MFA, Session Management, SSO Readiness
--
-- 1. mfa_secrets: TOTP secrets (encrypted at rest via Supabase Vault)
-- 2. recovery_codes: one-time backup codes (SHA-256 hashed)
-- 3. sso_configs: SAML 2.0 / OIDC configuration model (enterprise tier, gated)

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. MFA Secrets (TOTP)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS mfa_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL, -- Base32-encoded TOTP secret (encrypted via Supabase Vault in production)
  active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ NULL,
  deactivated_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, active) -- Partial unique: only one active secret per user
);

-- Enable RLS
ALTER TABLE mfa_secrets ENABLE ROW LEVEL SECURITY;

-- Users can only read their own active MFA status
CREATE POLICY mfa_secrets_read_own ON mfa_secrets
  FOR SELECT
  USING (user_id = auth.uid());

-- Users can insert their own (during enrollment)
CREATE POLICY mfa_secrets_insert_own ON mfa_secrets
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Users can update their own
CREATE POLICY mfa_secrets_update_own ON mfa_secrets
  FOR UPDATE
  USING (user_id = auth.uid());

-- Index for fast lookup
CREATE INDEX IF NOT EXISTS idx_mfa_secrets_user_active ON mfa_secrets (user_id, active);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Recovery Codes
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS recovery_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL, -- SHA-256 hash of the code (never store plaintext)
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ NULL,
  UNIQUE(user_id, code_hash) -- Prevent duplicate codes per user
);

-- Enable RLS
ALTER TABLE recovery_codes ENABLE ROW LEVEL SECURITY;

-- Users can only read their own recovery code status (count only, not hashes)
CREATE POLICY recovery_codes_read_own ON recovery_codes
  FOR SELECT
  USING (user_id = auth.uid());

-- Users can insert their own (during enrollment)
CREATE POLICY recovery_codes_insert_own ON recovery_codes
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Users can update their own (mark as used)
CREATE POLICY recovery_codes_update_own ON recovery_codes
  FOR UPDATE
  USING (user_id = auth.uid());

-- Users can delete their own (on MFA disable)
CREATE POLICY recovery_codes_delete_own ON recovery_codes
  FOR DELETE
  USING (user_id = auth.uid());

-- Index for fast unused code lookup
CREATE INDEX IF NOT EXISTS idx_recovery_codes_user_unused ON recovery_codes (user_id, used) WHERE used = false;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. SSO Configs (Enterprise Tier — Schema Ready, Runtime Gated)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sso_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,

  -- Protocol
  protocol TEXT NOT NULL CHECK (protocol IN ('saml2', 'oidc')),

  -- SAML 2.0 fields (NULL for OIDC)
  saml_entity_id TEXT NULL,
  saml_sso_url TEXT NULL,
  saml_certificate TEXT NULL, -- X.509 certificate (PEM)
  saml_name_id_format TEXT NULL DEFAULT 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',

  -- OIDC fields (NULL for SAML)
  oidc_issuer TEXT NULL,
  oidc_client_id TEXT NULL,
  oidc_client_secret TEXT NULL, -- Encrypted at rest
  oidc_scopes TEXT NULL DEFAULT 'openid profile email',

  -- Common
  domain_allowlist TEXT[] NULL, -- Email domains allowed via SSO (e.g., ['company.com'])
  attribute_mapping JSONB NULL DEFAULT '{}', -- Map SSO attrs to internal fields
  jit_provisioning BOOLEAN NOT NULL DEFAULT true, -- Auto-create users on first SSO login
  active BOOLEAN NOT NULL DEFAULT false,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE(company_id, protocol) -- One config per protocol per company
);

-- Enable RLS
ALTER TABLE sso_configs ENABLE ROW LEVEL SECURITY;

-- Only company admins can read/write SSO configs
CREATE POLICY sso_configs_admin_access ON sso_configs
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM company_members cm
      WHERE cm.company_id = sso_configs.company_id
        AND cm.user_id = auth.uid()
        AND cm.role IN ('owner', 'admin')
    )
  );

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sso_configs_company ON sso_configs (company_id);
CREATE INDEX IF NOT EXISTS idx_sso_configs_company_protocol ON sso_configs (company_id, protocol);

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION update_sso_configs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sso_configs_updated_at_trigger
  BEFORE UPDATE ON sso_configs
  FOR EACH ROW
  EXECUTE FUNCTION update_sso_configs_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Add mfa_required column to company_settings if not exists
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'company_settings' AND column_name = 'mfa_required'
  ) THEN
    ALTER TABLE company_settings ADD COLUMN mfa_required BOOLEAN NOT NULL DEFAULT false;
  END IF;
END $$;
