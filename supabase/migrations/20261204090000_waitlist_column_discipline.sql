-- 20261204090000 — WS1a: close the waitlist notify_token / contact exposure
-- at the API layer (finding OD-Q2-3 from the Q2 qualification).
--
-- Evidence: the `waitlist` table carries the bearer notify_token plus
-- customer_email / customer_phone, and the authenticated role holds a
-- table-level SELECT grant, so any company member's JWT could read those
-- columns through PostgREST even though the dashboard contract
-- (listWaitlist, WS11) deliberately projects exactly six fields and never
-- the token or contact data. RLS is row-level and cannot hide columns;
-- the fix is column discipline at the privilege layer.
--
-- What this does:
--   * Revokes the table-level SELECT grant from anon and authenticated.
--   * Re-grants SELECT to authenticated on every column EXCEPT
--     notify_token, customer_email, customer_phone — the exact superset
--     the legitimate member surfaces read (listWaitlist's six fields,
--     the decision deck's waiting rows + count, the Today schedule's
--     waiting rows).
--   * anon receives no SELECT grant: no anon SELECT policy exists (the
--     "public can join waitlist" policy is INSERT-only), so anonymous
--     reads already returned no rows; the grant now matches.
--
-- What this deliberately does NOT touch:
--   * INSERT / UPDATE / DELETE grants and both RLS policies — the anon
--     join path and the member-manage row model are unchanged.
--   * service_role — the sweep (confirm-release), the reminder
--     orchestrator, the waitlist join and the token acceptance path all
--     run on the service-role client and keep full access, including
--     notify_token, which only they may ever read.
--   * customer_name stays member-readable: it is one of the six settled
--     projection fields, not contact data.
--
-- STAGING ONLY at authoring time; production application requires the
-- owner's separate authorization, like every migration before it.

REVOKE SELECT ON public.waitlist FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  company_id,
  service_id,
  staff_id,
  customer_name,
  preferred_from,
  preferred_to,
  status,
  notified_at,
  created_at,
  updated_at,
  offer_expires_at,
  offered_booking_id,
  party_size
) ON public.waitlist TO authenticated;

NOTIFY pgrst, 'reload schema';
