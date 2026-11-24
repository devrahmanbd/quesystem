-- Privacy boundary (decision A, 2026-11-24, recorded in the
-- core/backend-integration branch history): raw bookings rows stay
-- available to owners and super admins (new "bookings owner raw read"
-- policy below) AND to assigned staff for their own appointments via the
-- surviving "bookings staff read" policy (created 20260621133814:42,
-- re-created 20260728092159:125-129; never dropped by any migration).
-- That policy is the D7 mechanism (user-decided 2026-11-23): a staff
-- member sees identifiable customer info only for customers of their own
-- assigned appointments. Company-wide staff reads go through the redacted
-- service-role projection (listMyBookings / getStaffFlowView), scoped to
-- the viewer and masked to their own appointments — not through raw row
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
