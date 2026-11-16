-- Phase 21: Public API v1 — Scoped API Keys, Usage Telemetry, Webhook Dead Letter
-- ================================================================================
--
-- Tables:
--   api_keys          — scoped API keys for /api/v1 (digest-only storage)
--   api_key_usage     — per-request usage log for dashboards and audit
--   webhook_deliveries — delivery history for outbound webhooks (dead letter)
--
-- Security:
--   - api_keys.digest is SHA-256 of the raw key; the plaintext is never stored
--   - RLS: tenant members can manage their own company's keys only
--   - service_role bypasses RLS (used by /api/v1 middleware)

-- ============================================================================
-- api_keys
-- ============================================================================

CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  digest TEXT NOT NULL UNIQUE, -- SHA-256 of raw key; plaintext never stored
  scopes TEXT[] NOT NULL DEFAULT '{}',
  environment TEXT NOT NULL DEFAULT 'live' CHECK (environment IN ('live', 'test')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  last_used_endpoint TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_api_keys_company_id ON api_keys (company_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_digest ON api_keys (digest);
CREATE INDEX IF NOT EXISTS idx_api_keys_status ON api_keys (status);

-- ============================================================================
-- api_key_usage — per-request usage log
-- ============================================================================

CREATE TABLE IF NOT EXISTS api_key_usage (
  id BIGSERIAL PRIMARY KEY,
  api_key_id UUID NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  request_id UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_key_usage_key_id ON api_key_usage (api_key_id);
CREATE INDEX IF NOT EXISTS idx_api_key_usage_company_id ON api_key_usage (company_id);
CREATE INDEX IF NOT EXISTS idx_api_key_usage_created_at ON api_key_usage (created_at DESC);

-- Partition by month for high-volume tenants (Postgres 14+)
-- CREATE TABLE IF NOT EXISTS api_key_usage_2026_08 PARTITION OF api_key_usage
--   FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');

-- ============================================================================
-- webhook_deliveries — outbound webhook delivery history
-- ============================================================================

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id UUID NOT NULL REFERENCES outbound_webhooks(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  payload JSONB NOT NULL,
  status_code INTEGER,
  response_body TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  delivered_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,
  dead_lettered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_webhook_id ON webhook_deliveries (webhook_id);
-- dead_lettered_at was added after the table's first definition; reconcile here.
ALTER TABLE webhook_deliveries ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_next_retry ON webhook_deliveries (next_retry_at)
  WHERE next_retry_at IS NOT NULL AND dead_lettered_at IS NULL;

-- ============================================================================
-- RLS Policies
-- ============================================================================

-- api_keys: tenant members can read/manage their own company's keys
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "api_keys_tenant_manage" ON api_keys;
CREATE POLICY "api_keys_tenant_manage" ON api_keys
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM company_members
      WHERE company_members.company_id = api_keys.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.role IN ('admin', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM company_members
      WHERE company_members.company_id = api_keys.company_id
      AND company_members.user_id = auth.uid()
      AND company_members.role IN ('admin', 'manager')
    )
  );

-- api_key_usage: tenant members can read their own usage
ALTER TABLE api_key_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "api_key_usage_tenant_read" ON api_key_usage;
CREATE POLICY "api_key_usage_tenant_read" ON api_key_usage
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM company_members
      WHERE company_members.company_id = api_key_usage.company_id
      AND company_members.user_id = auth.uid()
    )
  );

-- Service role has full access (for /api/v1 middleware)
GRANT ALL ON api_keys TO service_role;
GRANT ALL ON api_key_usage TO service_role;
GRANT ALL ON webhook_deliveries TO service_role;

-- ============================================================================
-- RPC: record API key usage (for /api/v1 middleware)
-- ============================================================================

CREATE OR REPLACE FUNCTION record_api_key_usage(
  _api_key_id UUID,
  _company_id UUID,
  _endpoint TEXT,
  _method TEXT,
  _status_code INTEGER
) RETURNS VOID AS $$
  INSERT INTO api_key_usage (api_key_id, company_id, endpoint, method, status_code)
  VALUES (_api_key_id, _company_id, _endpoint, _method, _status_code);
$$ LANGUAGE SQL SECURITY DEFINER;
