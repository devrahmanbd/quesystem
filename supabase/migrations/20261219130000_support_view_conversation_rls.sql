-- Audit fix 2026-12-19 (shard B): support internal notes readable by any
-- company member, including staff.
--
-- conversation_sessions (which carries internal_notes) and
-- conversation_messages were readable/writable under RLS by ANY
-- company_members row ("Tenant members access own conversation ...",
-- narrowed only to exclude managers by 20261212160000). The route guard
-- requires support.view, but direct PostgREST/Realtime access bypassed it.
--
-- This replaces the tenant-member policies with support.view-scoped ones:
-- company owner, super_admin, or a role/custom-role grant of support.view
-- in that company (has_permission already scopes role grants to membership
-- and excludes manager memberships). Server functions enforce the same
-- check (src/lib/support-access.server.ts); RLS is the backstop for direct
-- table/Realtime access. Customer session/message creation goes through
-- service-role server functions, so the public-insert policies are
-- untouched. Idempotent: drop-if-exists + create.

DROP POLICY IF EXISTS "Tenant members access own conversation sessions"
  ON public.conversation_sessions;
CREATE POLICY "Support viewers access own conversation sessions"
  ON public.conversation_sessions FOR ALL TO authenticated
  USING (
    public.has_permission(auth.uid(), 'support.view', company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = conversation_sessions.company_id AND c.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_permission(auth.uid(), 'support.view', company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = conversation_sessions.company_id AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Tenant members access own conversation messages"
  ON public.conversation_messages;
CREATE POLICY "Support viewers access own conversation messages"
  ON public.conversation_messages FOR ALL TO authenticated
  USING (
    public.has_permission(auth.uid(), 'support.view', company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = conversation_messages.company_id AND c.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_permission(auth.uid(), 'support.view', company_id)
    OR EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = conversation_messages.company_id AND c.owner_id = auth.uid()
    )
  );
