-- Waitlist / slot-recovery hardening (audit: waitlist-recovery-audit.md, F1/F2/F5/F8/F11).
--
-- What this migration adds, and why (each piece is files-only until applied):
--
--   1. `released_slots` (F1) — a persistent record of every freed slot.
--      Before this, a "freed slot" was re-derived each sweep from cancelled
--      booking rows with a 60-minute lookback and a 200-row cap, so a slot
--      freed while the sweep was down, or with no waiter yet, or past the
--      cap, was never offered. The capture trigger below records the slot
--      at cancellation time (any cancellation: system release, operator
--      cancel, customer token-cancel), and the backfill covers slots freed
--      before this migration. The sweep offers from this table, so an open
--      slot survives a down sweep and waits for a waiter to join.
--      This is NOT a second source for the cancellation event itself: the
--      governed-communication-intents capture trigger
--      (20260827140000) already records a `booking_cancelled` intent per
--      cancellation. That table is the comms record; this table is the
--      offer-state record (open / offered / filled / closed).
--   2. `offer_waitlist_slot` (F2/F5/F8) — the atomic offer claim.
--      Flipping the entry to `notified` AND inserting the `waitlist_offer`
--      reminder row happen in ONE transaction, so a live offer can never
--      exist with no notification queued. The claim is atomic
--      (`SELECT ... FOR UPDATE` + `status = 'waiting'`), serialized per
--      slot with a transaction-scoped advisory lock
--      (`que:waitlist-slot:<company>|<service>|<staff>|<epoch>`), and the
--      live-offer check is per SLOT (company/service/staff/scheduled_at),
--      not per freed booking — two cancelled bookings for one slot can no
--      longer yield two live offers. A plain INSERT for the reminder row
--      (no ON CONFLICT) means a key collision aborts the whole offer
--      instead of silently dropping the notification.
--   3. Waitlist `status` CHECK (F11) — drops the dead `'expired'` value.
--      No code ever wrote it (expiry returns entries to `waiting`, keeping
--      queue position); keeping it in the CHECK misstates the state model.
--
-- Outbox / run ledger / alerting (F13) are explicitly NOT built here —
-- that is post-Core hardening, decided by the coordinator. The pieces
-- above close the deterministic silent losses without it.
--
-- The availability-authority migration (20261125040000) is files-only and
-- unapplied on staging; nothing here depends on it.

-- 1. Persistent released-slot record ---------------------------------------

CREATE TABLE IF NOT EXISTS public.released_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now(),
  -- Snapshot of the booking's cancel_reason at capture time. The sweep
  -- release sets 'Confirmation deadline passed' (release_unconfirmed_
  -- booking's default); the F9 reconciliation scan uses it to tell a
  -- system release (which owes the customer a release_notice) apart
  -- from an operator/customer cancellation (which notifies separately).
  cancel_reason text,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'offered', 'filled', 'closed')),
  offered_waitlist_entry_id uuid REFERENCES public.waitlist(id) ON DELETE SET NULL,
  offered_at timestamptz,
  resolution text CHECK (
    resolution IS NULL OR resolution IN ('filled', 'rebooked', 'stale', 'no_waiter', 'superseded')
  ),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS released_slots_offer_scan_idx
  ON public.released_slots (status, scheduled_at)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS released_slots_recent_idx
  ON public.released_slots (released_at DESC);
CREATE INDEX IF NOT EXISTS released_slots_company_idx
  ON public.released_slots (company_id, status, scheduled_at);

ALTER TABLE public.released_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.released_slots FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.released_slots TO service_role;

DROP TRIGGER IF EXISTS released_slots_touch ON public.released_slots;
CREATE TRIGGER released_slots_touch
  BEFORE UPDATE ON public.released_slots
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Capture every cancellation as a released slot, at cancellation time.
-- Staff-less / event bookings (no staff row) and past slots are not
-- recorded: the sweep can only offer a staffed future slot to a waiter.
CREATE OR REPLACE FUNCTION public.capture_released_slot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cancelled'::public.booking_status
    AND OLD.status IS DISTINCT FROM 'cancelled'::public.booking_status
    AND NEW.service_id IS NOT NULL
    AND NEW.staff_id IS NOT NULL
    AND NEW.scheduled_at > now()
  THEN
    INSERT INTO public.released_slots
      (company_id, booking_id, service_id, staff_id, scheduled_at, cancel_reason)
    VALUES
      (NEW.company_id, NEW.id, NEW.service_id, NEW.staff_id, NEW.scheduled_at, NEW.cancel_reason)
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_capture_released_slot ON public.bookings;
CREATE TRIGGER bookings_capture_released_slot
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.capture_released_slot();

-- Backfill: slots freed before this migration (including while the sweep
-- was down, and slots with no waiter yet) become offerable. Past slots
-- are excluded — they can never be offered.
INSERT INTO public.released_slots
  (company_id, booking_id, service_id, staff_id, scheduled_at, released_at, cancel_reason)
SELECT company_id, id, service_id, staff_id, scheduled_at,
  COALESCE(updated_at, now()), cancel_reason
FROM public.bookings
WHERE status = 'cancelled'
  AND service_id IS NOT NULL
  AND staff_id IS NOT NULL
  AND scheduled_at > now()
ON CONFLICT (booking_id) DO NOTHING;

-- 2. Atomic offer claim -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.offer_waitlist_slot(
  _entry_id uuid,
  _booking_id uuid,
  _company_id uuid,
  _channel text,
  _recipient_phone text,
  _recipient_email text,
  _provider text,
  _idempotency_key text,
  _payload jsonb,
  _expires_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e record;
  b record;
  slot_epoch bigint;
BEGIN
  -- The claim: the entry must still be waiting. FOR UPDATE serializes
  -- concurrent claims on the same entry; a loser sees offered=false.
  SELECT w.id, w.company_id, w.service_id, w.staff_id,
         w.status, w.preferred_from, w.preferred_to
  INTO e
  FROM public.waitlist w
  WHERE w.id = _entry_id
  FOR UPDATE;

  IF e.id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'entry_not_found');
  END IF;
  IF e.company_id <> _company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'company_mismatch');
  END IF;
  IF e.status <> 'waiting' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_waiting');
  END IF;

  SELECT bk.id, bk.company_id, bk.service_id, bk.staff_id,
         bk.scheduled_at, bk.status
  INTO b
  FROM public.bookings bk
  WHERE bk.id = _booking_id
  FOR SHARE;

  IF b.id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'booking_not_found');
  END IF;
  IF b.company_id <> _company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'company_mismatch');
  END IF;
  IF b.status <> 'cancelled' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'booking_not_cancelled');
  END IF;

  -- The entry must match the freed slot (service, staff, preferred window).
  IF e.service_id <> b.service_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'service_mismatch');
  END IF;
  IF e.staff_id IS NOT NULL AND b.staff_id IS NOT NULL AND e.staff_id <> b.staff_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'staff_mismatch');
  END IF;
  IF e.preferred_from IS NOT NULL AND b.scheduled_at < e.preferred_from THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'outside_window');
  END IF;
  IF e.preferred_to IS NOT NULL AND b.scheduled_at > e.preferred_to THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'outside_window');
  END IF;

  -- Serialize offers for one slot: two concurrent offers for the same
  -- service/staff/instant (even from two different freed bookings) run
  -- one after the other, so the live-offer check below cannot race.
  slot_epoch := extract(epoch FROM b.scheduled_at)::bigint;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:waitlist-slot:' || _company_id::text || '|' || b.service_id::text
      || '|' || b.staff_id::text || '|' || slot_epoch::text, 0
  ));

  -- Live-offer check per SLOT, not per freed booking: any live offer for
  -- the same company/service/staff/instant blocks a second one.
  IF EXISTS (
    SELECT 1
    FROM public.waitlist w
    JOIN public.bookings ob ON ob.id = w.offered_booking_id
    WHERE w.status = 'notified'
      AND w.offer_expires_at > now()
      AND ob.company_id = _company_id
      AND ob.service_id = b.service_id
      AND ob.staff_id = b.staff_id
      AND ob.scheduled_at = b.scheduled_at
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_already_offered');
  END IF;

  -- The slot must still be free at the exact instant: a direct rebooking
  -- after the sweep's slot check must not leave a doomed offer behind.
  -- (Full capacity is still enforced by admission at accept time.)
  IF EXISTS (
    SELECT 1
    FROM public.bookings live
    WHERE live.company_id = _company_id
      AND live.service_id = b.service_id
      AND live.staff_id = b.staff_id
      AND live.scheduled_at = b.scheduled_at
      AND live.status NOT IN ('cancelled', 'no_show')
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_taken');
  END IF;

  -- One transaction: flip the entry AND queue its notification. A plain
  -- INSERT (no ON CONFLICT) means an idempotency-key collision aborts
  -- the whole offer — the entry stays `waiting` and the sweep retries
  -- next pass — instead of leaving a live-but-silent offer behind.
  UPDATE public.waitlist
  SET status = 'notified',
      notified_at = now(),
      offer_expires_at = _expires_at,
      offered_booking_id = _booking_id
  WHERE id = _entry_id;

  INSERT INTO public.reminders (
    company_id, booking_id, recipient_role,
    recipient_phone_e164, recipient_email, recipient_staff_id,
    channel, wave_key, scheduled_at, status, error, provider,
    idempotency_key, payload
  ) VALUES (
    _company_id, _booking_id, 'customer',
    NULLIF(_recipient_phone, ''), NULLIF(_recipient_email, ''), NULL,
    _channel, 'waitlist_offer', now(), 'pending', NULL, COALESCE(_provider, 'none'),
    _idempotency_key, COALESCE(_payload, '{}'::jsonb)
  );

  UPDATE public.released_slots
  SET status = 'offered',
      offered_waitlist_entry_id = _entry_id,
      offered_at = now()
  WHERE booking_id = _booking_id AND status = 'open';

  RETURN jsonb_build_object('offered', true, 'reason', NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.offer_waitlist_slot(uuid, uuid, uuid, text, text, text, text, text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offer_waitlist_slot(uuid, uuid, uuid, text, text, text, text, text, jsonb, timestamptz) TO service_role;

-- 3. Drop the dead waitlist status value ------------------------------------
-- 'expired' was never written by any code: expiry returns entries to
-- 'waiting' (keeping queue position). Remove it from the CHECK so the
-- constraint states the real state model.
ALTER TABLE public.waitlist DROP CONSTRAINT IF EXISTS waitlist_status_check;
ALTER TABLE public.waitlist ADD CONSTRAINT waitlist_status_check CHECK (
  status IN ('waiting', 'notified', 'booked', 'cancelled')
);
