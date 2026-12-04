-- 20261204120000 — WS1d: durable customer self-unlink (finding F-Q1-1).
--
-- Evidence: unbindCustomerAccount DELETES the customer_accounts row and
-- keeps no tombstone, while bindCustomerAccount is invoked automatically
-- by the tenant login page on every sign-in and backfills history by
-- verified email, and listMyCustomerBookings surfaces history through a
-- verified-email fallback even with no account row at all. A customer's
-- self-unlink therefore lasted exactly until their next login: the link
-- and the history silently re-appeared (Q1 qualification, F-Q1-1).
--
-- This table is the tombstone the unlink path was missing. A row means:
-- this (company, user) link was deliberately unbound; do not recreate it
-- silently. The bind handler consults it (service-role read) and refuses
-- the automatic re-bind; only an explicit re-link (bind called with
-- relink: true) clears the row and re-associates history. The read
-- handlers' verified-email fallback excludes suppressed companies.
--
-- Access: server functions only, through the service-role client. RLS is
-- enabled with NO anon/authenticated policies and the table privileges
-- are revoked from anon/authenticated outright — no direct API surface.
--
-- STAGING ONLY at authoring time; production application requires the
-- owner's separate authorization.

CREATE TABLE public.customer_link_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id)
);

ALTER TABLE public.customer_link_suppressions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.customer_link_suppressions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.customer_link_suppressions TO service_role;

NOTIFY pgrst, 'reload schema';
