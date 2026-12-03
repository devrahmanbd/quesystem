-- 20261128160000 — Restore the chain-specified grant state on
-- public.platform_errors (PR #30 pre-merge acceptance closure, 2026-12-03).
--
-- Investigation summary (full evidence in docs/handoffs/muse-frontend.md):
--   * The migration chain NEVER grants INSERT on platform_errors to anon:
--     the creating migration (20260625071124) and the full-schema replay
--     (20260728122648) both grant exactly SELECT to anon and SELECT, INSERT
--     to authenticated, with service_role holding ALL. An isolated database
--     built from the current chain confirms the effective state: an anon
--     INSERT is refused with "permission denied for table platform_errors".
--   * The application never writes platform_errors with the anon key:
--     browser error reports go through the reportClientError server
--     function (validated, scrubbed, length-capped), which writes with the
--     service-role client; server-side capture uses the same admin path.
--   * Staging, however, carries arwdDxtm (ALL privileges) for anon and
--     authenticated on this table — residue of the hosted-era application
--     of the schema, applied outside the migration files and never
--     reconciled. Combined with the (deliberate) INSERT policy
--     "anyone can report errors" (WITH CHECK user_id IS NULL OR
--     user_id = auth.uid()), the excess grant makes unauthenticated
--     arbitrary error-row injection possible on staging, which the chain
--     does not permit anywhere.
--
-- This migration restores exactly the chain-specified grants. It is a
-- no-op on a database built purely from the chain, and it removes only the
-- drift on databases that carry the excess grants. The RLS policies are
-- NOT changed: the INSERT policy continues to serve the authenticated
-- role (which holds the INSERT grant), and reads remain super-admin-only.
-- service_role is untouched so the application's own error reporting
-- keeps working.
--
-- Applied to STAGING ONLY in this round. Production application is an
-- owner decision (production is expected to carry the same hosted-era
-- grants and therefore the same exposure until this is applied there).

REVOKE ALL ON public.platform_errors FROM anon, authenticated;
GRANT SELECT ON public.platform_errors TO anon;
GRANT SELECT, INSERT ON public.platform_errors TO authenticated;
