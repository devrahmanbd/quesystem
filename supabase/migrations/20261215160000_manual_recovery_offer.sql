-- 20261215160000 — Manual recovery / waitlist-offer mutations (Item 1).
--
-- Until now the confirm-release sweep was the only offer path and the
-- Recovery queue was read-only. This migration adds the manual commands
-- behind ONE protected definer boundary per command (WS12 rule):
-- authorization, derivation, and computation all happen inside the RPC;
-- the caller supplies only opaque ids (released-slot booking id and/or
-- waitlist entry id, task id, and an operation id for idempotent replay).
-- Recipient, channel, provider, expiry, idempotency key, and payload are
-- derived in SQL from the tenant's own rows — never caller-supplied — so
-- these functions cannot be used to message an arbitrary address or to
-- probe another tenant. Not-found and not-authorized are deliberately
-- indistinguishable (`not_available`).
--
-- Authority mirrors getRecoveryQueue / resolveBookingOperationsCompanyId:
-- the company owner (companies.owner_id) or a company member explicitly
-- marked owner. Staff, managers, and other tenants are denied inside the
-- RPC, not merely by hiding UI. A live session is also required
-- (current_session_active), matching the server-function middleware.
--
-- Offer semantics are the sweep's, unchanged: the entry flips to
-- `notified` with an expiry of companies.waitlist_hold_minutes (default
-- 15, validated 5..120 exactly as confirm-release-config does), the slot
-- is NOT reserved (accept-time admission stays the atomic boundary), one
-- live offer per slot, and the notification is a `waitlist_offer`
-- reminders row in `pending` — queued, not sent. The notification router
-- records the real outcome on dispatch (suppressed while channels ship
-- OFF, sent only with a provider receipt); nothing here claims delivery.
-- The payload deliberately carries no accept_url / notify_token: dispatch
-- builds the link server-side from the entry at send time, so the bearer
-- token never sits in the member-readable reminders table.
--
-- Audit: recovery_action_events is append-only. Booking lifecycle events
-- are status-transition records (previous/next status + version) and a
-- waitlist offer is not a booking transition, so manual recovery actions
-- get their own ledger instead of a fabricated lifecycle row. Detail
-- carries no contact data and no token.
--
-- Additive only. NOT applied to production by this change.

-- 1. Append-only audit ledger ----------------------------------------------

CREATE TABLE IF NOT EXISTS public.recovery_action_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  operation_id uuid NOT NULL UNIQUE,
  action text NOT NULL CHECK (action IN (
    'waitlist_offer_sent',
    'recovery_task_started',
    'recovery_task_completed',
    'recovery_task_dismissed'
  )),
  followup_task_id uuid REFERENCES public.followup_tasks(id) ON DELETE SET NULL,
  waitlist_entry_id uuid REFERENCES public.waitlist(id) ON DELETE SET NULL,
  released_slot_booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  previous_status text,
  next_status text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recovery_action_events_company_created_idx
  ON public.recovery_action_events (company_id, created_at DESC);

ALTER TABLE public.recovery_action_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recovery_action_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.recovery_action_events TO authenticated;
GRANT SELECT, INSERT ON public.recovery_action_events TO service_role;

DROP POLICY IF EXISTS "recovery action events owner read" ON public.recovery_action_events;
CREATE POLICY "recovery action events owner read"
  ON public.recovery_action_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = recovery_action_events.company_id AND c.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.company_members m
      WHERE m.company_id = recovery_action_events.company_id
        AND m.user_id = auth.uid() AND m.role::text = 'owner'
    )
  );

CREATE OR REPLACE FUNCTION public.recovery_action_events_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'recovery_action_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS recovery_action_events_no_update ON public.recovery_action_events;
CREATE TRIGGER recovery_action_events_no_update
  BEFORE UPDATE OR DELETE ON public.recovery_action_events
  FOR EACH ROW EXECUTE FUNCTION public.recovery_action_events_append_only();

-- 2. Internal helpers (NO client grants — WS12) -----------------------------
-- Arbitrary-parameter helpers must never be executable by anon /
-- authenticated / PUBLIC. They are called only from inside the definer
-- commands below, which run as the function owner.

CREATE OR REPLACE FUNCTION public.recovery_actor_is_owner(_company_id uuid, _actor uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT _actor IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = _company_id AND c.owner_id = _actor
    )
    OR EXISTS (
      SELECT 1 FROM public.company_members m
      WHERE m.company_id = _company_id AND m.user_id = _actor AND m.role::text = 'owner'
    )
  );
$$;

REVOKE ALL ON FUNCTION public.recovery_actor_is_owner(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Replay lookup: returns the recorded outcome for an operation id when the
-- same actor repeats the same action, a conflict marker when the id was
-- used for something else, and NULL when the operation is new.
CREATE OR REPLACE FUNCTION public.recovery_operation_replay(
  _operation_id uuid,
  _actor uuid,
  _action text,
  _task_id uuid,
  _entry_id uuid,
  _booking_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  ev record;
BEGIN
  SELECT * INTO ev FROM public.recovery_action_events WHERE operation_id = _operation_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF ev.actor_id IS DISTINCT FROM _actor
     OR ev.action <> _action
     OR ev.followup_task_id IS DISTINCT FROM _task_id
     OR ev.waitlist_entry_id IS DISTINCT FROM _entry_id
     OR (_booking_id IS NOT NULL AND ev.released_slot_booking_id IS DISTINCT FROM _booking_id)
  THEN
    RETURN jsonb_build_object('replayed', false, 'reason', 'operation_conflict');
  END IF;
  RETURN COALESCE(ev.detail, '{}'::jsonb) || jsonb_build_object('replayed', true);
END;
$$;

REVOKE ALL ON FUNCTION public.recovery_operation_replay(uuid, uuid, text, uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- 3. Manual waitlist offer core (internal) ----------------------------------
-- _booking_id NULL means "oldest matching open released slot for this
-- entry" (the Bookings waitlist disclosure path); otherwise the exact
-- released slot the owner picked on the Recovery board. Lock order matches
-- the sweep (entry row, then slot, then the per-slot advisory lock) so a
-- manual offer and a sweep pass serialize instead of deadlocking.

CREATE OR REPLACE FUNCTION public.manual_waitlist_offer_core(
  _booking_id uuid,
  _entry_id uuid,
  _operation_id uuid,
  _actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  e record;
  slot record;
  bk record;
  co record;
  replay jsonb;
  expires_at timestamptz;
  hold_minutes integer;
  channel text;
  provider text;
  twilio_sid text;
  local_date date;
  slot_epoch bigint;
  reminder_id uuid;
  outcome jsonb;
BEGIN
  IF _actor IS NULL OR _entry_id IS NULL OR _operation_id IS NULL THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:recovery-operation:' || _operation_id::text, 0));

  replay := public.recovery_operation_replay(
    _operation_id, _actor, 'waitlist_offer_sent', NULL, _entry_id, _booking_id);
  IF replay IS NOT NULL THEN
    IF replay ->> 'reason' = 'operation_conflict' THEN
      RETURN jsonb_build_object('offered', false, 'reason', 'operation_conflict');
    END IF;
    RETURN replay;
  END IF;

  SELECT w.* INTO e FROM public.waitlist w WHERE w.id = _entry_id FOR UPDATE;
  IF NOT FOUND OR NOT public.recovery_actor_is_owner(e.company_id, _actor) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  IF e.status <> 'waiting' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_waiting');
  END IF;

  IF _booking_id IS NULL THEN
    SELECT rs.* INTO slot
    FROM public.released_slots rs
    WHERE rs.company_id = e.company_id
      AND rs.service_id = e.service_id
      AND rs.status = 'open'
      AND rs.scheduled_at > now()
      AND (e.staff_id IS NULL OR rs.staff_id = e.staff_id)
      AND (e.preferred_from IS NULL OR rs.scheduled_at >= e.preferred_from)
      AND (e.preferred_to IS NULL OR rs.scheduled_at <= e.preferred_to)
    ORDER BY rs.scheduled_at ASC, rs.released_at ASC
    LIMIT 1;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('offered', false, 'reason', 'no_open_slot');
    END IF;
    _booking_id := slot.booking_id;
  END IF;

  SELECT rs.* INTO slot
  FROM public.released_slots rs
  WHERE rs.booking_id = _booking_id
  FOR UPDATE;
  IF NOT FOUND OR slot.company_id <> e.company_id THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  IF slot.status <> 'open' OR slot.scheduled_at <= now() THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_not_open');
  END IF;
  IF slot.service_id <> e.service_id
     OR (e.staff_id IS NOT NULL AND slot.staff_id <> e.staff_id)
     OR (e.preferred_from IS NOT NULL AND slot.scheduled_at < e.preferred_from)
     OR (e.preferred_to IS NOT NULL AND slot.scheduled_at > e.preferred_to)
  THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'entry_does_not_match_slot');
  END IF;

  SELECT b.id, b.company_id, b.status INTO bk
  FROM public.bookings b WHERE b.id = _booking_id FOR SHARE;
  IF NOT FOUND OR bk.company_id <> e.company_id OR bk.status <> 'cancelled' THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_not_open');
  END IF;

  slot_epoch := extract(epoch FROM slot.scheduled_at)::bigint;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:waitlist-slot:' || e.company_id::text || '|' || slot.service_id::text
      || '|' || slot.staff_id::text || '|' || slot_epoch::text, 0));

  -- One live offer per slot, exactly as the sweep's atomic claim.
  IF EXISTS (
    SELECT 1
    FROM public.waitlist w
    JOIN public.bookings ob ON ob.id = w.offered_booking_id
    WHERE w.status = 'notified'
      AND w.offer_expires_at > now()
      AND ob.company_id = e.company_id
      AND ob.service_id = slot.service_id
      AND ob.staff_id = slot.staff_id
      AND ob.scheduled_at = slot.scheduled_at
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_already_offered');
  END IF;

  SELECT c.id, c.timezone, c.notify_sms_enabled, c.reminder_sms_enabled,
         c.notify_email_enabled, c.waitlist_hold_minutes
  INTO co
  FROM public.companies c WHERE c.id = e.company_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;

  -- The slot must still be genuinely free: the same authoritative
  -- evaluator the sweep's slotIsFree probe uses, called inside this
  -- definer boundary with derived parameters only.
  BEGIN
    local_date := (slot.scheduled_at AT TIME ZONE COALESCE(co.timezone, 'UTC'))::date;
  EXCEPTION WHEN OTHERS THEN
    local_date := (slot.scheduled_at AT TIME ZONE 'UTC')::date;
  END;
  IF NOT EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative(
      e.company_id, slot.service_id, slot.staff_id, local_date,
      GREATEST(COALESCE(e.party_size, 1), 1))
    WHERE start_at = slot.scheduled_at
  ) THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'slot_unavailable');
  END IF;

  hold_minutes := CASE
    WHEN co.waitlist_hold_minutes BETWEEN 5 AND 120 THEN co.waitlist_hold_minutes
    ELSE 15
  END;
  expires_at := now() + make_interval(mins => hold_minutes);

  -- Channel derivation mirrors pickChannel in confirm-release.server.ts:
  -- SMS only with a configured Twilio gateway, company SMS switches on,
  -- and a phone; else email when enabled; else in-app record only.
  SELECT cs.twilio_account_sid INTO twilio_sid
  FROM public.company_secrets cs WHERE cs.company_id = e.company_id;
  IF COALESCE(co.notify_sms_enabled, false)
     AND COALESCE(co.reminder_sms_enabled, false)
     AND NULLIF(btrim(COALESCE(twilio_sid, '')), '') IS NOT NULL
     AND NULLIF(btrim(COALESCE(e.customer_phone, '')), '') IS NOT NULL
  THEN
    channel := 'sms';
    provider := 'twilio';
  ELSIF COALESCE(co.notify_email_enabled, false)
     AND NULLIF(btrim(COALESCE(e.customer_email, '')), '') IS NOT NULL
  THEN
    channel := 'email';
    provider := 'smtp';
  ELSE
    channel := 'in_app';
    provider := 'que';
  END IF;

  IF e.notify_token IS NULL OR btrim(e.notify_token) = '' THEN
    UPDATE public.waitlist
    SET notify_token = replace(gen_random_uuid()::text, '-', '')
    WHERE id = e.id;
  END IF;

  UPDATE public.waitlist
  SET status = 'notified',
      notified_at = now(),
      offer_expires_at = expires_at,
      offered_booking_id = _booking_id
  WHERE id = e.id;

  -- Queued, never claimed sent. Plain INSERT: an idempotency collision
  -- aborts the whole offer instead of leaving a live-but-silent offer.
  INSERT INTO public.reminders (
    company_id, booking_id, recipient_role,
    recipient_phone_e164, recipient_email, recipient_staff_id,
    channel, wave_key, scheduled_at, status, error, provider,
    idempotency_key, payload
  ) VALUES (
    e.company_id, _booking_id, 'customer',
    NULLIF(e.customer_phone, ''), NULLIF(e.customer_email, ''), NULL,
    channel, 'waitlist_offer', now(), 'pending', NULL, provider,
    _booking_id::text || '|customer|' || channel || '|waitlist_offer|entry:'
      || e.id::text || ':'
      || to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    jsonb_build_object(
      'customer_name', e.customer_name,
      'waitlist_entry_id', e.id,
      'manual', true
    )
  )
  RETURNING id INTO reminder_id;

  UPDATE public.released_slots
  SET status = 'offered',
      offered_waitlist_entry_id = e.id,
      offered_at = now()
  WHERE booking_id = _booking_id AND status = 'open';

  outcome := jsonb_build_object(
    'offered', true,
    'reason', NULL,
    'entry_id', e.id,
    'booking_id', _booking_id,
    'offer_expires_at', expires_at,
    'channel', channel,
    'notification_status', 'pending',
    'reminder_id', reminder_id,
    'replayed', false
  );

  INSERT INTO public.recovery_action_events (
    company_id, actor_id, operation_id, action,
    waitlist_entry_id, released_slot_booking_id,
    previous_status, next_status, detail
  ) VALUES (
    e.company_id, _actor, _operation_id, 'waitlist_offer_sent',
    e.id, _booking_id, 'waiting', 'notified', outcome
  );

  RETURN outcome;
END;
$$;

REVOKE ALL ON FUNCTION public.manual_waitlist_offer_core(uuid, uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Protected commands (authenticated only; authority re-checked inside) -----

CREATE OR REPLACE FUNCTION public.offer_released_slot_to_waitlist_for_operator(
  _booking_id uuid,
  _waitlist_entry_id uuid,
  _operation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.current_session_active() THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  RETURN public.manual_waitlist_offer_core(
    _booking_id, _waitlist_entry_id, _operation_id, auth.uid());
END;
$$;

REVOKE ALL ON FUNCTION public.offer_released_slot_to_waitlist_for_operator(uuid, uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_released_slot_to_waitlist_for_operator(uuid, uuid, uuid)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.offer_waitlist_entry_to_next_slot_for_operator(
  _waitlist_entry_id uuid,
  _operation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.current_session_active() THEN
    RETURN jsonb_build_object('offered', false, 'reason', 'not_available');
  END IF;
  RETURN public.manual_waitlist_offer_core(
    NULL, _waitlist_entry_id, _operation_id, auth.uid());
END;
$$;

REVOKE ALL ON FUNCTION public.offer_waitlist_entry_to_next_slot_for_operator(uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_waitlist_entry_to_next_slot_for_operator(uuid, uuid)
  TO authenticated, service_role;

-- 4. Manual recovery-task transitions ---------------------------------------
-- open -> in_progress (start), open|in_progress -> closed (complete),
-- open|in_progress -> cancelled (dismiss). Task-only: never touches the
-- booking lifecycle and sends no communication.

CREATE OR REPLACE FUNCTION public.transition_recovery_task_for_operator(
  _task_id uuid,
  _action text,
  _operation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
  t record;
  replay jsonb;
  next_status text;
  event_action text;
  outcome jsonb;
BEGIN
  IF actor IS NULL OR NOT public.current_session_active()
     OR _task_id IS NULL OR _operation_id IS NULL
     OR _action NOT IN ('start', 'complete', 'dismiss')
  THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_available');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:recovery-operation:' || _operation_id::text, 0));

  event_action := CASE _action
    WHEN 'start' THEN 'recovery_task_started'
    WHEN 'complete' THEN 'recovery_task_completed'
    ELSE 'recovery_task_dismissed'
  END;

  replay := public.recovery_operation_replay(
    _operation_id, actor, event_action, _task_id, NULL, NULL);
  IF replay IS NOT NULL THEN
    IF replay ->> 'reason' = 'operation_conflict' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'operation_conflict');
    END IF;
    RETURN replay;
  END IF;

  SELECT ft.* INTO t FROM public.followup_tasks ft WHERE ft.id = _task_id FOR UPDATE;
  IF NOT FOUND OR NOT public.recovery_actor_is_owner(t.company_id, actor) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_available');
  END IF;

  next_status := CASE _action
    WHEN 'start' THEN 'in_progress'
    WHEN 'complete' THEN 'closed'
    ELSE 'cancelled'
  END;

  IF (_action = 'start' AND t.status <> 'open')
     OR (_action IN ('complete', 'dismiss') AND t.status NOT IN ('open', 'in_progress'))
  THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_transition',
      'status', t.status);
  END IF;

  UPDATE public.followup_tasks
  SET status = next_status,
      closed_at = CASE WHEN next_status = 'closed' THEN now() ELSE closed_at END,
      updated_at = now()
  WHERE id = t.id;

  outcome := jsonb_build_object(
    'ok', true,
    'reason', NULL,
    'task_id', t.id,
    'previous_status', t.status,
    'status', next_status,
    'replayed', false
  );

  INSERT INTO public.recovery_action_events (
    company_id, actor_id, operation_id, action, followup_task_id,
    previous_status, next_status, detail
  ) VALUES (
    t.company_id, actor, _operation_id, event_action, t.id,
    t.status, next_status, outcome
  );

  RETURN outcome;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_recovery_task_for_operator(uuid, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_recovery_task_for_operator(uuid, text, uuid)
  TO authenticated, service_role;

-- 5. Released-slot board read (owner-derived, no parameters) ----------------
-- Open and offered future slots for companies the caller owns, with the
-- recorded notification state for offered slots. No contact data, no
-- token: entry identity is the waitlist row id + customer name the owner
-- already sees in the six-field waitlist projection.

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
      WHERE w.company_id = rs.company_id
        AND w.service_id = rs.service_id
        AND w.status = 'waiting'
        AND (w.staff_id IS NULL OR w.staff_id = rs.staff_id)
        AND (w.preferred_from IS NULL OR rs.scheduled_at >= w.preferred_from)
        AND (w.preferred_to IS NULL OR rs.scheduled_at <= w.preferred_to)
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

NOTIFY pgrst, 'reload schema';
