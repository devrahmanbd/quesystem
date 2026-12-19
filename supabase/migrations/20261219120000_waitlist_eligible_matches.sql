-- 20261219120000 — waitlist eligible-matches contract + member-owner RLS
-- alignment + join dedupe backstop (audit 2026-12-19, item 5 / P0.2).
--
-- Problems this closes:
--   1. No Owner-facing read returned the entries actually eligible for a
--      released slot. The board RPC returned a waiting_count over
--      service+staff+window only (counting waiters the offer RPC then
--      rejects for party/location/availability), and the Recovery UI
--      filtered candidates by service_id only, so the dropdown could
--      offer entries rejected with entry_does_not_match_slot and the
--      "N matching waiters" count could differ from the dropdown length.
--   2. The board RPC authorizes member-owners (recovery_actor_is_owner:
--      companies.owner_id OR company_members role='owner') but the
--      waitlist RLS policy "waitlist owner manage" (20261218160000)
--      recognized companies.owner_id only, so a member-owner saw counts
--      with empty candidates and the Bookings waitlist disclosure was
--      owner-only in practice.
--   3. joinWaitlist had no dedupe: repeat joins created duplicate
--      waiting rows for the same customer/service/staff/window.
--
-- What this does:
--   * list_eligible_waitlist_entries_for_recovery(_booking_id): per-slot
--     eligible entries, mirroring manual_waitlist_offer_core eligibility
--     exactly — slot open + future, source booking cancelled, slot and
--     booking agree on service/staff/instant, entry waiting in the same
--     company, service match, staff match (NULL staff = any), preferred
--     window contains the slot, no live offer already outstanding for
--     the slot, and authoritative availability for the entry's party
--     size at the released booking's recorded location
--     (released_waitlist_slot_is_offered). Owner authority (including
--     member-owners) and active session re-checked inside; no contact
--     data, no notify_token in the projection.
--   * list_released_slots_for_recovery() redefined so waiting_count is
--     the eligible count under the same predicate: count = dropdown =
--     eligible set.
--   * "waitlist owner manage" policy extended to member-owners, matching
--     recovery_actor_is_owner. Super-admin leg unchanged. Column grants
--     (20261204090000) still hide notify_token/contact from
--     authenticated; this changes row visibility only.
--   * Dedupe: existing duplicate live joins (same company, service,
--     staff, lower(email), preferred window, status waiting/notified)
--     are collapsed to the oldest row; later duplicates are cancelled
--     (never deleted, so history stays auditable). A partial unique
--     index then makes repeat joins impossible at the database layer;
--     joinWaitlist checks first and returns the existing entry, and
--     treats a unique-violation race the same way.
--
-- Not applied to production by this change; deployment needs the
-- owner's release approval + migration window like every migration.

-- 1. Eligible-entries RPC ---------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_eligible_waitlist_entries_for_recovery(
  _booking_id uuid
)
RETURNS TABLE (
  entry_id uuid,
  customer_name text,
  party_size integer,
  staff_id uuid,
  preferred_from timestamptz,
  preferred_to timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
  slot record;
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() OR _booking_id IS NULL THEN
    RETURN;
  END IF;

  SELECT rs.company_id, rs.service_id, rs.staff_id, rs.scheduled_at, rs.status,
         b.status AS booking_status, b.service_id AS booking_service_id,
         b.staff_id AS booking_staff_id, b.scheduled_at AS booking_scheduled_at,
         b.location_id
  INTO slot
  FROM public.released_slots rs
  JOIN public.bookings b ON b.id = rs.booking_id AND b.company_id = rs.company_id
  WHERE rs.booking_id = _booking_id;

  IF NOT FOUND OR NOT public.recovery_actor_is_owner(slot.company_id, actor) THEN
    RETURN;
  END IF;

  -- Mirror manual_waitlist_offer_core's slot gates: an entry is only
  -- offerable while the slot is open, in the future, backed by a
  -- cancelled booking that agrees with the released row, and no live
  -- offer is already outstanding for the same service/staff/instant.
  IF slot.status <> 'open'
     OR slot.scheduled_at <= clock_timestamp()
     OR slot.booking_status <> 'cancelled'
     OR slot.service_id IS DISTINCT FROM slot.booking_service_id
     OR slot.staff_id IS DISTINCT FROM slot.booking_staff_id
     OR slot.scheduled_at IS DISTINCT FROM slot.booking_scheduled_at
     OR slot.service_id IS NULL
     OR slot.staff_id IS NULL
  THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.waitlist w
    JOIN public.bookings ob ON ob.id = w.offered_booking_id
    WHERE w.status = 'notified'
      AND w.offer_expires_at > now()
      AND ob.company_id = slot.company_id
      AND ob.service_id = slot.service_id
      AND ob.staff_id = slot.staff_id
      AND ob.scheduled_at = slot.scheduled_at
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT w.id, w.customer_name, w.party_size, w.staff_id,
         w.preferred_from, w.preferred_to, w.created_at
  FROM public.waitlist w
  WHERE w.company_id = slot.company_id
    AND w.status = 'waiting'
    AND w.service_id = slot.service_id
    AND (w.staff_id IS NULL OR w.staff_id = slot.staff_id)
    AND (w.preferred_from IS NULL OR slot.scheduled_at >= w.preferred_from)
    AND (w.preferred_to IS NULL OR slot.scheduled_at <= w.preferred_to)
    AND public.released_waitlist_slot_is_offered(
      slot.company_id, slot.service_id, slot.staff_id, slot.scheduled_at,
      w.party_size, slot.location_id)
  ORDER BY w.created_at ASC, w.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_eligible_waitlist_entries_for_recovery(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_eligible_waitlist_entries_for_recovery(uuid)
  TO authenticated, service_role;

-- 2. Board RPC: waiting_count becomes the eligible count -------------------
-- Same shape/grants as 20261215160000; only the count predicate changes
-- so the number on the card equals the eligible dropdown length.

CREATE OR REPLACE FUNCTION public.list_released_slots_for_recovery()
RETURNS TABLE (
  booking_id uuid,
  company_id uuid,
  service_id uuid,
  service_name text,
  staff_name text,
  scheduled_at timestamptz,
  released_at timestamptz,
  status text,
  waiting_count bigint,
  offered_entry_id uuid,
  offered_customer_name text,
  offer_expires_at timestamptz,
  notification_status text,
  notification_channel text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT
    rs.booking_id,
    rs.company_id,
    rs.service_id,
    s.name,
    sm.display_name,
    rs.scheduled_at,
    rs.released_at,
    rs.status,
    (
      SELECT count(*)
      FROM public.waitlist w
      JOIN public.bookings bk
        ON bk.id = rs.booking_id AND bk.company_id = rs.company_id
      WHERE rs.status = 'open'
        AND rs.scheduled_at > clock_timestamp()
        AND bk.status = 'cancelled'
        AND rs.service_id IS NOT DISTINCT FROM bk.service_id
        AND rs.staff_id IS NOT DISTINCT FROM bk.staff_id
        AND rs.scheduled_at IS NOT DISTINCT FROM bk.scheduled_at
        AND w.company_id = rs.company_id
        AND w.service_id = rs.service_id
        AND w.status = 'waiting'
        AND (w.staff_id IS NULL OR w.staff_id = rs.staff_id)
        AND (w.preferred_from IS NULL OR rs.scheduled_at >= w.preferred_from)
        AND (w.preferred_to IS NULL OR rs.scheduled_at <= w.preferred_to)
        AND NOT EXISTS (
          SELECT 1
          FROM public.waitlist lw
          JOIN public.bookings ob ON ob.id = lw.offered_booking_id
          WHERE lw.status = 'notified'
            AND lw.offer_expires_at > now()
            AND ob.company_id = rs.company_id
            AND ob.service_id = rs.service_id
            AND ob.staff_id = rs.staff_id
            AND ob.scheduled_at = rs.scheduled_at
        )
        AND public.released_waitlist_slot_is_offered(
          rs.company_id, rs.service_id, rs.staff_id, rs.scheduled_at,
          w.party_size, bk.location_id)
    ),
    rs.offered_waitlist_entry_id,
    ow.customer_name,
    ow.offer_expires_at,
    nr.status,
    nr.channel
  FROM public.released_slots rs
  JOIN public.services s ON s.id = rs.service_id
  LEFT JOIN public.staff_members sm ON sm.id = rs.staff_id
  LEFT JOIN public.waitlist ow ON ow.id = rs.offered_waitlist_entry_id
  LEFT JOIN LATERAL (
    SELECT r.status, r.channel
    FROM public.reminders r
    WHERE r.booking_id = rs.booking_id
      AND r.wave_key = 'waitlist_offer'
      AND r.payload ->> 'waitlist_entry_id' = rs.offered_waitlist_entry_id::text
    ORDER BY r.scheduled_at DESC
    LIMIT 1
  ) nr ON rs.offered_waitlist_entry_id IS NOT NULL
  WHERE rs.status IN ('open', 'offered')
    AND rs.scheduled_at > now()
    AND public.recovery_actor_is_owner(rs.company_id, actor)
  ORDER BY rs.scheduled_at ASC
  LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.list_released_slots_for_recovery() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_released_slots_for_recovery()
  TO authenticated, service_role;

-- 3. Member-owner RLS alignment ---------------------------------------------
-- Same predicate as recovery_actor_is_owner (owner_id OR member role
-- 'owner'), inlined so the policy does not depend on a helper grant.

DROP POLICY IF EXISTS "waitlist owner manage" ON public.waitlist;
CREATE POLICY "waitlist owner manage" ON public.waitlist
  FOR ALL USING (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = waitlist.company_id AND c.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.company_members m
               WHERE m.company_id = waitlist.company_id
                 AND m.user_id = auth.uid()
                 AND m.role::text = 'owner')
  ) WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.companies c
               WHERE c.id = waitlist.company_id AND c.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.company_members m
               WHERE m.company_id = waitlist.company_id
                 AND m.user_id = auth.uid()
                 AND m.role::text = 'owner')
  );

-- 4. Join dedupe: collapse existing duplicates, then unique backstop --------

WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY company_id, service_id,
                        COALESCE(staff_id, '00000000-0000-0000-0000-000000000000'::uuid),
                        lower(btrim(customer_email)),
                        COALESCE(preferred_from, '-infinity'::timestamptz),
                        COALESCE(preferred_to, 'infinity'::timestamptz)
           ORDER BY created_at ASC, id ASC
         ) AS rn
  FROM public.waitlist
  WHERE status IN ('waiting', 'notified')
)
UPDATE public.waitlist w
SET status = 'cancelled', updated_at = now()
FROM ranked r
WHERE w.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS waitlist_live_join_dedupe_idx
  ON public.waitlist (
    company_id,
    service_id,
    COALESCE(staff_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(customer_email)),
    COALESCE(preferred_from, '-infinity'::timestamptz),
    COALESCE(preferred_to, 'infinity'::timestamptz)
  )
  WHERE status IN ('waiting', 'notified');

NOTIFY pgrst, 'reload schema';
