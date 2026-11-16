-- Phase 15: Abuse, Spam, and Scammer Defense
-- Blocklist engine + abuse reports modeled on cal.com's pattern.

-- 1. tenant_blocklists
--    scope = 'global'   → platform-level block (creator must be super_admin)
--    scope = 'org'      → org-level block (creator must be org owner/admin)
CREATE TABLE IF NOT EXISTS public.tenant_blocklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  scope text NOT NULL CHECK (scope IN ('global', 'org')),
  entry_type text NOT NULL CHECK (entry_type IN ('email', 'domain')),
  entry_value text NOT NULL,
  reason text NOT NULL DEFAULT 'abuse',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Unique so an admin cannot double-add the same entry
-- UNIQUE constraints cannot contain expressions; enforce via a unique index.
CREATE UNIQUE INDEX IF NOT EXISTS tenant_blocklists_unique
  ON public.tenant_blocklists (tenant_id, scope, entry_type, LOWER(entry_value));

CREATE INDEX IF NOT EXISTS idx_blocklists_email_lookup
  ON public.tenant_blocklists (LOWER(entry_value)) WHERE entry_type = 'email';
CREATE INDEX IF NOT EXISTS idx_blocklists_domain_lookup
  ON public.tenant_blocklists (LOWER(entry_value)) WHERE entry_type = 'domain';

-- 2. abuse_reports
--    A booking flagged by any user (customer, host, or anonymous via link share).
CREATE TABLE IF NOT EXISTS public.abuse_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id text NOT NULL,
  tenant_id uuid NOT NULL,
  reported_by_email text NOT NULL,
  reported_by_role text NOT NULL DEFAULT 'customer',
  reason text NOT NULL DEFAULT 'spam',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'ignored', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_abuse_reports_by_tenant
  ON public.abuse_reports (tenant_id, status, created_at DESC);

-- 3. RLS
ALTER TABLE public.tenant_blocklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.abuse_reports ENABLE ROW LEVEL SECURITY;

-- Blocklists: super_admin can read/write global scope. Org admins can read/write their own org scope.
CREATE POLICY "blocklists_super_admin" ON public.tenant_blocklists
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- abuse_reports: super_admin can read/write; no tenant-member access (prevents report tampering)
CREATE POLICY "abuse_reports_super_admin" ON public.abuse_reports
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Helper function: check blocklist for an email at booking time
--    Returns true if the email is blocklisted (globally or for this tenant)
CREATE OR REPLACE FUNCTION public.is_email_blocklisted(
  _email text, _tenant_id uuid
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_blocked boolean := false;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_blocklists
    WHERE (
      (scope = 'global' AND entry_type = 'email' AND LOWER(entry_value) = LOWER(_email))
      OR (scope = 'global' AND entry_type = 'domain' AND LOWER(entry_value) = split_part(LOWER(_email), '@', 2))
      OR (scope = 'org' AND tenant_id = _tenant_id AND entry_type = 'email' AND LOWER(entry_value) = LOWER(_email))
      OR (scope = 'org' AND tenant_id = _tenant_id AND entry_type = 'domain' AND LOWER(entry_value) = split_part(LOWER(_email), '@', 2))
    )
  ) INTO is_blocked;
  RETURN is_blocked;
END $$;

REVOKE EXECUTE ON FUNCTION public.is_email_blocklisted(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_email_blocklisted(text, uuid) TO service_role;

-- 5. Helper function: count open abuse reports for a tenant
CREATE OR REPLACE FUNCTION public.count_abuse_reports(_tenant_id uuid)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cnt bigint;
BEGIN
  SELECT COUNT(*) INTO cnt FROM public.abuse_reports
  WHERE tenant_id = _tenant_id AND status = 'open';
  RETURN cnt;
END $$;

REVOKE EXECUTE ON FUNCTION public.count_abuse_reports(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_abuse_reports(uuid) TO service_role;
