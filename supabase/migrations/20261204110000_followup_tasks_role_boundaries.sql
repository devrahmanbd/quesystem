-- 20261204110000 — WS1c: followup_tasks role boundaries (finding OD-Q2-2).
--
-- Evidence: the single "Members manage their company follow-ups" policy
-- let ANY company member read and write the tenant's recovery tasks
-- through the API (task titles include customer names). The product
-- model, from the code that consumes the table:
--   * The Recovery queue (recovery-queue.functions.ts) and the booking
--     operations snapshot are owner surfaces — both resolve the company
--     through companies.owner_id before reading.
--   * Reporting is owner-only for initial Core (consolidated decision,
--     2026-11-25).
--   * The automatic writer (followup-tasks.ts generator) and the
--     list/status helpers run on the service-role client and are
--     unaffected by RLS.
--   * The schema carries assignee_staff_id by design: an assigned staff
--     member is the one non-owner role with a legitimate relationship
--     to a specific task.
--
-- The replacement model, nothing broader:
--   * Company owner (or super_admin, as in the original policy):
--     full manage over their company's tasks.
--   * Assigned staff (assignee_staff_id resolves to a staff_members row
--     whose user_id is the caller): SELECT + UPDATE of that task only —
--     read and work/complete what is assigned to them. Assignees are
--     never populated by today's writers, so this grants no effective
--     access until assignment is used; it exists so the boundary is the
--     designed one when it is.
--   * Everyone else (unrelated staff, other members, customers): no
--     direct API access. A recorded consequence: the ops-briefing
--     manual-create endpoint (createManualFollowUp) resolves its
--     company at member level in code, so a non-owner member caller
--     will now be denied at the database layer; owner callers are
--     unaffected. The endpoint's code is unchanged.
--
-- STAGING ONLY at authoring time; production application requires the
-- owner's separate authorization.

DROP POLICY "Members manage their company follow-ups" ON public.followup_tasks;

CREATE POLICY "follow-ups owner manage" ON public.followup_tasks
  FOR ALL TO authenticated
  USING (
    (EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE ((c.id = followup_tasks.company_id) AND (c.owner_id = auth.uid()))
    ))
    OR has_role(auth.uid(), 'super_admin'::app_role)
  )
  WITH CHECK (
    (EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE ((c.id = followup_tasks.company_id) AND (c.owner_id = auth.uid()))
    ))
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "follow-ups assignee read" ON public.followup_tasks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      WHERE ((s.id = followup_tasks.assignee_staff_id) AND (s.user_id = auth.uid()))
    )
  );

CREATE POLICY "follow-ups assignee update" ON public.followup_tasks
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      WHERE ((s.id = followup_tasks.assignee_staff_id) AND (s.user_id = auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.staff_members s
      WHERE ((s.id = followup_tasks.assignee_staff_id) AND (s.user_id = auth.uid()))
    )
  );

NOTIFY pgrst, 'reload schema';
