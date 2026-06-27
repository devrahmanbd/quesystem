-- Tighten the public booking INSERT policy so direct anon/auth clients cannot
-- spoof tenant links, statuses, staff arrays, or another user's customer account.

DROP POLICY IF EXISTS "bookings anon create" ON public.bookings;
DROP POLICY IF EXISTS "bookings public create" ON public.bookings;

CREATE POLICY "bookings public create"
ON public.bookings
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'pending'::public.booking_status
  AND scheduled_at >= (now() - interval '5 minutes')
  AND COALESCE(party_size, 1) >= 1
  AND EXISTS (
    SELECT 1
    FROM public.companies c
    WHERE c.id = bookings.company_id
      AND c.is_published = true
      AND COALESCE(c.is_suspended, false) = false
  )
  AND service_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.services s
    WHERE s.id = bookings.service_id
      AND s.company_id = bookings.company_id
      AND s.is_active = true
  )
  AND staff_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.staff_members st
    WHERE st.id = bookings.staff_id
      AND st.company_id = bookings.company_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM unnest(COALESCE(bookings.assigned_staff_ids, ARRAY[]::uuid[])) AS assigned(id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.staff_members st
      WHERE st.id = assigned.id
        AND st.company_id = bookings.company_id
    )
  )
  AND (
    bookings.customer_account_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.customer_accounts ca
      WHERE ca.id = bookings.customer_account_id
        AND ca.company_id = bookings.company_id
        AND ca.user_id = auth.uid()
        AND lower(ca.email) = lower(COALESCE(bookings.customer_email, ''))
    )
  )
  AND (
    bookings.recurrence_parent_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.bookings parent
      WHERE parent.id = bookings.recurrence_parent_id
        AND parent.company_id = bookings.company_id
        AND parent.service_id = bookings.service_id
        AND parent.customer_email IS NOT DISTINCT FROM bookings.customer_email
    )
  )
);

GRANT INSERT ON public.bookings TO anon, authenticated;
