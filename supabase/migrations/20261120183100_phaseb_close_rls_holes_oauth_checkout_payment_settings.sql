-- Phase B (core-first), item 3: close the three live RLS holes proven
-- in the Phase A audit (2026-11-20, staging PostgREST).
--
-- Root cause: the 2026-07-28 re-dump re-created policies the June
-- tightenings had dropped. These fixes are therefore NEW migrations
-- dated after the re-dump, re-applying the June tightenings:
--   * 20260625140135 dropped the checkout_sessions anon UPDATE/INSERT
--     policies ("Writes happen only via server functions using the
--     service role");
--   * 20260625140846 dropped platform_payment_settings "read settings"
--     and created the super-admin-only read policy.
-- Only tightening: no policy is widened, no bookings policy is touched
-- (the loose bookings anon-create policy is a known separate item).
--
-- (1) oauth_tokens — CRITICAL, anon read/write.
--     Live policy `oauth_tokens_system` was `FOR ALL USING (true)` with
--     no TO clause, i.e. PUBLIC, and anon held full CRUD grants, so any
--     anonymous caller could read/insert/update/delete OAuth tokens via
--     PostgREST. Replaced with a service_role-only policy (the table's
--     own comment says "system-only (no direct user access)") and the
--     anon CRUD grants are revoked. service_role bypasses RLS, so
--     server-side service-role writes (e.g. partners.server.ts token
--     issuance) keep working. No policy permits `authenticated`, so
--     authenticated reads are denied by RLS as well.
DROP POLICY IF EXISTS "oauth_tokens_system" ON public.oauth_tokens;
CREATE POLICY "oauth_tokens_system" ON public.oauth_tokens
  FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE DELETE, INSERT, SELECT, UPDATE, TRUNCATE
  ON public.oauth_tokens FROM anon;
ALTER TABLE public.oauth_tokens ENABLE ROW LEVEL SECURITY;

-- (2) checkout_sessions — HIGH, anon update of any session.
--     Live policy `checkout anon update by session` was
--     `UPDATE ... USING (true) WITH CHECK (true)` for anon+authenticated.
--     Dropped. Writes happen only via server functions using the service
--     role, which bypasses RLS. The anon SELECT grant is also revoked so
--     anonymous PostgREST access to the table is closed outright and the
--     closure is observable (anon GET goes 200 -> 403); the authenticated
--     tenant+super-admin SELECT policy is untouched. The anon INSERT
--     policy is deliberately left in place (out of scope for this item;
--     see the Phase B report caveat) — anon still holds the INSERT grant.
DROP POLICY IF EXISTS "checkout anon update by session" ON public.checkout_sessions;
REVOKE SELECT ON public.checkout_sessions FROM anon;

-- (3) platform_payment_settings — MEDIUM, readable by any auth user.
--     Live policy `read settings` was `SELECT ... USING (true)` for
--     authenticated, so a fresh user with no roles read 4 rows. Dropped.
--     The super-admin-only read policy (June tightening, still live) is
--     re-asserted idempotently so this migration alone guarantees the
--     intended end state; super-admin writes are untouched.
DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'platform_payment_settings'
      AND policyname = 'platform_payment_settings super admin read'
  ) THEN
    CREATE POLICY "platform_payment_settings super admin read"
      ON public.platform_payment_settings FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
  END IF;
END $$;
