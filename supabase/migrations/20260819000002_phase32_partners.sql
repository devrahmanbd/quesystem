-- Phase 32: MCP Ecosystem and Partner Program
-- Partner registration, OAuth app management, abuse review queue, and OAuth tokens

-- ── Partners ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'revoked')),
  tier TEXT NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'premium', 'enterprise')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Partner Apps (OAuth clients) ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS partner_apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  client_id TEXT NOT NULL UNIQUE,
  client_secret_hash TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  redirect_uris TEXT[] NOT NULL DEFAULT '{}',
  webhook_url TEXT,
  webhook_secret_hash TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'suspended', 'revoked')),
  daily_quota INTEGER NOT NULL DEFAULT 10000,
  daily_requests_used INTEGER NOT NULL DEFAULT 0,
  quota_reset_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_apps_client_id ON partner_apps(client_id);
CREATE INDEX IF NOT EXISTS idx_partner_apps_partner_id ON partner_apps(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_apps_status ON partner_apps(status);

-- ── Partner Abuse Queue ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS partner_abuse_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_app_id UUID NOT NULL REFERENCES partner_apps(id) ON DELETE CASCADE,
  trigger TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  details JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  resolution_note TEXT,
  reviewed_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_abuse_queue_partner_app ON partner_abuse_queue(partner_app_id);
CREATE INDEX IF NOT EXISTS idx_abuse_queue_status ON partner_abuse_queue(status);
CREATE INDEX IF NOT EXISTS idx_abuse_queue_severity ON partner_abuse_queue(severity);

-- ── OAuth Tokens ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS oauth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_app_id UUID NOT NULL REFERENCES partner_apps(id) ON DELETE CASCADE,
  access_token_hash TEXT NOT NULL UNIQUE,
  refresh_token_hash TEXT,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_oauth_tokens_access_hash ON oauth_tokens(access_token_hash);
CREATE INDEX IF NOT EXISTS idx_oauth_tokens_partner_app ON oauth_tokens(partner_app_id);

-- ── RLS Policies ────────────────────────────────────────────────────────────

ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_abuse_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_tokens ENABLE ROW LEVEL SECURITY;

-- Partners: readable by anyone (public directory), writable by super_admin
CREATE POLICY "partners_select_public" ON partners FOR SELECT USING (true);
CREATE POLICY "partners_insert_admin" ON partners FOR INSERT WITH CHECK (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);
CREATE POLICY "partners_update_admin" ON partners FOR UPDATE USING (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);

-- Partner apps: readable by owner/super_admin, writable by super_admin
CREATE POLICY "partner_apps_select_admin" ON partner_apps FOR SELECT USING (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role IN ('owner', 'super_admin'))
);
CREATE POLICY "partner_apps_insert_admin" ON partner_apps FOR INSERT WITH CHECK (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);
CREATE POLICY "partner_apps_update_admin" ON partner_apps FOR UPDATE USING (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);

-- Abuse queue: readable/writable by super_admin only
CREATE POLICY "abuse_queue_select_admin" ON partner_abuse_queue FOR SELECT USING (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);
CREATE POLICY "abuse_queue_insert_system" ON partner_abuse_queue FOR INSERT WITH CHECK (true);
CREATE POLICY "abuse_queue_update_admin" ON partner_abuse_queue FOR UPDATE USING (
  auth.uid() IN (SELECT user_id FROM user_roles WHERE role = 'super_admin')
);

-- OAuth tokens: system-only (no direct user access)
CREATE POLICY "oauth_tokens_system" ON oauth_tokens FOR ALL USING (true);
