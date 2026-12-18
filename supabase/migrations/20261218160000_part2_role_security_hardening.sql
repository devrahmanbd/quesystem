-- Part 2 role/security audit hardening (2026-12-18).
--
-- Findings proven read-only against production (main 7d54daec, ledger 205)
-- by simulating the anon/authenticated database roles:
--   1. anon (and any authenticated user) could SELECT the legacy secret
--      columns on published companies (resend_api_key, twilio_auth_token,
--      ultramsg_token, custom_domain_verify_token, ...). All values are
--      currently NULL, so this is a latent credential leak the moment an
--      owner saves one. Real credentials live in company_secrets /
--      provider-secrets (owner/service only); the companies columns are
--      legacy and must not be Data-API readable or writable.
--   2. oauth_tokens had an ALL/true policy plus full anon grants: any
--      future partner token hash would be anon-readable and writable.
--   3. Staff could read bookings.management_token (the customer bearer
--      token) and idempotency_key for assigned bookings directly through
--      PostgREST, bypassing the operator RPC audit/version checks.
--   4. Any company member (staff) could read company-wide customer PII
--      through member-readable tables: reminders (recipient email/phone/
--      payload), waitlist (contact + notify_token, ALL manage),
--      notification_log, appointees, newsletter_subscribers,
--      form_submissions, routing_submissions, payouts, checkout_sessions,
--      webhook_deliveries, voice_call_schedules, subscriptions, and
--      domain_audit_log (whose details carried the domain verify token).
--      D7: staff identifiable-customer access is assigned-appointments
--      only. Coupons and feature_flags were member-manageable despite
--      owner-only server functions.
--   5. services/staff_members public-read policies were unconditional:
--      rows of unpublished companies were anon-readable.
--   6. An owner could directly UPDATE privileged companies columns
--      (is_suspended, payments_enabled, kyc_status, quota_locked_at),
--      self-unsuspending or self-enabling payments. A staff member could
--      UPDATE their own staff_members row's company_id/location_id/
--      is_active, moving themselves between tenants. A customer could
--      re-parent their customer_accounts row.
--   7. cleanup_expired_invite_tokens was anon-executable.
--
-- Owner and super-admin paths are preserved in every policy below;
-- manager access stays on the scoped SECURITY DEFINER RPCs (managers are
-- deliberately excluded from is_company_member and hold no
-- role_permissions). Service-role access is unaffected.

-- ── 1. companies legacy secret columns: no Data-API access ──────────────
-- A column REVOKE does not override a table-level grant, so replace the
-- table grants with explicit column grants excluding the credential
-- columns. Conditional on column existence: the fresh-chain schema
-- dropped some of these columns (20260625140135) while production still
-- carries them; both shapes converge. New companies columns will need an
-- explicit grant hereafter — deliberate, so a future secret column is
-- never Data-API readable by default.
DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'companies'
     AND column_name NOT IN (
       'resend_api_key', 'twilio_account_sid', 'twilio_auth_token',
       'twilio_from_number', 'ultramsg_instance_id', 'ultramsg_token',
       'custom_domain_verify_token'
     );
  REVOKE SELECT, INSERT, UPDATE ON public.companies FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.companies TO anon, authenticated', cols);
  EXECUTE format('GRANT INSERT (%s), UPDATE (%s) ON public.companies TO authenticated', cols, cols);
END;
$$;

-- ── 2. oauth_tokens: service-role only ──────────────────────────────────
DROP POLICY IF EXISTS "oauth_tokens_system" ON public.oauth_tokens;
REVOKE ALL ON public.oauth_tokens FROM anon, authenticated, PUBLIC;

-- ── 3. bookings bearer/idempotency columns: not Data-API readable ───────
-- Same table-grant replacement as companies above.
DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'bookings'
     AND column_name NOT IN ('management_token', 'idempotency_key');
  REVOKE SELECT ON public.bookings FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.bookings TO authenticated', cols);
END;
$$;

-- ── 7. invite cleanup is not a public RPC ───────────────────────────────
REVOKE EXECUTE ON FUNCTION public.cleanup_expired_invite_tokens()
  FROM anon, authenticated, PUBLIC;

-- ── 5. public catalogue reads only for published companies ──────────────
DROP POLICY IF EXISTS "services public read" ON public.services;
CREATE POLICY "services public read" ON public.services
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = services.company_id AND c.is_published)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = services.company_id AND c.owner_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

DROP POLICY IF EXISTS "staff public read" ON public.staff_members;
CREATE POLICY "staff public read" ON public.staff_members
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = staff_members.company_id AND c.is_published)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = staff_members.company_id AND c.owner_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

-- ── 4. member-readable PII tables become owner/super (or permission) ────
-- reminders: owner/super, or a member explicitly granted
-- communications.manage (the communication-channels fn's own gate).
DROP POLICY IF EXISTS "Members view their company reminders" ON public.reminders;
CREATE POLICY "reminders owner or communications manager read" ON public.reminders
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = reminders.company_id AND c.owner_id = auth.uid())
    OR (public.is_company_member(reminders.company_id, auth.uid())
        AND public.has_permission(auth.uid(), 'communications.manage', reminders.company_id))
  );
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.reminders FROM anon;

DROP POLICY IF EXISTS "Members view their company log" ON public.notification_log;
CREATE POLICY "notification log owner read" ON public.notification_log
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = notification_log.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "members manage waitlist" ON public.waitlist;
CREATE POLICY "waitlist owner manage" ON public.waitlist
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = waitlist.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = waitlist.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Members manage their company appointees" ON public.appointees;
CREATE POLICY "appointees owner manage" ON public.appointees
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.bookings b
               JOIN public.companies c ON c.id = b.company_id
               WHERE b.id = appointees.booking_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.bookings b
               JOIN public.companies c ON c.id = b.company_id
               WHERE b.id = appointees.booking_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Company members can view subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Company members can manage subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Company members can delete subscribers" ON public.newsletter_subscribers;
CREATE POLICY "newsletter subscribers owner manage" ON public.newsletter_subscribers
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = newsletter_subscribers.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = newsletter_subscribers.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "members read" ON public.form_submissions;
DROP POLICY IF EXISTS "members update" ON public.form_submissions;
DROP POLICY IF EXISTS "members delete" ON public.form_submissions;
CREATE POLICY "form submissions owner manage" ON public.form_submissions
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = form_submissions.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = form_submissions.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "members read routing submissions" ON public.routing_submissions;
CREATE POLICY "routing submissions owner read" ON public.routing_submissions
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = routing_submissions.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "members read payouts" ON public.payouts;
CREATE POLICY "payouts owner read" ON public.payouts
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = payouts.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "checkout tenant + super read" ON public.checkout_sessions;
CREATE POLICY "checkout owner + super read" ON public.checkout_sessions
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = checkout_sessions.tenant_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "members manage coupons" ON public.coupons;
CREATE POLICY "coupons owner manage" ON public.coupons
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = coupons.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = coupons.company_id AND c.owner_id = auth.uid())
  );

-- feature_flags exists in production; its creating migration does not
-- apply on a fresh chain, so guard on existence.
DO $$
BEGIN
  IF to_regclass('public.feature_flags') IS NOT NULL THEN
    EXECUTE $ff$
DROP POLICY IF EXISTS "feature_flags member manage" ON public.feature_flags;
CREATE POLICY "feature_flags owner manage" ON public.feature_flags
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = feature_flags.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = feature_flags.company_id AND c.owner_id = auth.uid())
  );
    $ff$;
  END IF;
END;
$$;

DROP POLICY IF EXISTS "members read deliveries" ON public.webhook_deliveries;
CREATE POLICY "webhook deliveries owner read" ON public.webhook_deliveries
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.outbound_webhooks w
               JOIN public.companies c ON c.id = w.company_id
               WHERE w.id = webhook_deliveries.webhook_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Members view their company call schedules" ON public.voice_call_schedules;
CREATE POLICY "voice call schedules owner manage" ON public.voice_call_schedules
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = voice_call_schedules.company_id AND c.owner_id = auth.uid())
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = voice_call_schedules.company_id AND c.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "subscriptions member read" ON public.subscriptions;

DROP POLICY IF EXISTS "members read domain audit" ON public.domain_audit_log;
CREATE POLICY "domain audit owner read" ON public.domain_audit_log
  FOR SELECT USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = domain_audit_log.company_id AND c.owner_id = auth.uid())
  );
-- Scrub any verify token previously recorded in audit details.
UPDATE public.domain_audit_log
   SET details = details - 'token'
 WHERE details ? 'token';

-- ── 6. privileged-column guards ─────────────────────────────────────────
-- Trigger guards (not column revokes) so owner self-service updates keep
-- working while platform-controlled columns stay platform-controlled.
-- service_role / postgres (auth.uid() IS NULL) and super admins pass.
CREATE OR REPLACE FUNCTION public.guard_companies_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
     OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
     OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
     OR NEW.payments_enabled IS DISTINCT FROM OLD.payments_enabled
     OR NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
     OR NEW.quota_locked_at IS DISTINCT FROM OLD.quota_locked_at
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'privileged company columns are platform-controlled'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_companies_privileged_columns()
  FROM anon, authenticated, PUBLIC;
DROP TRIGGER IF EXISTS companies_privileged_columns_guard ON public.companies;
CREATE TRIGGER companies_privileged_columns_guard
  BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.guard_companies_privileged_columns();

-- Staff self-service may edit display fields only; tenant placement and
-- activation are owner-controlled. Owner/super/service pass.
CREATE OR REPLACE FUNCTION public.guard_staff_members_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
     OR EXISTS (SELECT 1 FROM public.companies c
                WHERE c.id = OLD.company_id AND c.owner_id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.location_id IS DISTINCT FROM OLD.location_id
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'staff placement columns are owner-controlled'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_staff_members_self_update()
  FROM anon, authenticated, PUBLIC;
DROP TRIGGER IF EXISTS staff_members_self_update_guard ON public.staff_members;
CREATE TRIGGER staff_members_self_update_guard
  BEFORE UPDATE ON public.staff_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_staff_members_self_update();

-- A customer account row's tenant/user binding is system-controlled.
CREATE OR REPLACE FUNCTION public.guard_customer_accounts_binding()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  IF NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'customer account binding is system-controlled'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_customer_accounts_binding()
  FROM anon, authenticated, PUBLIC;
DROP TRIGGER IF EXISTS customer_accounts_binding_guard ON public.customer_accounts;
CREATE TRIGGER customer_accounts_binding_guard
  BEFORE UPDATE ON public.customer_accounts
  FOR EACH ROW EXECUTE FUNCTION public.guard_customer_accounts_binding();
