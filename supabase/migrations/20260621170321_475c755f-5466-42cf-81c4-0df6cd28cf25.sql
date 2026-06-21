DROP POLICY IF EXISTS "bookings public create" ON public.bookings;

CREATE POLICY "bookings anon create"
ON public.bookings
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.companies c WHERE c.id = bookings.company_id AND c.is_published)
  AND (service_id IS NULL OR EXISTS (SELECT 1 FROM public.services s WHERE s.id = bookings.service_id AND s.company_id = bookings.company_id))
  AND (staff_id IS NULL OR EXISTS (SELECT 1 FROM public.staff_members st WHERE st.id = bookings.staff_id AND st.company_id = bookings.company_id))
);

GRANT INSERT ON public.bookings TO anon;