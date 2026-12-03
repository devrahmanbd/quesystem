-- 20261128170000 — Restore the chain-specified grant state on
-- public.marketing_leads and public.bookings (PR #30 follow-up to the
-- platform_errors grant restoration, 2026-12-03).
--
-- Investigation summary (full evidence in docs/handoffs/muse-frontend.md):
--   * marketing_leads: the creating migration (20260625112342) grants
--     exactly INSERT to anon and authenticated and ALL to service_role;
--     the full-schema replay (20260728122932) restates the same. No other
--     statement in the chain grants or revokes anything on this table.
--   * bookings: the chain's grant trail nets out to NO privileges for
--     anon, SELECT only for authenticated, ALL for service_role —
--     20260621123443 (initial grants) -> 20260627041000 (REVOKE INSERT
--     from anon, authenticated) -> 20260728092023 (re-grants) ->
--     20260827093000 + 20260827110000 (REVOKE UPDATE, DELETE from
--     authenticated) -> 20261125050000 admission hardening (REVOKE
--     INSERT from anon, authenticated; booking creation is RPC-only).
--   * An isolated database built from the current chain (2026-12-03)
--     confirms exactly those end states: marketing_leads anon=a,
--     authenticated=a, service_role=arwdDxtm; bookings has no anon
--     entry at all, authenticated=r, service_role=arwdDxtm.
--   * Staging and production instead carry hosted-era residue applied
--     outside the migration files: marketing_leads holds ALL privileges
--     (arwdDxtm) for anon and authenticated in both environments;
--     bookings holds rwdDxtm for anon and rDxtm for authenticated.
--     RLS policies still enforce the tested row-level contracts on both
--     tables, so this is grant-layer drift (defence in depth), not a
--     live row-access hole — the same residue class as platform_errors.
--   * Application dependencies were checked before revoking: bookings
--     reads run through the authenticated user client (SELECT is
--     preserved); every direct bookings mutation uses the service-role
--     admin client, and creation/reschedule go through definer RPCs;
--     marketing_leads is written only by the public lead endpoint with
--     the anon/publishable client (INSERT is preserved), and no client
--     path reads it; neither table has realtime subscriptions.
--
-- This migration restores exactly the chain-specified grants. It is a
-- no-op on a database built purely from the chain, and it removes only
-- the drift on databases that carry the excess grants. The RLS policies
-- are NOT changed. service_role already holds ALL in every state and is
-- left untouched, matching 20261128160000's approach, so the
-- application's own service-role paths keep working.
--
-- Applied to STAGING ONLY in this round. Production application awaits
-- a separate owner go-ahead (production carries the same drift).

REVOKE ALL ON public.marketing_leads FROM anon, authenticated;
GRANT INSERT ON public.marketing_leads TO anon, authenticated;

REVOKE ALL ON public.bookings FROM anon, authenticated;
GRANT SELECT ON public.bookings TO authenticated;
