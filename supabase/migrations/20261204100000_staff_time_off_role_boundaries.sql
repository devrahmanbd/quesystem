-- 20261204100000 — WS1b: staff_time_off role boundaries (finding OD-Q2-4).
--
-- Evidence: the single "Members manage time off" policy let ANY company
-- member write ANY staff member's time-off rows through the API; the Q2
-- qualification proved a staff JWT modifying another staff member's row.
-- The product model — implemented in staff-time-off.functions.ts
-- (companyForStaff gate) and mirrored by staff_availability's policies,
-- which the same Q2 run verified enforce the narrow model — is:
-- owners manage any staff member's time off in their company; a linked
-- staff member manages only their own.
--
-- This replaces the member-manage policy with the staff_availability
-- pattern verbatim (owner manage + self manage). The deliberate public
-- SELECT policy ("Time off readable for published companies") is NOT
-- touched: published-company time-off readability is an intended public
-- booking surface, and it grants reads only.
--
-- STAGING ONLY at authoring time; production application requires the
-- owner's separate authorization.

DROP POLICY "Members manage time off" ON public.staff_time_off;

CREATE POLICY "time off owner manage" ON public.staff_time_off
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      JOIN public.companies c ON ((c.id = s.company_id))
      WHERE ((s.id = staff_time_off.staff_id) AND (c.owner_id = auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      JOIN public.companies c ON ((c.id = s.company_id))
      WHERE ((s.id = staff_time_off.staff_id) AND (c.owner_id = auth.uid()))
    )
  );

CREATE POLICY "time off self manage" ON public.staff_time_off
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      WHERE ((s.id = staff_time_off.staff_id) AND (s.user_id = auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      WHERE ((s.id = staff_time_off.staff_id) AND (s.user_id = auth.uid()))
    )
  );

NOTIFY pgrst, 'reload schema';
