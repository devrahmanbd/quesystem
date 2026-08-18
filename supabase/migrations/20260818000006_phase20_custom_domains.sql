-- Phase 20: Custom Domains Completion and Isolation Hardening
-- ============================================================
--
-- This migration ensures the tenant_domains table supports the full
-- lifecycle status machine: pending → verifying → verified → active → revoked
--
-- It also adds a unique constraint on (company_id, hostname) to prevent
-- duplicate domain requests from the same tenant.

-- Ensure status check constraint covers all lifecycle states including revoked
ALTER TABLE tenant_domains
  DROP CONSTRAINT IF EXISTS tenant_domains_status_check;

DO $$
BEGIN
  -- Check if constraint exists first
  IF EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'tenant_domains_status_check'
  ) THEN
    ALTER TABLE tenant_domains DROP CONSTRAINT tenant_domains_status_check;
  END IF;
END $$;

ALTER TABLE tenant_domains
  ADD CONSTRAINT tenant_domains_status_check
  CHECK (status IN ('pending', 'verifying', 'verified', 'failed', 'active', 'revoked'));

-- Ensure cert_status check constraint covers revoked
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'tenant_domains_cert_status_check'
  ) THEN
    ALTER TABLE tenant_domains DROP CONSTRAINT tenant_domains_cert_status_check;
  END IF;
END $$;

ALTER TABLE tenant_domains
  ADD CONSTRAINT tenant_domains_cert_status_check
  CHECK (cert_status IS NULL OR cert_status IN ('none', 'pending', 'issued', 'renew_failed', 'revoked'));

-- Unique constraint: one domain per company (no duplicate requests)
ALTER TABLE tenant_domains
  DROP CONSTRAINT IF EXISTS tenant_domains_company_hostname_unique;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'tenant_domains_company_hostname_unique'
    AND table_name = 'tenant_domains'
  ) THEN
    ALTER TABLE tenant_domains
      ADD CONSTRAINT tenant_domains_company_hostname_unique
      UNIQUE (company_id, hostname);
  END IF;
END $$;

-- Index on status for cron queries (verified/active lookups)
CREATE INDEX IF NOT EXISTS idx_tenant_domains_status ON tenant_domains (status);
CREATE INDEX IF NOT EXISTS idx_tenant_domains_company_status ON tenant_domains (company_id, status);

-- RLS: super-admin can read all; tenant members can only read their own
DROP POLICY IF EXISTS "tenant_domains_super_admin_read" ON tenant_domains;
DROP POLICY IF EXISTS "tenant_domains_tenant_read" ON tenant_domains;

CREATE POLICY "tenant_domains_super_admin_read" ON tenant_domains
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM companies
      WHERE companies.id = tenant_domains.company_id
      AND EXISTS (
        SELECT 1 FROM company_members
        WHERE company_members.company_id = companies.id
        AND company_members.user_id = auth.uid()
        AND company_members.role = 'admin'
      )
    )
  );

CREATE POLICY "tenant_domains_tenant_read" ON tenant_domains
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM company_members
      WHERE company_members.company_id = tenant_domains.company_id
      AND company_members.user_id = auth.uid()
    )
  );

-- Service role bypass (already handled by RLS default for service_role)
-- but explicitly grant for clarity
GRANT ALL ON tenant_domains TO service_role;
