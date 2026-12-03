-- 20261204130000 — WS1e: direct-API sweep fixes (member-manage → role model).
--
-- The full PostgREST sweep (WS1e) found the same defect class as
-- OD-Q2-2/3/4 on eight more surfaces: legacy "members manage" policies
-- grant EVERY company member — including staff — access the product
-- role model reserves for the company owner (or the resource's own
-- person). Before-probes with real JWTs (scripts/qa/security/
-- sweep-probes.ts, evidence ws1e-before): a staff JWT could read the
-- company's provider secrets row, AI gateway key material, payment
-- account credentials and webhook signing secrets; PATCH the company
-- subscription (cancel_at_period_end flipped and persisted); read
-- another staff member's calendar-feed password and phone registry
-- entry; and bulk-read the company's customer accounts (against the
-- D7 model). This migration narrows each surface to the model its
-- product code already enforces. Server-side flows use the
-- service-role client and are unaffected.
--
-- STAGING ONLY at authoring time; production application requires the
-- owner's separate authorization.

-- 1. company_secrets → owner (+ super_admin) only.
DROP POLICY "members delete company secrets" ON public.company_secrets;
DROP POLICY "members read company secrets" ON public.company_secrets;
DROP POLICY "members update company secrets" ON public.company_secrets;
DROP POLICY "members write company secrets" ON public.company_secrets;
CREATE POLICY "secrets owner manage" ON public.company_secrets
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = company_secrets.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = company_secrets.company_id AND c.owner_id = auth.uid())
  );

-- 2. company_ai_settings → owner (+ super_admin) only.
DROP POLICY "members delete company ai settings" ON public.company_ai_settings;
DROP POLICY "members read company ai settings" ON public.company_ai_settings;
DROP POLICY "members update company ai settings" ON public.company_ai_settings;
DROP POLICY "members write company ai settings" ON public.company_ai_settings;
CREATE POLICY "ai settings owner manage" ON public.company_ai_settings
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = company_ai_settings.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = company_ai_settings.company_id AND c.owner_id = auth.uid())
  );

-- 3. subscriptions: members keep their read policies; the member UPDATE
--    policy (any member could rewrite the company's plan state) goes.
-- The November owner-guard migration already removes this policy on a clean replay.
DROP POLICY IF EXISTS "subscriptions member update" ON public.subscriptions;

-- 4. payment_accounts → owner (+ super_admin) only.
-- On the repository chain the November owner policy already replaced the member policy.
DROP POLICY IF EXISTS "members manage payment accounts" ON public.payment_accounts;
DROP POLICY IF EXISTS "owners manage payment accounts" ON public.payment_accounts;
CREATE POLICY "payment accounts owner manage" ON public.payment_accounts
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = payment_accounts.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = payment_accounts.company_id AND c.owner_id = auth.uid())
  );

-- 5. outbound_webhooks → owner (+ super_admin) only.
DROP POLICY "members manage webhooks" ON public.outbound_webhooks;
CREATE POLICY "webhooks owner manage" ON public.outbound_webhooks
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = outbound_webhooks.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = outbound_webhooks.company_id AND c.owner_id = auth.uid())
  );

-- 6. phone_numbers → owner manage + the entry's own person (staff rows
--    resolve through staff_members, the staff_availability self model).
DROP POLICY "Members manage their company phone numbers" ON public.phone_numbers;
CREATE POLICY "phone numbers owner manage" ON public.phone_numbers
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = phone_numbers.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = phone_numbers.company_id AND c.owner_id = auth.uid())
  );
CREATE POLICY "phone numbers self manage" ON public.phone_numbers
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.id = phone_numbers.owner_id
              AND sm.company_id = phone_numbers.company_id
              AND sm.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.id = phone_numbers.owner_id
              AND sm.company_id = phone_numbers.company_id
              AND sm.user_id = auth.uid())
  );

-- 7. tenant_domains → owner (+ super_admin) only; the member policies
--    (including reads of verification_token) go. The two super_admin
--    policies stay.
DROP POLICY "tenant_domains_delete_member" ON public.tenant_domains;
DROP POLICY "tenant_domains_insert_member" ON public.tenant_domains;
DROP POLICY "tenant_domains_select_member" ON public.tenant_domains;
DROP POLICY "tenant_domains_update_member" ON public.tenant_domains;
DROP POLICY "tenant_domains_tenant_read" ON public.tenant_domains;
CREATE POLICY "tenant domains owner manage" ON public.tenant_domains
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = tenant_domains.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = tenant_domains.company_id AND c.owner_id = auth.uid())
  );

-- 8. external_calendar_feeds → owner manage + the feed's own staff
--    member (feeds are per-staff; a feed's credentials are visible to
--    its owner and the company owner, nobody else).
DROP POLICY "feeds: members delete" ON public.external_calendar_feeds;
DROP POLICY "feeds: members read" ON public.external_calendar_feeds;
DROP POLICY "feeds: members update" ON public.external_calendar_feeds;
DROP POLICY "feeds: members write" ON public.external_calendar_feeds;
CREATE POLICY "feeds owner manage" ON public.external_calendar_feeds
  FOR ALL TO authenticated
  USING (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = external_calendar_feeds.company_id AND c.owner_id = auth.uid())
  )
  WITH CHECK (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = external_calendar_feeds.company_id AND c.owner_id = auth.uid())
  );
CREATE POLICY "feeds self manage" ON public.external_calendar_feeds
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.id = external_calendar_feeds.staff_id
              AND sm.company_id = external_calendar_feeds.company_id
              AND sm.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.id = external_calendar_feeds.staff_id
              AND sm.company_id = external_calendar_feeds.company_id
              AND sm.user_id = auth.uid())
  );

-- 9. customer_accounts: the SELECT policy's member branch let ANY
--    member bulk-read every customer account (emails/phones) of the
--    company — beyond the D7 model. Owner replaces member; a customer
--    still reads their own row.
DROP POLICY "customer reads own" ON public.customer_accounts;
CREATE POLICY "customer reads own" ON public.customer_accounts
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = customer_accounts.company_id AND c.owner_id = auth.uid())
  );

NOTIFY pgrst, 'reload schema';
