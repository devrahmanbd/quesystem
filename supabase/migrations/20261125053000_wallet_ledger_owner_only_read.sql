-- Home reporting (2026-11-25): tighten the wallet_ledger read path.
--
-- The old policy "members read ledger" let ANY company member (including
-- staff) SELECT every ledger row for the company, and listWalletLedger took
-- a client-supplied companyId with no owner or permission check. A financial
-- reporting feed must not inherit that path.
--
-- New rule: only the company owner (companies.owner_id) or a platform
-- super_admin may SELECT ledger rows as an authenticated user. Writers are
-- unaffected: the Stripe webhook and domain billing write through
-- service_role, which bypasses RLS entirely. The server-side guard in
-- listWalletLedger (requireCompanyOwner) enforces the same rule above RLS,
-- so a denied caller gets an explicit 403 instead of an empty result.
--
-- FILE ONLY: this migration is not applied to any live database by this
-- round. Applying it is a separate, explicitly approved step; until then
-- the old member-read policy still governs live reads.
-- Merge note (muse-on-backend, 2026-11-25): renumbered 20261125053000 at
-- the merge — admission keeps 20261125050000, waitlist is 051000,
-- lifecycle 052000, reporting 053000, in dependency order.

DROP POLICY IF EXISTS "members read ledger" ON public.wallet_ledger;

CREATE POLICY "owners read ledger" ON public.wallet_ledger
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = wallet_ledger.company_id
        AND c.owner_id = auth.uid()
    )
    OR public.has_role(auth.uid(), 'super_admin')
  );
