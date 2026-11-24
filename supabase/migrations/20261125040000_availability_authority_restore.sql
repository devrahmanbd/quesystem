-- Availability authority restore (2026-11-25).
--
-- Restores the P3 evaluator as the single admission boundary after Phase 22
-- (20261120010000) re-created create_public_booking_serialized WITHOUT the
-- final is_booking_slot_available_authoritative() call, silently dropping
-- staff-hours, override, busy-block, and single-mode enforcement from
-- admission. This migration re-creates, in dependency order:
--   * staff_calendar_busy_overlap() — NEW internal helper: the busy-block
--     rule (iCal/CalDAV feeds + Google/Microsoft provider blocks) in one
--     place, called by both the event and the standard evaluator branches.
--   * is_booking_slot_available_authoritative() — new optional 6th argument
--     _exclude_booking_id (NULL = admission; set = reschedule, so a booking
--     being moved does not count against itself in overlap/caps). Adds the
--     single-mode assigned_staff_ids check, the company business-hours outer
--     bound, and the decided events rule (below).
--   * availability_slots_authoritative() — SUPERSEDES 20261125010000 (which
--     re-created only this function with the single-mode check, file-only and
--     unapplied on live DBs). That file is left untouched in the chain; this
--     migration re-applies its single-mode rule plus slot dedupe, so the
--     final state is correct whether or not 20261125010000 was ever applied.
--     No second evaluator or slot generator is introduced.
--   * create_public_booking_serialized() — same 14-arg signature as Phase 22
--     (idempotency + confirm deadline preserved); the duplicated
--     holiday/time-off/overlap/caps blocks are REMOVED and replaced by the
--     single final evaluator call, so discovery and admission cannot drift
--     again. Plan quota stays here (billing gate, not availability).
--   * reschedule_booking_by_management_token() — calls the evaluator with
--     _exclude_booking_id = the booking being moved, instead of only the
--     overlap check; takes the same advisory slot lock as admission and
--     locks the booking row, so concurrent moves serialize.
--
-- PRECEDENCE inside the evaluator (first refusal wins; all return false):
--   1 inputs valid -> 2 company published/not suspended -> 3 service active
--   + party-size/capacity gates -> 4 every staff id belongs to the company
--   -> 5 single-mode: assignment_mode='single' with a non-empty
--   assigned_staff_ids admits only listed staff (empty list = any staff)
--   -> 6 holiday on the company-local date (hard block, beats everything
--   below) -> 7 business hours, when the company defines them for that
--   weekday: the occupied window must lie inside [start, end]; a company
--   with NO business-hours row for the weekday is unconstrained (existing
--   companies keep current behaviour until they set hours) -> 8 EVENTS:
--   holiday (step 6) + staff time off + external busy blocks + capacity
--   at the fixed start + daily/weekly caps. Events do NOT check staff
--   base hours/overrides or notice/window: an event is a fixed occurrence,
--   not a staff-hour booking. (Product consequence: an event on a holiday,
--   during staff time off, or over a busy block is no longer offered and
--   cannot be booked by direct RPC; an event stays bookable regardless of
--   staff-hours rows.) -> 9 notice/window (non-events) -> 10 per staff:
--   override replaces base hours for that date; otherwise the occupied
--   window must fit inside ONE base-hours row -> 11 time off overlaps the
--   occupied (buffered) window -> 12 busy blocks overlap the occupied
--   window -> 13 overlap/capacity (collective: any overlap on any team
--   member blocks; otherwise party-sum on target_staff[1]) -> 14 daily /
--   weekly caps on the company-local date / Monday week.
--
-- STALENESS RULE (busy data): a busy block only blocks while its source is
-- fresh. Provider blocks (staff_calendar_busy_blocks) count only when
-- synced_at is within 7 days. Feed blocks (external_calendar_feeds) count
-- only when last_sync_at is within 7 days, or when last_sync_at IS NULL
-- (unknown age fails closed — seeds and pre-sync feeds keep blocking).
-- A MALFORMED feed (non-array busy_blocks, or a block without ISO string
-- start/end) fails closed for its own staff regardless of age. The check is
-- scoped to the target staff set, not the whole company: one staff member's
-- broken feed never blocks another staff member's slots. There is NO
-- scheduled sync in this migration: sync is a manual owner action (Google /
-- Microsoft / iCal / CalDAV sync server fns); a scheduled re-sync needs an
-- owner-approved timer/worker and is recorded as deferred, not faked here.
--
-- DST: slot candidates are local timestamps that must round-trip through
-- AT TIME ZONE; a nonexistent spring-forward local time is skipped, and an
-- ambiguous fall-back local time resolves to its FIRST occurrence through
-- PostgreSQL's timezone rule (the second occurrence is not offered — a
-- known limitation, see the .local.sql fall-back case; making it bookable
-- is a slot-generator change and a product decision, not taken here).
--
-- Also in this migration (hardening, one pass):
--   * company_business_hours table + owner CRUD RLS (company-level weekly
--     template; NOT per-location — multi-location wiring stays PARKED).
--   * staff_calendar_busy_blocks table (Google/Microsoft busy import
--     target) + members-only RLS.
--   * companies.timezone validated against pg_timezone_names (BEFORE
--     INSERT OR UPDATE OF timezone): an invalid zone used to break every
--     AT TIME ZONE in the evaluator for the whole company.
--   * company_schedule_versions bumped on companies timezone / published /
--     suspended changes, on company_business_hours changes, and on
--     staff_calendar_busy_blocks changes (previously only availability /
--     time-off / override / holiday / feed / service changes bumped it).
--   * Slot dedupe: overlapping staff_availability rows no longer emit
--     duplicate start_at values from availability_slots_authoritative.
--
-- NOT built here (deferred, see the evidence file): multi-location
-- evaluator wiring (PARKED), rooms/resources, staff deactivation /
-- overnight windows, advisory-lock key change (unproven hypothesis),
-- collective-vs-capacity semantics (documented known behaviour).

-- ─── 1. Company business hours (weekly template, outer bound) ───────────────

CREATE TABLE IF NOT EXISTS public.company_business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  UNIQUE (company_id, weekday)
);

ALTER TABLE public.company_business_hours ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Business hours readable for published companies"
  ON public.company_business_hours FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = company_business_hours.company_id AND c.is_published)
    OR public.is_company_member(company_id, auth.uid())
  );

CREATE POLICY "Members can insert business hours"
  ON public.company_business_hours FOR INSERT
  TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can update business hours"
  ON public.company_business_hours FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can delete business hours"
  ON public.company_business_hours FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

GRANT SELECT ON public.company_business_hours TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_business_hours TO authenticated;
GRANT ALL ON public.company_business_hours TO service_role;

CREATE TRIGGER company_business_hours_touch
BEFORE UPDATE ON public.company_business_hours
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ─── 2. Provider busy blocks (Google / Microsoft calendar import) ──────────
-- One row per provider event instance. syncGoogleCalendarNow /
-- syncMicrosoftCalendarNow replace a staff member's rows for their provider
-- on each manual sync; synced_at bounds how long a row is trusted (7 days).

CREATE TABLE IF NOT EXISTS public.staff_calendar_busy_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google', 'microsoft')),
  source_event_id text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  title text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  UNIQUE (company_id, staff_id, provider, source_event_id)
);

CREATE INDEX IF NOT EXISTS staff_calendar_busy_blocks_staff_idx
  ON public.staff_calendar_busy_blocks (company_id, staff_id, starts_at);

ALTER TABLE public.staff_calendar_busy_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Busy blocks: members read"
  ON public.staff_calendar_busy_blocks FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Busy blocks: members write"
  ON public.staff_calendar_busy_blocks FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Busy blocks: members update"
  ON public.staff_calendar_busy_blocks FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Busy blocks: members delete"
  ON public.staff_calendar_busy_blocks FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_calendar_busy_blocks TO authenticated;
GRANT ALL ON public.staff_calendar_busy_blocks TO service_role;

-- ─── 3. Schedule-version bumps for the new inputs + company changes ─────────

DROP TRIGGER IF EXISTS p3_company_business_hours_schedule_version ON public.company_business_hours;
CREATE TRIGGER p3_company_business_hours_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.company_business_hours
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

DROP TRIGGER IF EXISTS p3_provider_busy_blocks_schedule_version ON public.staff_calendar_busy_blocks;
CREATE TRIGGER p3_provider_busy_blocks_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.staff_calendar_busy_blocks
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_staff_row();

CREATE OR REPLACE FUNCTION public.bump_company_schedule_version_from_self_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.bump_company_schedule_version(COALESCE(NEW.id, OLD.id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS p3_company_schedule_version ON public.companies;
CREATE TRIGGER p3_company_schedule_version
AFTER UPDATE OF timezone, is_published, is_suspended ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_self_row();

-- ─── 4. companies.timezone must be a real IANA zone ─────────────────────────
-- Without this, one bad row breaks every AT TIME ZONE in the evaluator for
-- the whole company (SQL raises; TS falls back to UTC). Existing rows are
-- untouched until their timezone is written; inserts/updates are checked
-- against pg_timezone_names, the same zone list PostgreSQL itself uses.

CREATE OR REPLACE FUNCTION public.validate_company_timezone()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.timezone IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone
  ) THEN
    RAISE EXCEPTION 'Invalid IANA timezone: %', NEW.timezone USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS companies_timezone_valid ON public.companies;
CREATE TRIGGER companies_timezone_valid
BEFORE INSERT OR UPDATE OF timezone ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.validate_company_timezone();

-- ─── 5. Busy-block rule, in one place ────────────────────────────────────────
-- Internal helper for the evaluator (not a second authority): true when any
-- target staff member is busy in [window_start, window_end). Feed blocks
-- are trusted only while the feed's last sync is fresh (7 days) or of
-- unknown age (last_sync_at NULL fails closed); provider blocks only while
-- synced_at is fresh (7 days). A malformed feed fails closed for its own
-- staff regardless of age. Scoped to the target staff set: one staff
-- member's broken feed never blocks another staff member.

CREATE OR REPLACE FUNCTION public.staff_calendar_busy_overlap(
  _company_id uuid,
  _staff_ids uuid[],
  _window_start timestamptz,
  _window_end timestamptz
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- A malformed stored busy block fails closed rather than silently creating
  -- a slot. Event titles and feed metadata are never selected or returned.
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(_staff_ids)
      AND jsonb_typeof(COALESCE(f.busy_blocks, '[]'::jsonb)) <> 'array'
  ) THEN
    RETURN true;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.busy_blocks, '[]'::jsonb)) AS block(value)
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(_staff_ids)
      AND (
        jsonb_typeof(block.value->'start') <> 'string'
        OR jsonb_typeof(block.value->'end') <> 'string'
        OR (block.value->>'start') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}'
        OR (block.value->>'end') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}'
      )
  ) THEN
    RETURN true;
  END IF;
  -- Fresh feed blocks only: a feed whose sync is older than 7 days no
  -- longer blocks (its meetings have likely moved); a feed that never
  -- recorded a sync time keeps blocking (unknown age fails closed).
  IF EXISTS (
    SELECT 1
    FROM public.external_calendar_feeds f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.busy_blocks, '[]'::jsonb)) AS block(value)
    WHERE f.company_id = _company_id
      AND f.staff_id = ANY(_staff_ids)
      AND (f.last_sync_at IS NULL OR f.last_sync_at >= now() - interval '7 days')
      AND (block.value->>'start')::timestamptz < _window_end
      AND (block.value->>'end')::timestamptz > _window_start
  ) THEN
    RETURN true;
  END IF;
  -- Provider blocks (Google/Microsoft import): fresh rows only.
  IF EXISTS (
    SELECT 1
    FROM public.staff_calendar_busy_blocks b
    WHERE b.company_id = _company_id
      AND b.staff_id = ANY(_staff_ids)
      AND b.synced_at >= now() - interval '7 days'
      AND b.starts_at < _window_end
      AND b.ends_at > _window_start
  ) THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.staff_calendar_busy_overlap(uuid, uuid[], timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_calendar_busy_overlap(uuid, uuid[], timestamptz, timestamptz) TO anon, authenticated, service_role;

-- ─── 6. The evaluator, restored as the single authority ─────────────────────
-- Signature change (new optional _exclude_booking_id) requires DROP first;
-- CREATE OR REPLACE cannot change an argument list. Callers passing five
-- arguments keep working through the default.

DROP FUNCTION IF EXISTS public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer);

CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_ids uuid[],
  _slot_start timestamptz,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  target_staff uuid[];
  target_count integer;
  scheduled_local_date date;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  staff_id_item uuid;
  override_row record;
  overlap_party integer;
  daily_count integer;
  weekly_count integer;
BEGIN
  IF _party_size IS NULL OR _party_size < 1 OR _slot_start IS NULL THEN
    RETURN false;
  END IF;

  SELECT id, timezone, is_published, COALESCE(is_suspended, false) AS is_suspended
  INTO c
  FROM public.companies
  WHERE id = _company_id;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RETURN false;
  END IF;

  SELECT id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min,
         GREATEST(COALESCE(capacity, 1), 1) AS capacity,
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes,
         COALESCE(booking_window_days, 60) AS booking_window_days,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(allow_group, false) AS allow_group, COALESCE(max_party_size, 1) AS max_party_size,
         assignment_mode, assigned_staff_ids,
         COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
         COALESCE(weekly_booking_cap, 0) AS weekly_booking_cap
  INTO s
  FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR _party_size > s.capacity OR _party_size > s.max_party_size
     OR (NOT s.allow_group AND _party_size <> 1) THEN
    RETURN false;
  END IF;

  target_staff := ARRAY(
    SELECT DISTINCT value
    FROM unnest(COALESCE(_staff_ids, ARRAY[]::uuid[])) AS value
    WHERE value IS NOT NULL
  );
  IF cardinality(target_staff) = 0 THEN
    RETURN false;
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RETURN false;
  END IF;

  -- Single-mode: the service's assigned_staff_ids means "only these staff".
  -- An empty list means any staff of the company; round-robin / collective
  -- resolve their team through the booking path, not this check.
  IF s.assignment_mode = 'single'
     AND s.assigned_staff_ids IS NOT NULL
     AND cardinality(s.assigned_staff_ids) > 0
     AND NOT (target_staff <@ s.assigned_staff_ids) THEN
    RETURN false;
  END IF;

  scheduled_local_date := (_slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date;
  IF s.is_event THEN
    slot_end := COALESCE(s.event_end_at, _slot_start + make_interval(mins => s.duration_minutes));
    -- A fixed occurrence is not stretched by buffers.
    occupied_start := _slot_start;
    occupied_end := slot_end;
  ELSE
    slot_end := _slot_start + make_interval(mins => s.duration_minutes);
    occupied_start := _slot_start - make_interval(mins => s.buffer_before_min);
    occupied_end := slot_end + make_interval(mins => s.buffer_after_min);
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.company_holidays h
    WHERE h.company_id = _company_id AND h.holiday_date = scheduled_local_date
  ) THEN
    RETURN false;
  END IF;

  -- Business hours are an OUTER BOUND on the occupied window, applied after
  -- the holiday check. A company with no business-hours row for this weekday
  -- is unconstrained (existing companies keep current behaviour until they
  -- set hours). Events skip this: a fixed occurrence is not a staff-hour
  -- booking (see the event branch below).
  IF NOT s.is_event AND EXISTS (
    SELECT 1 FROM public.company_business_hours bh
    WHERE bh.company_id = _company_id
      AND bh.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.company_business_hours bh
      WHERE bh.company_id = _company_id
        AND bh.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
        AND occupied_start >= ((scheduled_local_date + bh.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
        AND occupied_end <= ((scheduled_local_date + bh.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
    ) THEN
      RETURN false;
    END IF;
  END IF;

  IF s.is_event THEN
    IF s.event_start_at IS NULL OR _slot_start <> s.event_start_at THEN
      RETURN false;
    END IF;
    -- Events respect the hard closures (holiday above, time off and busy
    -- here, on the raw event window) plus capacity and caps. They do not
    -- respect staff base hours/overrides or notice/window.
    IF EXISTS (
      SELECT 1 FROM public.staff_time_off t
      WHERE t.staff_id = ANY(target_staff)
        AND t.starts_at < occupied_end
        AND t.ends_at > occupied_start
    ) THEN
      RETURN false;
    END IF;
    IF public.staff_calendar_busy_overlap(_company_id, target_staff, occupied_start, occupied_end) THEN
      RETURN false;
    END IF;
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0) INTO overlap_party
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND b.scheduled_at = _slot_start
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
    IF overlap_party + _party_size > s.capacity THEN
      RETURN false;
    END IF;
    IF s.daily_booking_cap > 0 THEN
      SELECT count(*) INTO daily_count
      FROM public.bookings b
      WHERE b.service_id = _service_id
        AND b.status NOT IN ('cancelled', 'no_show')
        AND (b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = scheduled_local_date
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
      IF daily_count >= s.daily_booking_cap THEN
        RETURN false;
      END IF;
    END IF;
    IF s.weekly_booking_cap > 0 THEN
      SELECT count(*) INTO weekly_count
      FROM public.bookings b
      WHERE b.service_id = _service_id
        AND b.status NOT IN ('cancelled', 'no_show')
        AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
            = date_trunc('week', _slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'))
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
      IF weekly_count >= s.weekly_booking_cap THEN
        RETURN false;
      END IF;
    END IF;
    RETURN true;
  END IF;

  IF _slot_start < now() + make_interval(mins => s.min_notice_minutes)
     OR _slot_start > now() + make_interval(days => s.booking_window_days) THEN
    RETURN false;
  END IF;

  FOREACH staff_id_item IN ARRAY target_staff LOOP
    SELECT o.is_closed, o.start_time, o.end_time
    INTO override_row
    FROM public.staff_hour_overrides o
    WHERE o.company_id = _company_id
      AND o.staff_id = staff_id_item
      AND o.override_date = scheduled_local_date;

    IF FOUND THEN
      IF override_row.is_closed OR override_row.start_time IS NULL OR override_row.end_time IS NULL
         OR occupied_start < ((scheduled_local_date + override_row.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
         OR occupied_end > ((scheduled_local_date + override_row.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC')) THEN
        RETURN false;
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM public.staff_availability a
      WHERE a.staff_id = staff_id_item
        AND a.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
        AND occupied_start >= ((scheduled_local_date + a.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
        AND occupied_end <= ((scheduled_local_date + a.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
    ) THEN
      RETURN false;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.staff_time_off t
    WHERE t.staff_id = ANY(target_staff)
      AND t.starts_at < occupied_end
      AND t.ends_at > occupied_start
  ) THEN
    RETURN false;
  END IF;

  IF public.staff_calendar_busy_overlap(_company_id, target_staff, occupied_start, occupied_end) THEN
    RETURN false;
  END IF;

  IF s.assignment_mode = 'collective' AND cardinality(target_staff) > 1 THEN
    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
      WHERE b.company_id = _company_id
        AND b.staff_id = ANY(target_staff)
        AND b.status NOT IN ('cancelled', 'no_show')
        AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
        AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0))
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
    ) THEN
      RETURN false;
    END IF;
  ELSE
    SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0) INTO overlap_party
    FROM public.bookings b
    LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
    WHERE b.company_id = _company_id
      AND b.staff_id = target_staff[1]
      AND b.status NOT IN ('cancelled', 'no_show')
      AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
      AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0))
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
    IF overlap_party + _party_size > s.capacity THEN
      RETURN false;
    END IF;
  END IF;

  IF s.daily_booking_cap > 0 THEN
    SELECT count(*) INTO daily_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND (b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = scheduled_local_date
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
    IF daily_count >= s.daily_booking_cap THEN
      RETURN false;
    END IF;
  END IF;
  IF s.weekly_booking_cap > 0 THEN
    SELECT count(*) INTO weekly_count
    FROM public.bookings b
    WHERE b.service_id = _service_id
      AND b.status NOT IN ('cancelled', 'no_show')
      AND date_trunc('week', b.scheduled_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))
          = date_trunc('week', _slot_start AT TIME ZONE COALESCE(c.timezone, 'UTC'))
      AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
    IF weekly_count >= s.weekly_booking_cap THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) TO anon, authenticated, service_role;

-- ─── 7. Slot discovery — single-mode rule + dedupe ───────────────────────────
-- Same body as 20261125010000_single_mode_team_enforcement (which this
-- supersedes), plus one change: emitted start_at values are deduped, so
-- overlapping staff_availability rows (possible through direct DB/RLS writes
-- that bypass the TS upsert overlap check) can no longer emit the same slot
-- twice. A DB exclusion constraint against overlapping rows was considered
-- and NOT added: it needs btree_gist + a range type the table does not have,
-- and the TS guard plus this dedupe cover both write paths.

CREATE OR REPLACE FUNCTION public.availability_slots_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1
) RETURNS TABLE (start_at timestamptz, end_at timestamptz, schedule_version integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  override_row record;
  window_row record;
  candidate_local timestamp;
  candidate_start timestamptz;
  candidate_end timestamptz;
  version_value integer;
  emitted timestamptz[] := ARRAY[]::timestamptz[];
BEGIN
  SELECT id, timezone, is_published, COALESCE(is_suspended, false) AS is_suspended
  INTO c FROM public.companies WHERE id = _company_id;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RETURN;
  END IF;

  SELECT id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(assignment_mode, 'single') AS assignment_mode, assigned_staff_ids
  INTO s FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true;
  IF s.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.staff_members sm WHERE sm.id = _staff_id AND sm.company_id = _company_id
  ) THEN
    RETURN;
  END IF;

  -- Single mode means "only these staff". An empty team list means
  -- any staff of the company; round-robin / collective are resolved by
  -- the booking admission path, not by this per-staff slot query.
  IF s.assignment_mode = 'single'
     AND s.assigned_staff_ids IS NOT NULL
     AND cardinality(s.assigned_staff_ids) > 0
     AND NOT (_staff_id = ANY(s.assigned_staff_ids)) THEN
    RETURN;
  END IF;

  SELECT COALESCE((
    SELECT version FROM public.company_schedule_versions WHERE company_id = _company_id
  ), 1) INTO version_value;

  IF s.is_event THEN
    IF s.event_start_at IS NOT NULL
       AND (s.event_start_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = _local_date
       AND public.is_booking_slot_available_authoritative(
         _company_id, _service_id, ARRAY[_staff_id], s.event_start_at, _party_size
       ) THEN
      start_at := s.event_start_at;
      end_at := COALESCE(s.event_end_at, s.event_start_at + make_interval(mins => s.duration_minutes));
      schedule_version := version_value;
      RETURN NEXT;
    END IF;
    RETURN;
  END IF;

  SELECT o.is_closed, o.start_time, o.end_time
  INTO override_row
  FROM public.staff_hour_overrides o
  WHERE o.company_id = _company_id AND o.staff_id = _staff_id AND o.override_date = _local_date;
  IF FOUND AND (override_row.is_closed OR override_row.start_time IS NULL OR override_row.end_time IS NULL) THEN
    RETURN;
  END IF;

  FOR window_row IN
    SELECT override_row.start_time AS start_time, override_row.end_time AS end_time
    WHERE FOUND
    UNION ALL
    SELECT a.start_time, a.end_time
    FROM public.staff_availability a
    WHERE NOT FOUND
      AND a.staff_id = _staff_id
      AND a.weekday = EXTRACT(DOW FROM _local_date)::smallint
  LOOP
    FOR candidate_local IN
      SELECT generate_series(
        _local_date::timestamp + window_row.start_time + make_interval(mins => s.buffer_before_min),
        _local_date::timestamp + window_row.end_time - make_interval(mins => s.duration_minutes + s.buffer_after_min),
        interval '15 minutes'
      )
    LOOP
      candidate_start := candidate_local AT TIME ZONE COALESCE(c.timezone, 'UTC');
      -- Skip a nonexistent local time in a DST spring-forward gap. Ambiguous
      -- fall-back times resolve consistently through PostgreSQL's timezone rule
      -- (first occurrence; the repeated hour's second pass is not offered).
      IF (candidate_start AT TIME ZONE COALESCE(c.timezone, 'UTC')) <> candidate_local THEN
        CONTINUE;
      END IF;
      IF candidate_start = ANY(emitted) THEN
        CONTINUE;
      END IF;
      IF public.is_booking_slot_available_authoritative(
        _company_id, _service_id, ARRAY[_staff_id], candidate_start, _party_size
      ) THEN
        emitted := array_append(emitted, candidate_start);
        start_at := candidate_start;
        end_at := candidate_start + make_interval(mins => s.duration_minutes);
        schedule_version := version_value;
        RETURN NEXT;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer) TO anon, authenticated, service_role;

-- ─── 8. Admission — the evaluator is the final check again ───────────────────
-- Same 14-arg signature and body as 20261120010000 (idempotency replay,
-- advisory locks, plan quota, insert), except the duplicated holiday /
-- time-off / overlap / daily-cap / weekly-cap blocks are REMOVED: the final
-- is_booking_slot_available_authoritative() call below is the single
-- availability decision, exactly as the P3 version had it. Removing the
-- duplicates also fixes the buffer-vs-time-off drift (admission used to test
-- time off against the raw slot while the evaluator tests the buffered
-- window) and the event holiday/time-off duplication. Better error messages
-- for those cases still come from the TypeScript pre-checks in
-- createPublicBooking, which run before this RPC.

DROP FUNCTION IF EXISTS public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz);

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _assigned_staff_ids uuid[],
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb DEFAULT '{}'::jsonb,
  _customer_account_id uuid DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _confirm_deadline timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c record;
  s record;
  plan_limit integer;
  used_count integer;
  booking_id uuid := gen_random_uuid();
  target_staff uuid[];
  target_count integer;
  existing record;
BEGIN
  IF _party_size IS NULL OR _party_size < 1 OR _party_size > 500 THEN
    RAISE EXCEPTION 'Invalid party size.' USING ERRCODE = '22023';
  END IF;
  IF _scheduled_at IS NULL OR _scheduled_at < now() THEN
    RAISE EXCEPTION 'Cannot book in the past.' USING ERRCODE = '22023';
  END IF;
  IF _customer_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customer_accounts ca
    WHERE ca.id = _customer_account_id
      AND ca.company_id = _company_id
      AND ca.user_id = auth.uid()
      AND lower(ca.email) = lower(COALESCE(_customer_email, ''))
  ) THEN
    RAISE EXCEPTION 'Invalid customer account.' USING ERRCODE = '42501';
  END IF;

  -- A company/month lock serializes plan quota admission across all staff.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(_scheduled_at, 'YYYY-MM'), 0
  ));
  -- A service/event lock or staff/day lock serializes capacity checks that can race.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:slot:' || _company_id::text || ':' || _staff_id::text || ':' || _scheduled_at::date::text, 0
  ));

  -- 2.2 idempotency: a retry carrying the same key replays the original
  -- booking instead of failing on overlap with itself. Checked under the
  -- advisory locks, so two concurrent identical requests serialize and
  -- the second returns the first one's booking. A cancelled original does
  -- not replay — the client is re-booking. The replay is keyed to the
  -- service + scheduled instant, NOT the staff member: round-robin
  -- assignment picks staff server-side, so a retry may legitimately
  -- resolve to a different primary staff member. A key reused for a
  -- different service or time is a client error and raises.
  IF _idempotency_key IS NOT NULL THEN
    SELECT b.id, b.scheduled_at, b.service_id
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.idempotency_key = _idempotency_key
      AND b.status <> 'cancelled';
    IF existing.id IS NOT NULL THEN
      IF existing.service_id <> _service_id OR existing.scheduled_at <> _scheduled_at THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
    END IF;
  END IF;

  SELECT id, is_published, COALESCE(is_suspended, false) AS is_suspended, timezone
  INTO c
  FROM public.companies
  WHERE id = _company_id
  FOR SHARE;
  IF c.id IS NULL OR NOT c.is_published OR c.is_suspended THEN
    RAISE EXCEPTION 'Company not available for booking.' USING ERRCODE = 'P0001';
  END IF;

  SELECT id, company_id, duration_minutes, COALESCE(buffer_before_min, 0) AS buffer_before_min,
         COALESCE(buffer_after_min, 0) AS buffer_after_min, GREATEST(COALESCE(capacity, 1), 1) AS capacity,
         COALESCE(min_notice_minutes, 0) AS min_notice_minutes, COALESCE(booking_window_days, 60) AS booking_window_days,
         COALESCE(is_event, false) AS is_event, event_start_at, event_end_at,
         COALESCE(allow_group, false) AS allow_group, COALESCE(max_party_size, 1) AS max_party_size,
         assignment_mode, COALESCE(daily_booking_cap, 0) AS daily_booking_cap,
         COALESCE(weekly_booking_cap, 0) AS weekly_booking_cap
  INTO s
  FROM public.services
  WHERE id = _service_id AND company_id = _company_id AND is_active = true
  FOR SHARE;
  IF s.id IS NULL THEN
    RAISE EXCEPTION 'Service not available.' USING ERRCODE = 'P0001';
  END IF;

  IF s.is_event AND s.event_start_at IS NOT NULL AND _scheduled_at <> s.event_start_at THEN
    RAISE EXCEPTION 'Invalid event time.' USING ERRCODE = '22023';
  END IF;
  IF NOT s.is_event AND _scheduled_at < now() + make_interval(mins => s.min_notice_minutes) THEN
    RAISE EXCEPTION 'Bookings require additional notice.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT s.is_event AND _scheduled_at > now() + make_interval(days => s.booking_window_days) THEN
    RAISE EXCEPTION 'Booking is outside the booking window.' USING ERRCODE = 'P0001';
  END IF;
  IF _party_size > s.capacity OR (NOT s.allow_group AND _party_size <> 1) OR _party_size > s.max_party_size THEN
    RAISE EXCEPTION 'Party size exceeds service capacity.' USING ERRCODE = '22023';
  END IF;

  target_staff := ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(_assigned_staff_ids, ARRAY[_staff_id]::uuid[])) AS value);
  IF NOT (_staff_id = ANY(target_staff)) THEN
    target_staff := array_append(target_staff, _staff_id);
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

  -- Lock selected staff rows so availability edits cannot interleave with admission.
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  -- The final schedule decision is the same bounded authority used by the
  -- public and API slot readers. This occurs after advisory locks are held.
  -- It covers single-mode, holidays, business hours, staff hours/overrides,
  -- time off (buffered), busy blocks, overlap/capacity, and daily/weekly
  -- caps — the checks Phase 22 duplicated here, minus the drift.
  IF NOT public.is_booking_slot_available_authoritative(
    _company_id, _service_id, target_staff, _scheduled_at, _party_size
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.max_bookings_per_month
  INTO plan_limit
  FROM public.subscriptions sub
  JOIN public.plans p ON p.id = sub.plan_id
  WHERE sub.company_id = _company_id
  FOR SHARE;
  IF plan_limit IS NOT NULL THEN
    SELECT count(*) INTO used_count
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.created_at >= date_trunc('month', now());
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, company_id, service_id, staff_id, assigned_staff_ids, question_answers,
    customer_name, customer_email, customer_phone, notes, scheduled_at,
    party_size, status, customer_account_id, recurrence_index,
    idempotency_key, confirm_deadline
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, 0,
    _idempotency_key, _confirm_deadline
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) TO anon, authenticated, service_role;

-- ─── 9. Reschedule — the evaluator decides, excluding the booking moved ─────
-- Previously only the overlap check ran: a booking could be moved outside
-- staff hours, onto a holiday, into time off, or over a busy block. The
-- cutoff / notice / window checks stay (they are reschedule policy, not
-- availability); the overlap check is replaced by the evaluator call with
-- _exclude_booking_id, so the booking does not count against itself. The
-- move now also takes the same advisory slot lock admission takes and locks
-- the booking row, so two concurrent moves of (or into) one slot serialize
-- instead of racing the check-then-update.

CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token(
  _token uuid,
  _scheduled_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  window_hours integer;
  new_start timestamptz := _scheduled_at;
BEGIN
  SELECT bk.id, bk.scheduled_at, bk.status, bk.company_id, bk.service_id, bk.staff_id,
         bk.assigned_staff_ids, COALESCE(bk.party_size, 1) AS party_size,
         s.duration_minutes, s.buffer_before_min, s.buffer_after_min, s.capacity, s.cancellation_window_hours,
         s.cancellation_cutoff_hours, s.reschedule_cutoff_hours, s.allow_self_reschedule, s.min_notice_minutes,
         s.booking_window_days, s.is_event
  INTO b
  FROM public.bookings bk
  LEFT JOIN public.services s ON s.id = bk.service_id
  WHERE bk.management_token = _token
  FOR UPDATE OF bk;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled bookings cannot be rescheduled.';
  END IF;
  IF b.is_event THEN
    RAISE EXCEPTION 'Events cannot be rescheduled.';
  END IF;
  IF b.allow_self_reschedule = false THEN
    RAISE EXCEPTION 'Self-reschedule is disabled for this service.';
  END IF;

  window_hours := COALESCE(b.reschedule_cutoff_hours, b.cancellation_window_hours, 24);
  IF now() > b.scheduled_at - (window_hours || ' hours')::interval THEN
    RAISE EXCEPTION 'Changes must be made at least %h in advance.', window_hours;
  END IF;
  IF new_start < now() + (COALESCE(b.min_notice_minutes, 0) || ' minutes')::interval THEN
    RAISE EXCEPTION 'Too close to the new time.';
  END IF;
  IF new_start > now() + (COALESCE(b.booking_window_days, 60) || ' days')::interval THEN
    RAISE EXCEPTION 'Outside the booking window.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:slot:' || b.company_id::text || ':' || b.staff_id::text || ':' || new_start::date::text, 0
  ));

  IF NOT public.is_booking_slot_available_authoritative(
    b.company_id,
    b.service_id,
    COALESCE(b.assigned_staff_ids, ARRAY[b.staff_id]),
    new_start,
    b.party_size,
    b.id
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.bookings
  SET scheduled_at = new_start, status = 'pending', updated_at = now()
  WHERE id = b.id;

  RETURN jsonb_build_object('ok', true, 'booking_id', b.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reschedule_booking_by_management_token(uuid, timestamptz) TO anon, authenticated;
