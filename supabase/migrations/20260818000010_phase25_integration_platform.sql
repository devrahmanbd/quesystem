-- Phase 25: Integration Platform Completion
-- Adds encrypted secret columns, health status tracking, and circuit breaker state

-- ============================================================
-- 1. Encrypted secrets columns on company_secrets
-- ============================================================

-- Add encrypted_secret column for each sensitive field
-- These store the AES-256-GCM encrypted version
ALTER TABLE company_secrets
ADD COLUMN IF NOT EXISTS encrypted_resend_api_key text,
ADD COLUMN IF NOT EXISTS encrypted_twilio_auth_token text,
ADD COLUMN IF NOT EXISTS encrypted_ultramsg_token text,
ADD COLUMN IF NOT EXISTS encrypted_stripe_secret_key text,
ADD COLUMN IF NOT EXISTS encrypted_stripe_webhook_secret text;

-- ============================================================
-- 2. Integration health status table
-- ============================================================

CREATE TABLE IF NOT EXISTS integration_health_status (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  integration_id text NOT NULL,
  provider text NOT NULL,
  status text NOT NULL DEFAULT 'unknown' CHECK (status IN ('healthy', 'degraded', 'auth_expired', 'rate_limited', 'upstream_outage', 'connectivity_error', 'unknown')),
  last_check_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  consecutive_failures integer DEFAULT 0,
  consecutive_successes integer DEFAULT 0,
  circuit_state text DEFAULT 'closed' CHECK (circuit_state IN ('closed', 'open', 'half_open')),
  circuit_opened_at timestamptz,
  degradation_message text,
  recommended_action text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(company_id, integration_id)
);

-- Index for dashboard queries
CREATE INDEX IF NOT EXISTS idx_integration_health_company ON integration_health_status(company_id);
CREATE INDEX IF NOT EXISTS idx_integration_health_status ON integration_health_status(status);
CREATE INDEX IF NOT EXISTS idx_integration_health_circuit ON integration_health_status(circuit_state) WHERE circuit_state != 'closed';

-- ============================================================
-- 3. RLS Policies
-- ============================================================

-- Enable RLS
ALTER TABLE integration_health_status ENABLE ROW LEVEL SECURITY;

-- Company members can view their own company's integration health
DROP POLICY IF EXISTS "integration_health_view" ON integration_health_status;
CREATE POLICY "integration_health_view" ON integration_health_status
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM company_members
      WHERE company_members.company_id = integration_health_status.company_id
        AND company_members.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM companies
      WHERE companies.id = integration_health_status.company_id
        AND companies.owner_id = auth.uid()
    )
  );

-- Only admins/owners can update health status
DROP POLICY IF EXISTS "integration_health_update" ON integration_health_status;
CREATE POLICY "integration_health_update" ON integration_health_status
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM companies
      WHERE companies.id = integration_health_status.company_id
        AND (
          companies.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM company_members
            WHERE company_members.company_id = companies.id
              AND company_members.user_id = auth.uid()
              AND company_members.role IN ('admin', 'owner')
          )
        )
    )
  );

-- Only admins/owners can insert
DROP POLICY IF EXISTS "integration_health_insert" ON integration_health_status;
CREATE POLICY "integration_health_insert" ON integration_health_status
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM companies
      WHERE companies.id = integration_health_status.company_id
        AND (
          companies.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM company_members
            WHERE company_members.company_id = companies.id
              AND company_members.user_id = auth.uid()
              AND company_members.role IN ('admin', 'owner')
          )
        )
    )
  );

-- ============================================================
-- 4. Functions for health status management
-- ============================================================

CREATE OR REPLACE FUNCTION update_integration_health(
  _company_id uuid,
  _integration_id text,
  _provider text,
  _status text,
  _degradation_message text DEFAULT NULL,
  _recommended_action text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO integration_health_status (
    company_id, integration_id, provider, status,
    degradation_message, recommended_action,
    last_check_at
  )
  VALUES (
    _company_id, _integration_id, _provider, _status,
    _degradation_message, _recommended_action,
    now()
  )
  ON CONFLICT (company_id, integration_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    degradation_message = EXCLUDED.degradation_message,
    recommended_action = EXCLUDED.recommended_action,
    last_check_at = now(),
    last_success_at = CASE WHEN EXCLUDED.status = 'healthy' THEN now() ELSE integration_health_status.last_success_at END,
    last_failure_at = CASE WHEN EXCLUDED.status != 'healthy' THEN now() ELSE integration_health_status.last_failure_at END,
    consecutive_successes = CASE WHEN EXCLUDED.status = 'healthy' THEN integration_health_status.consecutive_successes + 1 ELSE 0 END,
    consecutive_failures = CASE WHEN EXCLUDED.status != 'healthy' THEN integration_health_status.consecutive_failures + 1 ELSE 0 END,
    updated_at = now();
END;
$$;

-- ============================================================
-- 5. Comments
-- ============================================================

COMMENT ON TABLE integration_health_status IS 'Phase 25: Per-integration health status and circuit breaker state';
COMMENT ON COLUMN integration_health_status.circuit_state IS 'Circuit breaker state: closed (normal), open (failing fast), half_open (probing)';
COMMENT ON COLUMN integration_health_status.status IS 'Degradation classification: healthy, degraded, auth_expired, rate_limited, upstream_outage, connectivity_error, unknown';
