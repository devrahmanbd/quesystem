-- Coworker bookings are available through the redacted workspace projection.
-- Keep raw rows available to owners, super admins, assigned staff, and the
-- separate customer self-service policy.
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
