-- Auth/ingress completion (Item 4a): staff team-invitation issuance.
-- Manager invitations were wired in PR #48 (issue_manager_invitation +
-- /join-manager); general staff invitations had an acceptance RPC
-- (accept_account_invitation already handles role=staff, incl. the
-- user_roles grant) but no issuance path, so the invitation library had
-- no staff caller. This adds the missing issuance boundary, mirroring
-- issue_manager_invitation protections exactly:
--   * owner-only, resolved from auth.uid() inside the definer boundary
--     (no client-supplied company/tenant parameter — WS12 rule);
--   * active-session required; SHA-256 hash only (raw token never stored);
--   * 72h expiry, single-use, per-company 20/24h issuance ceiling under
--     the same advisory lock as manager issuance;
--   * re-issue only replaces a revoked/expired staff invite for the same
--     email (so a removed member can be re-invited); an active invite of
--     any role is never silently replaced, and current members are refused;
--   * audited (staff.invitation_issued).
-- Additive; not applied to production by this change.

CREATE FUNCTION public.issue_team_invitation(_email text, _hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor uuid := auth.uid();
  owned_company_id uuid;
  email_address text := lower(btrim(_email));
  invite_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN RETURN false; END IF;
  SELECT id INTO owned_company_id FROM public.companies WHERE owner_id = actor AND NOT is_suspended FOR SHARE;
  IF owned_company_id IS NULL OR email_address IS NULL OR char_length(email_address) > 254
     OR email_address !~ '^[^[:space:]@]+@[^[:space:]@]+$'
     OR _hash IS NULL OR _hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id = actor AND lower(btrim(email)) = email_address) THEN
    RETURN false;
  END IF;
  -- Already a member of this company: an invitation would be a no-op trap.
  IF EXISTS (
    SELECT 1 FROM public.company_members m
    JOIN auth.users u ON u.id = m.user_id
    WHERE m.company_id = owned_company_id AND lower(btrim(u.email)) = email_address
  ) THEN RETURN false; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('que:invite:' || owned_company_id::text, 0));
  IF (
    SELECT count(*) FROM public.invite_tokens i
    WHERE i.company_id = owned_company_id
      AND i.created_at >= statement_timestamp() - interval '24 hours'
  ) >= 20 THEN RETURN false; END IF;

  INSERT INTO public.invite_tokens AS previous (
    company_id, token_hash, email, role, issued_by, expires_at, manager_scope, manager_location_id
  ) VALUES (
    owned_company_id, _hash, email_address, 'staff', actor,
    statement_timestamp() + interval '72 hours', NULL, NULL
  )
  ON CONFLICT ON CONSTRAINT invite_tokens_company_id_email_key DO UPDATE SET
    token_hash = excluded.token_hash, issued_by = excluded.issued_by,
    expires_at = excluded.expires_at, created_at = statement_timestamp(),
    revoked = false, revoked_at = NULL, consumed = false, consumed_at = NULL,
    manager_scope = NULL, manager_location_id = NULL
  WHERE previous.role = 'staff'
    AND (previous.revoked OR previous.expires_at <= statement_timestamp())
  RETURNING id INTO invite_id;
  IF invite_id IS NULL THEN RETURN false; END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'staff.invitation_issued', 'invite_token', invite_id,
    jsonb_build_object('company_id', owned_company_id));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_team_invitation(text, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.issue_team_invitation(text, text) TO authenticated;
