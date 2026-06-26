
DROP POLICY IF EXISTS "staff public read" ON public.staff_members;
CREATE POLICY "staff public read" ON public.staff_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = staff_members.company_id
      AND c.is_published = true
      AND COALESCE(c.is_suspended, false) = false
  )
);
