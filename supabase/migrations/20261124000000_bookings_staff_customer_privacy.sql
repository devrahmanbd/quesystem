-- Coworker bookings are available through the redacted workspace projection.
-- Raw rows stay available only to owners and super admins. Assigned staff
-- get booking data through that projection (service-role reads scoped to
-- the viewer and masked to their own appointments), not through raw row
-- access. Customer self-service is a separate policy, untouched here.
DROP POLICY IF EXISTS "bookings operator read with permission" ON public.bookings;
CREATE POLICY "bookings owner raw read"
  ON public.bookings FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (
      SELECT 1
      FROM public.companies AS company
      WHERE company.id = bookings.company_id AND company.owner_id = auth.uid()
    )
  );
