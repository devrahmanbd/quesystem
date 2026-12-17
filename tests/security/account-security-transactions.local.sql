\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '15s';
\ir account-security-fixtures.local.sql

SET LOCAL ROLE service_role;
-- Legacy QUE authenticator retired (20261218010000): tables and RPCs absent.
DO $$
DECLARE
  actor uuid := 'a3100000-0000-4000-8000-000000000002';
BEGIN
  IF to_regclass('public.mfa_secrets') IS NOT NULL
     OR to_regclass('public.recovery_codes') IS NOT NULL
     OR to_regprocedure('public.apply_account_totp_step(uuid,uuid,bigint,text)') IS NOT NULL
     OR to_regprocedure('public.consume_account_recovery_code(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.replace_pending_account_mfa(uuid,text,text[])') IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy MFA objects still exist';
  END IF;
  IF public.revoke_account_auth_sessions(actor, 'a3300000-0000-4000-8000-000000000001',
       'a3300000-0000-4000-8000-000000000003') <> 0 THEN
    RAISE EXCEPTION 'Cross-account session revoked';
  END IF;
  IF public.revoke_account_auth_sessions(actor, 'a3300000-0000-4000-8000-000000000001',
       'a3300000-0000-4000-8000-000000000002') <> 1 THEN
    RAISE EXCEPTION 'Owned remote session not revoked';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a3100000-0000-4000-8000-000000000002';
SET LOCAL request.jwt.claims = '{"session_id":"a3300000-0000-4000-8000-000000000002"}';
DO $$
BEGIN
  IF public.current_session_active()
     OR EXISTS (SELECT 1 FROM public.list_my_account_auth_sessions()) THEN
    RAISE EXCEPTION 'Revoked session retained account-security access';
  END IF;
  IF has_function_privilege('public.revoke_account_auth_sessions(uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated role has privileged credential access';
  END IF;
END;
$$;

SET LOCAL request.jwt.claims = '{"session_id":"a3300000-0000-4000-8000-000000000001"}';
DO $$
BEGIN
  IF (SELECT count(*) FROM public.list_my_account_auth_sessions() WHERE is_current) <> 1
     OR (SELECT count(*) FROM public.list_my_account_auth_sessions()) <> 1 THEN
    RAISE EXCEPTION 'Scope or current-session selection was incorrect';
  END IF;
END;
$$;

-- The PostgREST hook must deny a revoked, missing, expired or banned
-- authenticated session while preserving the anon and service-role paths.
SET LOCAL request.jwt.claims = '{"role":"authenticated","session_id":"a3300000-0000-4000-8000-000000000002"}';
DO $$
BEGIN
  PERFORM public.enforce_active_session();
  RAISE EXCEPTION 'Data API hook accepted a revoked session';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

SET LOCAL request.jwt.claims = '{"role":"authenticated"}';
DO $$
BEGIN
  PERFORM public.enforce_active_session();
  RAISE EXCEPTION 'Data API hook accepted an authenticated token without a session';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

RESET ROLE;
UPDATE auth.sessions SET not_after = now() - interval '1 minute'
WHERE id = 'a3300000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"role":"authenticated","session_id":"a3300000-0000-4000-8000-000000000001"}';
DO $$
BEGIN
  PERFORM public.enforce_active_session();
  RAISE EXCEPTION 'Data API hook accepted an expired session';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

RESET ROLE;
UPDATE auth.sessions SET not_after = NULL WHERE id = 'a3300000-0000-4000-8000-000000000001';
UPDATE auth.users SET banned_until = now() + interval '1 minute'
WHERE id = 'a3100000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.enforce_active_session();
  RAISE EXCEPTION 'Data API hook accepted a banned account';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END;
$$;

RESET ROLE;
UPDATE auth.users SET banned_until = NULL WHERE id = 'a3100000-0000-4000-8000-000000000002';
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SELECT public.enforce_active_session();
RESET ROLE;
SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claims = '{"role":"service_role"}';
SELECT public.enforce_active_session();
RESET ROLE;
SET LOCAL request.jwt.claims = '{"role":"authenticated","session_id":"a3300000-0000-4000-8000-000000000001"}';
SET LOCAL ROLE authenticated;
SELECT public.enforce_active_session();

RESET ROLE;
UPDATE public.invite_tokens SET expires_at = now() - interval '1 minute'
  WHERE token_hash = repeat('a',64);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF public.accept_account_invitation(repeat('a',64))
     OR public.accept_account_invitation(repeat('f',64)) THEN
    RAISE EXCEPTION 'Expired or missing invitation accepted';
  END IF;
END;
$$;
RESET ROLE;
UPDATE public.invite_tokens SET expires_at = now() + interval '1 day', revoked = true
  WHERE token_hash = repeat('a',64);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF public.accept_account_invitation(repeat('a',64)) THEN
    RAISE EXCEPTION 'Revoked invitation accepted';
  END IF;
END;
$$;
RESET ROLE;
UPDATE public.invite_tokens SET revoked = false WHERE token_hash = repeat('a',64);

CREATE FUNCTION pg_temp.test_reject_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.company_id = 'a3200000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'Test membership insert failed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER test_reject_membership BEFORE INSERT ON public.company_members
  FOR EACH ROW EXECUTE FUNCTION pg_temp.test_reject_membership();

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.accept_account_invitation(repeat('a',64));
  RAISE EXCEPTION 'Failed membership insert unexpectedly accepted';
EXCEPTION WHEN check_violation THEN NULL;
END;
$$;
RESET ROLE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.invite_tokens WHERE token_hash = repeat('a',64) AND consumed)
     OR EXISTS (SELECT 1 FROM public.company_members WHERE company_id = 'a3200000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Failed membership insert persisted partial state';
  END IF;
END;
$$;
DROP TRIGGER test_reject_membership ON public.company_members;

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF public.accept_account_invitation(repeat('b',64)) THEN
    RAISE EXCEPTION 'Foreign invitation was accepted';
  END IF;
  IF NOT public.accept_account_invitation(repeat('a',64)) THEN
    RAISE EXCEPTION 'Valid invitation was denied';
  END IF;
  IF public.accept_account_invitation(repeat('a',64)) THEN
    RAISE EXCEPTION 'Replayed invitation was accepted';
  END IF;
END;
$$;
SET LOCAL request.jwt.claim.sub = 'a3100000-0000-4000-8000-000000000003';
SET LOCAL request.jwt.claims = '{"session_id":"a3300000-0000-4000-8000-000000000003"}';
DO $$
BEGIN
  IF public.accept_account_invitation(repeat('b',64)) THEN
    RAISE EXCEPTION 'Invitation conferred a disallowed role';
  END IF;
END;
$$;
SET LOCAL request.jwt.claim.sub = 'a3100000-0000-4000-8000-000000000004';
SET LOCAL request.jwt.claims = '{"session_id":"a3300000-0000-4000-8000-000000000005"}';
DO $$
BEGIN
  IF public.accept_account_invitation(repeat('c',64)) THEN
    RAISE EXCEPTION 'Unverified identity accepted an invitation';
  END IF;
END;
$$;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.company_members WHERE company_id = 'a3200000-0000-4000-8000-000000000001') <> 1
    OR NOT EXISTS (SELECT 1 FROM public.invite_tokens WHERE token_hash = repeat('a',64) AND consumed) THEN
    RAISE EXCEPTION 'Valid invitation did not complete atomically';
  END IF;
END;
$$;
-- The application must deny the credential attempt when this database
-- dependency errors. Keep the fault and its cleanup inside this transaction.
ALTER TABLE public.rate_limits RENAME TO rate_limits_test_unavailable;
SET LOCAL ROLE service_role;
DO $$
BEGIN
  PERFORM public.check_rate_limit('account.credentials', 'fixture', 10, 900);
  RAISE EXCEPTION 'Limiter reported success without its storage table';
EXCEPTION WHEN undefined_table THEN NULL;
END;
$$;
RESET ROLE;
ROLLBACK;
