-- Backend workflows audit, findings F1/F4 (2026-11-24):
-- location writes are owner-only, matching the services/staff pattern.
-- The three "Company members can ..." write policies admitted ANY company
-- member (so a linked staff member could create/update/delete locations).
-- They now admit only the company owner (or a super admin). The two read
-- policies are unchanged: published-company public read + member read.
-- Server fns enforce the same rule (resolveOwnedCompanyId); RLS stays
-- the second layer, never the only layer for destructive actions.

DROP POLICY IF EXISTS "Company members can insert locations" ON public.locations;
CREATE POLICY "Company owners can insert locations"
  ON public.locations FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = locations.company_id
      AND (c.owner_id = auth.uid()
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  ));

DROP POLICY IF EXISTS "Company members can update locations" ON public.locations;
CREATE POLICY "Company owners can update locations"
  ON public.locations FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = locations.company_id
      AND (c.owner_id = auth.uid()
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = locations.company_id
      AND (c.owner_id = auth.uid()
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  ));

DROP POLICY IF EXISTS "Company members can delete locations" ON public.locations;
CREATE POLICY "Company owners can delete locations"
  ON public.locations FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = locations.company_id
      AND (c.owner_id = auth.uid()
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role))
  ));
