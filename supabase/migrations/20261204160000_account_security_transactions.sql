-- Keep the already-applied PR #35 migration intact. The platform guard and
-- the account credential and invitation paths share this session predicate.
CREATE OR REPLACE FUNCTION public.current_session_active()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id = s.user_id
    WHERE s.user_id = auth.uid() AND s.id::text = auth.jwt()->>'session_id'
      AND (s.not_after IS NULL OR s.not_after > statement_timestamp())
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_active_session()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
BEGIN
  IF (claims->>'role' = 'authenticated' OR claims ? 'session_id')
    AND NOT public.current_session_active() THEN
    RAISE EXCEPTION 'session is no longer active' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Account credentials remain accessible only to the trusted server.
REVOKE ALL ON public.mfa_secrets, public.recovery_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mfa_secrets, public.recovery_codes TO service_role;

ALTER TABLE public.mfa_secrets ADD COLUMN last_verified_step bigint;

CREATE FUNCTION public.replace_pending_account_mfa(_user uuid, _ciphertext text, _hashes text[])
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF _user IS NULL OR _ciphertext IS NULL OR _ciphertext NOT LIKE 'v1:%'
     OR cardinality(_hashes) IS DISTINCT FROM 10 THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:account-mfa:' || _user::text, 0));
  IF EXISTS (SELECT 1 FROM public.mfa_secrets WHERE user_id = _user AND active) THEN
    RETURN false;
  END IF;
  DELETE FROM public.mfa_secrets WHERE user_id = _user;
  DELETE FROM public.recovery_codes WHERE user_id = _user;
  INSERT INTO public.mfa_secrets (user_id, secret) VALUES (_user, _ciphertext);
  INSERT INTO public.recovery_codes (user_id, code_hash)
    SELECT _user, hash FROM unnest(_hashes) AS codes(hash);
  RETURN true;
END;
$$;

-- The server verifies the code against the factor it read. Re-check the
-- factor identity, freshness and replay condition while holding its lock.
CREATE FUNCTION public.apply_account_totp_step(_user uuid, _factor uuid, _step bigint, _operation text)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  current_step bigint;
  factor public.mfa_secrets;
BEGIN
  IF _user IS NULL OR _factor IS NULL OR _step IS NULL OR _operation IS NULL
     OR _operation NOT IN ('activate', 'verify', 'disable') THEN
    RETURN false;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:account-mfa:' || _user::text, 0));
  current_step := floor(extract(epoch FROM clock_timestamp()) / 30);
  IF _step NOT BETWEEN current_step - 1 AND current_step + 1 THEN
    RETURN false;
  END IF;
  SELECT * INTO factor FROM public.mfa_secrets
    WHERE user_id = _user AND id = _factor FOR UPDATE;
  IF NOT FOUND OR factor.active IS DISTINCT FROM (_operation <> 'activate')
     OR _step <= coalesce(factor.last_verified_step, -1)
     OR (_operation = 'activate' AND factor.created_at < clock_timestamp() - interval '10 minutes') THEN
    RETURN false;
  END IF;
  IF _operation = 'disable' THEN
    DELETE FROM public.recovery_codes WHERE user_id = _user;
    DELETE FROM public.mfa_secrets WHERE user_id = _user;
  ELSE
    UPDATE public.mfa_secrets SET
      active = true,
      activated_at = coalesce(activated_at, clock_timestamp()),
      last_verified_step = _step
    WHERE id = factor.id;
  END IF;
  RETURN true;
END;
$$;

CREATE FUNCTION public.consume_account_recovery_code(_user uuid, _hash text)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF _user IS NULL OR _hash IS NULL THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:account-mfa:' || _user::text, 0));
  UPDATE public.recovery_codes SET used = true, used_at = clock_timestamp()
    WHERE user_id = _user AND code_hash = _hash AND NOT used
      AND EXISTS (SELECT 1 FROM public.mfa_secrets WHERE user_id = _user AND active);
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_pending_account_mfa(uuid, text, text[]),
  public.apply_account_totp_step(uuid, uuid, bigint, text),
  public.consume_account_recovery_code(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_pending_account_mfa(uuid, text, text[]),
  public.apply_account_totp_step(uuid, uuid, bigint, text),
  public.consume_account_recovery_code(uuid, text) TO service_role;

CREATE FUNCTION public.accept_account_invitation(_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid := auth.uid();
  invite public.invite_tokens;
  verified_email text;
BEGIN
  IF actor IS NULL OR _hash IS NULL OR NOT public.current_session_active() THEN RETURN false; END IF;
  SELECT email INTO verified_email FROM auth.users
    WHERE id = actor AND email_confirmed_at IS NOT NULL FOR SHARE;
  IF verified_email IS NULL THEN RETURN false; END IF;

  SELECT * INTO STRICT invite FROM public.invite_tokens
    WHERE token_hash = _hash FOR UPDATE;
  IF invite.consumed OR invite.revoked OR NOT invite.single_use
     OR invite.expires_at <= clock_timestamp()
     OR lower(trim(invite.email)) <> lower(trim(verified_email))
     OR invite.role <> 'staff' THEN
    RETURN false;
  END IF;

  -- Only a current owner may confer staff membership. Share-lock the
  -- company so ownership cannot change between this check and insertion.
  PERFORM 1 FROM public.companies
    WHERE id = invite.company_id AND owner_id = invite.issued_by AND owner_id <> actor
    FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.company_members (company_id, user_id, role)
    VALUES (invite.company_id, actor, 'staff')
    ON CONFLICT (company_id, user_id) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.invite_tokens SET consumed = true, consumed_at = clock_timestamp()
    WHERE id = invite.id;
  RETURN true;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_account_invitation(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.accept_account_invitation(text) TO authenticated;

CREATE FUNCTION public.list_my_account_auth_sessions()
RETURNS TABLE (id uuid, user_id uuid, company_id uuid, ip text, user_agent text,
  created_at timestamptz, last_active_at timestamptz, is_current boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.id, s.user_id, NULL::uuid, s.ip::text, s.user_agent, s.created_at,
    s.updated_at, (s.id::text = auth.jwt()->>'session_id') AS is_current
  FROM auth.sessions s
  WHERE public.current_session_active() AND s.user_id = auth.uid()
    AND (s.not_after IS NULL OR s.not_after > statement_timestamp())
  ORDER BY is_current DESC, s.created_at DESC;
$$;

-- The caller is the server after fresh credential proof. Derive ownership
-- again from auth.sessions and keep the caller's verified current session.
CREATE FUNCTION public.revoke_account_auth_sessions(_actor uuid, _current uuid, _target uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  affected integer;
BEGIN
  IF _actor IS NULL OR _current IS NULL OR _target = _current THEN
    RAISE EXCEPTION 'Account session is unavailable.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('que:account-sessions:' || _actor::text, 0));
  PERFORM 1 FROM auth.sessions s WHERE s.user_id = _actor AND s.id = _current
    AND (s.not_after IS NULL OR s.not_after > clock_timestamp()) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account session is unavailable.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM auth.sessions s
    WHERE s.user_id = _actor AND s.id <> _current AND (_target IS NULL OR s.id = _target);
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_account_auth_sessions()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_account_auth_sessions()
  TO authenticated;
REVOKE ALL ON FUNCTION public.revoke_account_auth_sessions(uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_account_auth_sessions(uuid, uuid, uuid) TO service_role;
