-- 1. Remove blanket anon read on tenant_domains. The edge lookup goes through
--    the SECURITY DEFINER function tenant_domain_edge_check(), not table reads.
REVOKE SELECT ON public.tenant_domains FROM anon;

-- 2. Members may edit their domain rows, but MUST NOT be able to self-promote a
--    row to verified/active (which would put the hostname in the edge TLS
--    allow-list and let them obtain certs for domains they do not own), nor
--    rewrite hostname / verification_token / cert bookkeeping.
CREATE OR REPLACE FUNCTION public.tenant_domains_guard_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- service_role (verifier / cron / admin code) bypasses the guard.
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user = 'service_role'
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.hostname IS DISTINCT FROM OLD.hostname THEN
    RAISE EXCEPTION 'hostname is immutable; remove and re-add the domain';
  END IF;
  IF NEW.verification_token IS DISTINCT FROM OLD.verification_token THEN
    RAISE EXCEPTION 'verification_token is managed by the verifier';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status IN ('verified','active') AND NEW.status = 'pending') THEN
    RAISE EXCEPTION 'domain status is set by the verifier, not the client';
  END IF;
  IF NEW.cert_status IS DISTINCT FROM OLD.cert_status
     OR NEW.cert_last_issued_at IS DISTINCT FROM OLD.cert_last_issued_at
     OR NEW.cert_renews_at IS DISTINCT FROM OLD.cert_renews_at
     OR NEW.check_attempts IS DISTINCT FROM OLD.check_attempts
     OR NEW.last_checked_at IS DISTINCT FROM OLD.last_checked_at THEN
    RAISE EXCEPTION 'certificate/verification bookkeeping is verifier-owned';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenant_domains_guard ON public.tenant_domains;
CREATE TRIGGER tenant_domains_guard
  BEFORE UPDATE ON public.tenant_domains
  FOR EACH ROW EXECUTE FUNCTION public.tenant_domains_guard_privileged_columns();

-- 3. New rows must always start unverified, whoever inserts them as a member.
CREATE OR REPLACE FUNCTION public.tenant_domains_force_pending_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user = 'service_role' THEN
    RETURN NEW;
  END IF;
  NEW.status := 'pending';
  NEW.cert_status := 'none';
  NEW.check_attempts := 0;
  NEW.last_checked_at := NULL;
  NEW.cert_last_issued_at := NULL;
  NEW.cert_renews_at := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenant_domains_force_pending ON public.tenant_domains;
CREATE TRIGGER tenant_domains_force_pending
  BEFORE INSERT ON public.tenant_domains
  FOR EACH ROW EXECUTE FUNCTION public.tenant_domains_force_pending_insert();

-- 4. Cron scan index: status + attempts + oldest-checked-first.
CREATE INDEX IF NOT EXISTS tenant_domains_due_idx
  ON public.tenant_domains (status, check_attempts, last_checked_at NULLS FIRST);
