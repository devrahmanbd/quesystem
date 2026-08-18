-- Phase 29: Trust and Compliance Surface
-- Erasure requests table for GDPR Article 17 (right to erasure)
-- Migration timestamp: 2026-08-19

-- Erasure requests: tracks GDPR erasure requests through request → confirm → execute lifecycle
CREATE TABLE IF NOT EXISTS erasure_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('customer_erasure', 'tenant_deletion', 'retention_prune')),
  subject_email TEXT,
  subject_id TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'processing', 'completed', 'failed', 'expired')),
  confirm_token TEXT,
  confirm_token_expiry TIMESTAMPTZ,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rows_affected INTEGER NOT NULL DEFAULT 0,
  tables_touched TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for tenant-scoped queries
CREATE INDEX IF NOT EXISTS idx_erasure_requests_tenant ON erasure_requests (tenant_id);
CREATE INDEX IF NOT EXISTS idx_erasure_requests_status ON erasure_requests (status);
CREATE INDEX IF NOT EXISTS idx_erasure_requests_token ON erasure_requests (confirm_token) WHERE confirm_token IS NOT NULL;

-- RLS: Enable row-level security
ALTER TABLE erasure_requests ENABLE ROW LEVEL SECURITY;

-- Super admin only: no tenant can see or modify erasure requests
-- This prevents a compromised tenant owner from wiping erasure evidence
CREATE POLICY "erasure_requests super_admin only"
  ON erasure_requests
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM company_members cm
      JOIN companies c ON c.id = cm.company_id
      WHERE cm.user_id = auth.uid()
        AND c.is_super_admin = true
    )
  );

-- No anonymous access
CREATE POLICY "erasure_requests anon deny"
  ON erasure_requests
  FOR SELECT
  USING (false);

-- Updated trigger
CREATE OR REPLACE FUNCTION update_erasure_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER erasure_requests_updated_at
  BEFORE UPDATE ON erasure_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_erasure_requests_updated_at();

-- Comment for documentation
COMMENT ON TABLE erasure_requests IS 'Phase 29: GDPR Article 17 erasure request tracking. Super-admin only to prevent evidence tampering.';
COMMENT ON COLUMN erasure_requests.request_type IS 'customer_erasure = single customer PII removal; tenant_deletion = full tenant wipe; retention_prune = automated retention policy execution';
COMMENT ON COLUMN erasure_requests.tables_touched IS 'JSON array of table names affected by the erasure';
