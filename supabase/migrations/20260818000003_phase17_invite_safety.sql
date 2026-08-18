-- Phase 17: Account Takeover and Invite-Safety Hardening
-- Migration: 20260818000003_phase17_invite_safety.sql

-- ── invite_tokens: tracked invite links with single-use + expiry ──
CREATE TABLE IF NOT EXISTS public.invite_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  single_use boolean NOT NULL DEFAULT true,
  consumed boolean NOT NULL DEFAULT false,
  consumed_at timestamptz,
  revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamptz,
  issued_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, token_hash),
  UNIQUE (company_id, email)
);

ALTER TABLE public.invite_tokens ENABLE ROW LEVEL SECURITY;

-- Only service_role can read/write. App layer enforces.
GRANT ALL ON public.invite_tokens TO service_role;
REVOKE ALL ON public.invite_tokens FROM authenticated;
REVOKE ALL ON public.invite_tokens FROM anon;

CREATE INDEX IF NOT EXISTS idx_invite_tokens_company_created
  ON public.invite_tokens(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invite_tokens_email
  ON public.invite_tokens(email);
CREATE INDEX IF NOT EXISTS idx_invite_tokens_unconsumed
  ON public.invite_tokens(company_id)
  WHERE consumed = false AND revoked = false;

-- ── step_up_confirmations: fresh auth confirmation for sensitive writes ──
CREATE TABLE IF NOT EXISTS public.step_up_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.step_up_confirmations ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.step_up_confirmations TO service_role;
REVOKE ALL ON public.step_up_confirmations FROM authenticated;
REVOKE ALL ON public.step_up_confirmations FROM anon;

CREATE INDEX IF NOT EXISTS idx_step_up_user
  ON public.step_up_confirmations(user_id, expires_at DESC);

-- ── user_sessions: concurrent session tracking ──
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamptz
);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.user_sessions TO service_role;
REVOKE ALL ON public.user_sessions FROM authenticated;
REVOKE ALL ON public.user_sessions FROM anon;

CREATE INDEX IF NOT EXISTS idx_user_sessions_user
  ON public.user_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_active
  ON public.user_sessions(user_id)
  WHERE revoked = false AND expires_at > now();

-- ── company_settings: per-org security policies ──
CREATE TABLE IF NOT EXISTS public.company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE UNIQUE,
  mfa_required boolean NOT NULL DEFAULT false,
  email_verification_required boolean NOT NULL DEFAULT false,
  invite_token_ttl_hours integer NOT NULL DEFAULT 72,
  invite_daily_ceiling integer NOT NULL DEFAULT 20,
  session_absolute_ttl_days integer NOT NULL DEFAULT 30,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.company_settings TO service_role;
GRANT SELECT ON public.company_settings TO authenticated;
REVOKE ALL ON public.company_settings FROM anon;

-- Platform defaults
INSERT INTO public.company_settings (company_id, mfa_required, email_verification_required, invite_token_ttl_hours, invite_daily_ceiling, session_absolute_ttl_days)
SELECT '00000000-0000-0000-0000-000000000000'::uuid, false, false, 72, 20, 30
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings WHERE company_id = '00000000-0000-0000-0000-000000000000'::uuid);

-- ── RPC: check global email exists (for invite acceptance validation) ──
CREATE OR REPLACE FUNCTION public.email_exists_globally(_email text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM auth.users WHERE lower(email) = lower(_email)
  ) INTO v_exists;
  RETURN v_exists;
END $$;

REVOKE ALL ON FUNCTION public.email_exists_globally(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.email_exists_globally(text) TO service_role;

-- ── RPC: cleanup expired tokens/sessions (call from cron) ──
CREATE OR REPLACE FUNCTION public.cleanup_expired_invite_tokens()
RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count int;
BEGIN
  DELETE FROM public.invite_tokens
  WHERE expired_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.cleanup_expired_invite_tokens() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_invite_tokens() TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_expired_user_sessions()
RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count int;
BEGIN
  DELETE FROM public.user_sessions
  WHERE expires_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.cleanup_expired_user_sessions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_user_sessions() TO service_role;
