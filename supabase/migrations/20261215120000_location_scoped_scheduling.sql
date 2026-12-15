-- Location-scoped scheduling model (2026-12-15, owner-directed
-- completion of audit item #25 / OD-Q2-1).
--
-- BEFORE: location_id was stamped on bookings at admission (PR #48,
-- explicit > manager > staff > service > sole location) and Manager
-- scope was location-aware, but the availability evaluator did not
-- schedule per-location: a slot offered under one location's hours
-- could be admitted stamped for another, staff/service location
-- assignment did not constrain admission, and business hours were
-- company-only. Locations were attribution/scope, not capacity.
--
-- MODEL (design choices, all additive):
--   1. Effective location resolution, in ONE internal helper
--      (resolve_scheduling_location, no client grants — WS12 rule):
--      explicit caller choice > the rescheduled booking's own
--      location_id > staff home location(s) > service location >
--      sole active company location > NULL (unscoped). The staff /
--      service / sole tail is exactly the PR #48 stamp derivation,
--      so the stamped location and the scheduled location agree.
--   2. Assignment constrains: a staff member with an active
--      same-company home location (staff_members.location_id) can
--      only be scheduled at that location; likewise a service with
--      location_id. NULL assignment means floating / offered
--      everywhere (legacy rows keep working). Conflicting
--      assignments (staff at A, service at B; a team spanning two
--      home locations with no explicit choice) offer and admit
--      nothing rather than silently picking a side. An explicit
--      location that is foreign, inactive, or conflicting refuses
--      with the generic availability message (no oracle). Only
--      ACTIVE same-company assignments constrain; a stale assignment
--      to an inactive/foreign location is ignored, matching the
--      stamp trigger. A rescheduled booking keeps its own location
--      even if that location was later deactivated.
--   3. Per-location business hours: new location_business_hours
--      table (one row per location + weekday, is_closed supported).
--      A row for the effective location + weekday REPLACES the
--      company_business_hours template for that location; no row
--      falls back to the company template; no row anywhere keeps
--      the historical unconstrained behaviour. Events keep skipping
--      business hours (fixed occurrence rule, unchanged).
--   4. Per-location staff weekly hours: staff_availability gains a
--      nullable location_id. Rows scoped to the effective location
--      replace the staff member's unscoped rows for that weekday at
--      that location; unscoped rows apply everywhere else and are
--      the only rows an unscoped booking sees. Date overrides
--      (staff_hour_overrides), time off, busy blocks, holidays,
--      overlap/capacity and daily/weekly caps stay person/service/
--      company-level: a person booked at location A still blocks an
--      overlapping booking at location B.
--   5. Timezone stays company-level: locations.timezone remains a
--      label in this model; local dates, weekdays and hours are
--      interpreted in companies.timezone exactly as before. This is
--      what makes single-location equivalence unconditional.
--   6. Single-location equivalence: with one active location, the
--      effective location is that location (or the same via staff/
--      service assignment), assignments cannot conflict with it,
--      location_business_hours is empty until created, and
--      staff_availability rows are unscoped until scoped — so
--      offered sets and admission decisions are identical to the
--      pre-migration behaviour. Proven in
--      tests/security/location-scoped-scheduling.local.sql (LS-1).
--   7. Multi-location with no explicit choice and floating staff +
--      unassigned service stays UNSCOPED (NULL): company hours and
--      unscoped staff hours govern, the booking stamps NULL and is
--      company-scope visible, exactly as PR #48 left public
--      booking. Operator booking still requires a choice in that
--      case (its resolved location is now an admission input, not
--      only a post-admission stamp). Choosing a location — public
--      API locationId, operator form (existing picker), or via
--      staff/service assignment — scopes the offered set, and
--      strict offered-set admission compares against that
--      location's offered set: a slot offered for A is not admitted
--      for B.
--   8. Reschedule keeps the booking at its location: picker and
--      mutation both resolve through the excluded booking's
--      location_id (self-exclusion unchanged). The WS12 protected
--      operator RPC shape is unchanged; derivation stays inside
--      SQL. Manager location scope and D7 masking are untouched.
--
-- SIGNATURES: trailing optional _location_id added to the evaluator,
-- slot generator, offered-set helper (7-arg form), admission core,
-- public wrapper and series RPC; old signatures dropped, defaults
-- keep every existing caller working (PostgREST named-arg calls
-- without _location_id included). The 6-arg is_offered overload
-- (reschedule self-exclusion form) is kept as a delegating wrapper
-- so token/operator/session reschedule bodies are untouched; they
-- gain location scoping through the excluded booking. The public
-- slot generator now delegates to the exclusion-aware generator
-- (one implementation; the excluding variant stays internal with
-- no client grants, called from the SECURITY DEFINER wrapper).
--
-- Bodies below are the governing definitions verbatim except the
-- marked location changes: evaluator 20261125050000, generator
-- 20261128090000, admission core 20261128140000, wrapper + series
-- 20261125050000, operator admission 20261212161000.
--
-- Additive; NOT applied to production by this change.

-- ─── 1. Per-location business hours ─────────────────────────────────
CREATE TABLE public.location_business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  location_id uuid NOT NULL,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_closed boolean NOT NULL DEFAULT false,
  start_time time,
  end_time time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (is_closed AND start_time IS NULL AND end_time IS NULL)
    OR (NOT is_closed AND start_time IS NOT NULL AND end_time IS NOT NULL
        AND end_time > start_time)
  ),
  UNIQUE (location_id, weekday),
  FOREIGN KEY (company_id, location_id)
    REFERENCES public.locations (company_id, id) ON DELETE CASCADE
);

CREATE INDEX location_business_hours_company_idx
  ON public.location_business_hours (company_id, location_id, weekday);

ALTER TABLE public.location_business_hours ENABLE ROW LEVEL SECURITY;

-- Same posture as company_business_hours (20261125040000): readable
-- for published companies / members, member writes at the DB layer;
-- the server fns narrow writes to the owner.
CREATE POLICY "Location business hours readable for published companies"
  ON public.location_business_hours FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = location_business_hours.company_id AND c.is_published)
    OR public.is_company_member(company_id, auth.uid())
  );

CREATE POLICY "Members can insert location business hours"
  ON public.location_business_hours FOR INSERT
  TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can update location business hours"
  ON public.location_business_hours FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "Members can delete location business hours"
  ON public.location_business_hours FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

GRANT SELECT ON public.location_business_hours TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.location_business_hours TO authenticated;
GRANT ALL ON public.location_business_hours TO service_role;

CREATE TRIGGER location_business_hours_touch
BEFORE UPDATE ON public.location_business_hours
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER location_business_hours_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.location_business_hours
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

-- ─── 2. Per-location staff weekly hours ─────────────────────────────
-- NULL = applies everywhere (every legacy row). ON DELETE CASCADE:
-- deleting a location removes its scoped hours instead of silently
-- widening them to everywhere via SET NULL.
ALTER TABLE public.staff_availability
  ADD COLUMN location_id uuid REFERENCES public.locations(id) ON DELETE CASCADE;

CREATE INDEX staff_availability_location_idx
  ON public.staff_availability (staff_id, weekday, location_id);

-- Assignment changes are schedule inputs now: bump the schedule
-- version when a location is created/activated/deactivated or a
-- staff member's home location changes (services already bump).
DROP TRIGGER IF EXISTS locations_schedule_version ON public.locations;
CREATE TRIGGER locations_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.locations
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

DROP TRIGGER IF EXISTS staff_members_schedule_version ON public.staff_members;
CREATE TRIGGER staff_members_schedule_version
AFTER INSERT OR UPDATE OR DELETE ON public.staff_members
FOR EACH ROW EXECUTE FUNCTION public.bump_company_schedule_version_from_company_row();

-- ─── 3. Effective-location resolution (internal, WS12) ──────────────
-- Arbitrary-parameter helper: NO client role may execute it. Only
-- the SECURITY DEFINER evaluator / generator / admission bodies
-- call it, with derivation inputs they already validated.
CREATE FUNCTION public.resolve_scheduling_location(
  _company_id uuid,
  _service_id uuid,
  _staff_ids uuid[],
  _explicit_location_id uuid,
  _exclude_booking_id uuid
) RETURNS TABLE (location_id uuid, ok boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  service_home uuid;
  staff_homes uuid[];
  candidate uuid;
  booking_location uuid;
BEGIN
  SELECT l.id INTO service_home
  FROM public.services s
  JOIN public.locations l ON l.id = s.location_id
    AND l.company_id = _company_id AND l.is_active
  WHERE s.id = _service_id AND s.company_id = _company_id;

  SELECT COALESCE(array_agg(DISTINCT l.id), ARRAY[]::uuid[]) INTO staff_homes
  FROM public.staff_members p
  JOIN public.locations l ON l.id = p.location_id
    AND l.company_id = _company_id AND l.is_active
  WHERE p.company_id = _company_id
    AND p.id = ANY(COALESCE(_staff_ids, ARRAY[]::uuid[]));

  IF _explicit_location_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.locations l
      WHERE l.id = _explicit_location_id
        AND l.company_id = _company_id AND l.is_active
    ) THEN
      RETURN QUERY SELECT NULL::uuid, false;
      RETURN;
    END IF;
    candidate := _explicit_location_id;
  ELSIF _exclude_booking_id IS NOT NULL THEN
    -- Reschedule: the booking stays at its own location, even if
    -- that location has since been deactivated.
    SELECT b.location_id INTO booking_location
    FROM public.bookings b
    WHERE b.id = _exclude_booking_id AND b.company_id = _company_id;
    IF booking_location IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.locations l
        WHERE l.id = booking_location AND l.company_id = _company_id
      ) THEN
        RETURN QUERY SELECT NULL::uuid, false;
        RETURN;
      END IF;
      candidate := booking_location;
    END IF;
  END IF;

  IF candidate IS NOT NULL THEN
    -- Explicit / booking location must agree with every assignment.
    IF service_home IS NOT NULL AND service_home <> candidate THEN
      RETURN QUERY SELECT NULL::uuid, false;
      RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM unnest(staff_homes) AS h WHERE h <> candidate) THEN
      RETURN QUERY SELECT NULL::uuid, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT candidate, true;
    RETURN;
  END IF;

  -- Derivation tail: staff home > service location > sole active
  -- location > NULL unscoped (the PR #48 stamp order). Conflicting
  -- assignments refuse instead of picking a side.
  IF cardinality(staff_homes) > 1 THEN
    RETURN QUERY SELECT NULL::uuid, false;
    RETURN;
  END IF;
  IF cardinality(staff_homes) = 1 AND service_home IS NOT NULL
     AND staff_homes[1] <> service_home THEN
    RETURN QUERY SELECT NULL::uuid, false;
    RETURN;
  END IF;
  candidate := COALESCE(staff_homes[1], service_home);
  IF candidate IS NULL THEN
    SELECT CASE WHEN count(*) = 1 THEN min(l.id::text)::uuid END INTO candidate
    FROM public.locations l
    WHERE l.company_id = _company_id AND l.is_active;
  END IF;
  RETURN QUERY SELECT candidate, true;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_scheduling_location(uuid, uuid, uuid[], uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- ─── 4. Evaluator: location-aware ───────────────────────────────────
DROP FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid);
CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_ids uuid[],
  _slot_start timestamptz,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL,
  _location_id uuid DEFAULT NULL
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
  effective_location uuid;
  location_ok boolean;
  loc_hours record;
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

  -- Location scope (20261215120000): resolve the effective location
  -- once (explicit > rescheduled booking's location > staff home >
  -- service location > sole active location > NULL unscoped). A
  -- conflicting or invalid location refuses the slot; NULL keeps the
  -- historical company-wide behaviour.
  SELECT r.location_id, r.ok INTO effective_location, location_ok
  FROM public.resolve_scheduling_location(
    _company_id, _service_id, target_staff, _location_id, _exclude_booking_id
  ) AS r;
  IF NOT location_ok THEN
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
  -- Per-location business hours (20261215120000): a row for the
  -- effective location + weekday REPLACES the company template for
  -- that location (is_closed = closed that weekday there). No
  -- location row (or no effective location) falls back to the
  -- company template exactly as before.
  IF NOT s.is_event AND effective_location IS NOT NULL THEN
    SELECT lbh.is_closed, lbh.start_time, lbh.end_time
    INTO loc_hours
    FROM public.location_business_hours lbh
    WHERE lbh.company_id = _company_id
      AND lbh.location_id = effective_location
      AND lbh.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint;
    IF FOUND THEN
      IF loc_hours.is_closed
         OR occupied_start < ((scheduled_local_date + loc_hours.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
         OR occupied_end > ((scheduled_local_date + loc_hours.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC')) THEN
        RETURN false;
      END IF;
    ELSIF EXISTS (
      SELECT 1 FROM public.company_business_hours bh
      WHERE bh.company_id = _company_id
        AND bh.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
    ) AND NOT EXISTS (
      SELECT 1 FROM public.company_business_hours bh
      WHERE bh.company_id = _company_id
        AND bh.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
        AND occupied_start >= ((scheduled_local_date + bh.start_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
        AND occupied_end <= ((scheduled_local_date + bh.end_time) AT TIME ZONE COALESCE(c.timezone, 'UTC'))
    ) THEN
      RETURN false;
    END IF;
  ELSIF NOT s.is_event AND EXISTS (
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
      -- Location-scoped weekly hours (20261215120000): rows scoped to
      -- the effective location replace the staff member's unscoped
      -- rows for that weekday at that location; unscoped rows apply
      -- everywhere else (and are the only rows an unscoped booking
      -- sees). Legacy rows are all unscoped, so behaviour is
      -- unchanged until location rows are created.
      SELECT 1
      FROM public.staff_availability a
      WHERE a.staff_id = staff_id_item
        AND a.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
        AND (
          (effective_location IS NOT NULL AND a.location_id = effective_location)
          OR (
            a.location_id IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM public.staff_availability scoped
              WHERE scoped.staff_id = staff_id_item
                AND scoped.weekday = EXTRACT(DOW FROM scheduled_local_date)::smallint
                AND effective_location IS NOT NULL
                AND scoped.location_id = effective_location
            )
          )
        )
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

  -- A8: overlap is decided against the booking's WHOLE staff footprint,
  -- not just its primary. An existing booking occupies a member when the
  -- member is its primary staff OR appears in its assigned_staff_ids
  -- (a collective booking used to hide from this check when its primary
  -- was another team member).
  IF s.assignment_mode = 'collective' AND cardinality(target_staff) > 1 THEN
    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
      WHERE b.company_id = _company_id
        AND (b.staff_id = ANY(target_staff)
             OR COALESCE(b.assigned_staff_ids, ARRAY[]::uuid[]) && target_staff)
        AND b.status NOT IN ('cancelled', 'no_show')
        AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
        AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0))
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id)
    ) THEN
      RETURN false;
    END IF;
  ELSE
    -- Non-collective: the party-sum must fit on EVERY target member.
    -- With a single target member this is the old check, widened to the
    -- member's assigned_staff_ids footprint.
    FOREACH staff_id_item IN ARRAY target_staff LOOP
      SELECT COALESCE(SUM(COALESCE(b.party_size, 1)), 0) INTO overlap_party
      FROM public.bookings b
      LEFT JOIN public.services booked_service ON booked_service.id = b.service_id
      WHERE b.company_id = _company_id
        AND (b.staff_id = staff_id_item
             OR staff_id_item = ANY(COALESCE(b.assigned_staff_ids, ARRAY[]::uuid[])))
        AND b.status NOT IN ('cancelled', 'no_show')
        AND occupied_start < b.scheduled_at + make_interval(mins => COALESCE(booked_service.duration_minutes, 30) + COALESCE(booked_service.buffer_after_min, 0))
        AND occupied_end > b.scheduled_at - make_interval(mins => COALESCE(booked_service.buffer_before_min, 0))
        AND (_exclude_booking_id IS NULL OR b.id <> _exclude_booking_id);
      IF overlap_party + _party_size > s.capacity THEN
        RETURN false;
      END IF;
    END LOOP;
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

REVOKE ALL ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid, uuid) TO anon, authenticated, service_role;

-- ─── 5. Slot generator: one location-aware implementation ───────────
-- The exclusion-aware variant is the implementation (internal, no
-- client grants — WS12). Public discovery delegates to it with no
-- exclusion, so the two offered sets cannot drift.
DROP FUNCTION public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid);
CREATE OR REPLACE FUNCTION public.availability_slots_authoritative_excluding(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1,
  _exclude_booking_id uuid DEFAULT NULL,
  _location_id uuid DEFAULT NULL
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
  effective_location uuid;
  location_ok boolean;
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

  -- Location scope (20261215120000): same resolution as the
  -- evaluator, so discovery and admission cannot drift. The
  -- effective location is passed to every evaluator call below.
  SELECT r.location_id, r.ok INTO effective_location, location_ok
  FROM public.resolve_scheduling_location(
    _company_id, _service_id, ARRAY[_staff_id], _location_id, _exclude_booking_id
  ) AS r;
  IF NOT location_ok THEN
    RETURN;
  END IF;

  SELECT COALESCE((
    SELECT version FROM public.company_schedule_versions WHERE company_id = _company_id
  ), 1) INTO version_value;

  IF s.is_event THEN
    IF s.event_start_at IS NOT NULL
       AND (s.event_start_at AT TIME ZONE COALESCE(c.timezone, 'UTC'))::date = _local_date
       AND public.is_booking_slot_available_authoritative(
         _company_id, _service_id, ARRAY[_staff_id], s.event_start_at, _party_size, _exclude_booking_id, effective_location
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
      -- Same location precedence as the evaluator (20261215120000):
      -- enumerate only the windows that govern at the effective
      -- location, so a location-only window is actually offered.
      AND (
        (effective_location IS NOT NULL AND a.location_id = effective_location)
        OR (
          a.location_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.staff_availability scoped
            WHERE scoped.staff_id = _staff_id
              AND scoped.weekday = EXTRACT(DOW FROM _local_date)::smallint
              AND effective_location IS NOT NULL
              AND scoped.location_id = effective_location
          )
        )
      )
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
        _company_id, _service_id, ARRAY[_staff_id], candidate_start, _party_size, _exclude_booking_id, effective_location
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

REVOKE ALL ON FUNCTION public.availability_slots_authoritative_excluding(uuid, uuid, uuid, date, integer, uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

DROP FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer);
CREATE FUNCTION public.availability_slots_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _local_date date,
  _party_size integer DEFAULT 1,
  _location_id uuid DEFAULT NULL
) RETURNS TABLE (start_at timestamptz, end_at timestamptz, schedule_version integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.start_at, s.end_at, s.schedule_version
  FROM public.availability_slots_authoritative_excluding(
    _company_id, _service_id, _staff_id, _local_date,
    COALESCE(_party_size, 1), NULL, _location_id
  ) AS s;
$$;

REVOKE ALL ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.availability_slots_authoritative(uuid, uuid, uuid, date, integer, uuid)
  TO anon, authenticated, service_role;

-- ─── 6. Offered-set membership: location-aware ──────────────────────
-- 7-arg form carries exclusion + location (admission passes
-- exclusion NULL + effective location; reschedule passes its
-- booking + location NULL and derives the booking's location).
-- The 6-arg reschedule form is kept as a delegating wrapper so the
-- token / operator / session reschedule bodies stay untouched.
DROP FUNCTION public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamptz, integer);
CREATE FUNCTION public.is_offered_slot_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _slot_start timestamptz,
  _party_size integer,
  _exclude_booking_id uuid,
  _location_id uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _slot_start IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.availability_slots_authoritative_excluding(
      _company_id,
      _service_id,
      _staff_id,
      ((_slot_start AT TIME ZONE COALESCE(
        (SELECT c.timezone FROM public.companies c WHERE c.id = _company_id),
        'UTC'))::date),
      COALESCE(_party_size, 1),
      _exclude_booking_id,
      _location_id
    ) AS offered
    WHERE offered.start_at = _slot_start
  );
$$;

REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamptz, integer, uuid, uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.is_offered_slot_authoritative(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _slot_start timestamptz,
  _party_size integer,
  _exclude_booking_id uuid
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_offered_slot_authoritative(
    _company_id, _service_id, _staff_id, _slot_start,
    _party_size, _exclude_booking_id, NULL
  );
$$;

REVOKE ALL ON FUNCTION public.is_offered_slot_authoritative(uuid, uuid, uuid, timestamptz, integer, uuid) FROM PUBLIC;

-- ─── 7. Admission core: location is an input, stamp agrees ──────────
DROP FUNCTION public.create_public_booking_serialized_internal(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid, integer);
CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal(_company_id uuid, _service_id uuid, _staff_id uuid, _assigned_staff_ids uuid[], _scheduled_at timestamp with time zone, _customer_name text, _customer_email text, _customer_phone text, _notes text, _party_size integer, _question_answers jsonb DEFAULT '{}'::jsonb, _customer_account_id uuid DEFAULT NULL::uuid, _idempotency_key text DEFAULT NULL::text, _confirm_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone, _recurrence_parent_id uuid DEFAULT NULL::uuid, _recurrence_index integer DEFAULT 0, _location_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c record;
  s record;
  plan_limit integer;
  used_count integer;
  booking_id uuid := gen_random_uuid();
  target_staff uuid[];
  target_count integer;
  existing record;
  retry_key text;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  lock_dates date[];
  staff_id_item uuid;
  lock_date date;
  effective_location uuid;
  location_ok boolean;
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

  -- Sorted target set: lock order must be deterministic across callers.
  target_staff := ARRAY(
    SELECT DISTINCT value FROM unnest(
      COALESCE(_assigned_staff_ids, ARRAY[_staff_id]::uuid[])
    ) AS value ORDER BY value
  );
  IF NOT (_staff_id = ANY(target_staff)) THEN
    target_staff := ARRAY(
      SELECT value FROM unnest(target_staff || _staff_id) AS value ORDER BY value
    );
  END IF;
  SELECT count(*) INTO target_count
  FROM public.staff_members sm
  WHERE sm.company_id = _company_id AND sm.id = ANY(target_staff);
  IF target_count <> cardinality(target_staff) THEN
    RAISE EXCEPTION 'Staff member not available.' USING ERRCODE = 'P0001';
  END IF;

  -- Lock selected staff rows so availability edits cannot interleave with admission.
  PERFORM 1 FROM public.staff_members sm WHERE sm.id = ANY(target_staff) FOR SHARE;

  -- Occupied (buffered) window, same math as the evaluator: the slot
  -- locks below cover every date it spans, so a window crossing midnight
  -- cannot race a next-day booking for the same staff.
  IF s.is_event THEN
    slot_end := COALESCE(s.event_end_at, _scheduled_at + make_interval(mins => s.duration_minutes));
    occupied_start := _scheduled_at;
    occupied_end := slot_end;
  ELSE
    slot_end := _scheduled_at + make_interval(mins => s.duration_minutes);
    occupied_start := _scheduled_at - make_interval(mins => s.buffer_before_min);
    occupied_end := slot_end + make_interval(mins => s.buffer_after_min);
  END IF;
  lock_dates := ARRAY(
    SELECT DISTINCT d FROM unnest(ARRAY[occupied_start::date, occupied_end::date]) AS d ORDER BY d
  );

  -- A4: the quota bucket is the CREATED month — the same month the plan
  -- count below reads — so concurrent admissions for different future
  -- scheduled months serialize on one lock instead of overshooting.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:quota:' || _company_id::text || ':' || to_char(now(), 'YYYY-MM'), 0
  ));
  -- A7/A16: one slot lock per target staff id, for each date the occupied
  -- window spans. A single-staff booking inside one day takes exactly
  -- the historical key (company:staff:date).
  FOREACH staff_id_item IN ARRAY target_staff LOOP
    FOREACH lock_date IN ARRAY lock_dates LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'que:slot:' || _company_id::text || ':' || staff_id_item::text || ':' || lock_date::text, 0
      ));
    END LOOP;
  END LOOP;

  -- A10: idempotency replay under the locks. The fingerprint is the full
  -- request identity (service + time + party size + customer); a key
  -- reused for a different booking is a client error. A no_show (or
  -- cancelled) original does not replay: the retry books anew. Because
  -- (company_id, idempotency_key) is unique, the re-booking takes a
  -- derived key — the walk below follows the ':retry' chain to the
  -- latest re-booking, so a further retry replays that one instead of
  -- inserting a third row. A key older than 24h expires (same TTL as
  -- IDEMPOTENCY_KEY_TTL_HOURS in src/lib/confirm-release-config.ts).
  IF _idempotency_key IS NOT NULL THEN
    retry_key := _idempotency_key;
    LOOP
      SELECT b.id, b.scheduled_at, b.service_id, COALESCE(b.party_size, 1) AS party_size,
             b.customer_name, b.customer_email, b.customer_phone, b.created_at, b.status, b.location_id
      INTO existing
      FROM public.bookings b
      WHERE b.company_id = _company_id
        AND b.idempotency_key = retry_key;
      IF NOT FOUND THEN
        EXIT;
      END IF;
      IF existing.status IN ('cancelled', 'no_show') THEN
        retry_key := retry_key || ':retry';
        CONTINUE;
      END IF;
      IF existing.created_at < now() - interval '24 hours' THEN
        RAISE EXCEPTION 'Idempotency key expired.' USING ERRCODE = '22023';
      END IF;
      IF existing.service_id <> _service_id OR existing.scheduled_at <> _scheduled_at
         OR existing.party_size <> _party_size
         OR existing.customer_name IS DISTINCT FROM _customer_name
         OR lower(COALESCE(existing.customer_email, '')) <> lower(COALESCE(_customer_email, ''))
         OR existing.customer_phone IS DISTINCT FROM NULLIF(_customer_phone, '')
         OR (_location_id IS NOT NULL AND existing.location_id IS DISTINCT FROM _location_id) THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at, 'location_id', existing.location_id);
    END LOOP;
    _idempotency_key := retry_key;
  END IF;

  -- A11: a duplicate submission carrying a DIFFERENT key collapses to
  -- the original booking (same company + service + staff + time +
  -- customer email + customer name, not cancelled/no_show). A genuinely
  -- different booking for the same slot must differ in customer name or
  -- staff, or use a larger party size. Bookings without an email carry
  -- no stable customer identity and are not deduped.
  IF _customer_email IS NOT NULL AND _customer_email <> '' THEN
    SELECT b.id, b.scheduled_at, b.location_id
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.staff_id = _staff_id
      AND (_location_id IS NULL OR b.location_id IS NOT DISTINCT FROM _location_id)
      AND b.scheduled_at = _scheduled_at
      AND b.status NOT IN ('cancelled', 'no_show')
      AND lower(b.customer_email) = lower(_customer_email)
      AND b.customer_name IS NOT DISTINCT FROM _customer_name
    LIMIT 1;
    IF existing.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at, 'location_id', existing.location_id);
    END IF;
  END IF;

  -- The final schedule decision is the same bounded authority used by the
  -- public and API slot readers. This occurs after advisory locks are held.
  -- It covers single-mode, holidays, business hours, staff hours/overrides,
  -- time off (buffered), busy blocks, overlap/capacity, and daily/weekly
  -- caps — the checks Phase 22 duplicated here, minus the drift.
  -- Location scope (20261215120000): resolved AFTER the replay and
  -- duplicate collapse above (a replay returns its booking even if
  -- the location has since changed), before the evaluator. An
  -- explicit location that is foreign, inactive, or conflicts with
  -- the staff/service assignment refuses with the same generic
  -- availability message as any other unavailable slot.
  SELECT r.location_id, r.ok INTO effective_location, location_ok
  FROM public.resolve_scheduling_location(
    _company_id, _service_id, target_staff, _location_id, NULL
  ) AS r;
  IF NOT location_ok THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT public.is_booking_slot_available_authoritative(
    _company_id, _service_id, target_staff, _scheduled_at, _party_size, NULL, effective_location
  ) THEN
    RAISE EXCEPTION 'That time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  -- DST-A (owner decision 2026-11-27, Option A: strict offered-slot
  -- admission): arithmetic availability is not sufficient. The submitted
  -- instant must be a slot the authoritative discovery actually offers
  -- for this company / service / staff member / party size. This runs
  -- AFTER the idempotency replay and the duplicate collapse above, so a
  -- replay of an already-admitted booking still returns that booking
  -- even when its slot has since ceased to be offered.
  IF NOT public.is_offered_slot_authoritative(
    _company_id, _service_id, _staff_id, _scheduled_at, _party_size, NULL, effective_location
  ) THEN
    RAISE EXCEPTION 'slot_not_offered' USING ERRCODE = 'P0001';
  END IF;

  -- A4: the plan count excludes cancelled / no_show, like the evaluator's
  -- caps. No subscription row (or no plan limit) stays unlimited.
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
      AND b.created_at >= date_trunc('month', now())
      AND b.status NOT IN ('cancelled', 'no_show');
    IF used_count >= plan_limit THEN
      RAISE EXCEPTION 'Plan limit reached for bookings this month.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, company_id, service_id, staff_id, assigned_staff_ids, question_answers,
    customer_name, customer_email, customer_phone, notes, scheduled_at,
    party_size, status, customer_account_id, recurrence_index, recurrence_parent_id,
    idempotency_key, confirm_deadline, location_id
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, _recurrence_index, _recurrence_parent_id,
    _idempotency_key, _confirm_deadline, effective_location
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at, 'location_id', effective_location);
END;
$function$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized_internal(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid, integer, uuid) FROM PUBLIC;

-- ─── 8. Public wrapper + series: trailing optional _location_id ─────
DROP FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz);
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
  _confirm_deadline timestamptz DEFAULT NULL,
  _location_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.que_check_booking_abuse(_company_id, _customer_email);
  RETURN public.create_public_booking_serialized_internal(
    _company_id, _service_id, _staff_id, _assigned_staff_ids, _scheduled_at,
    _customer_name, _customer_email, _customer_phone, _notes, _party_size,
    _question_answers, _customer_account_id, _idempotency_key, _confirm_deadline, NULL, 0, _location_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid) TO anon, authenticated, service_role;

DROP FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer);
CREATE OR REPLACE FUNCTION public.create_public_booking_series(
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
  _confirm_deadline timestamptz DEFAULT NULL,
  _repeat_count integer DEFAULT 0,
  _repeat_interval_days integer DEFAULT 7,
  _location_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent jsonb;
  parent_id uuid;
  deadline_hours integer := 24;
  sibling_at timestamptz;
  sibling_deadline timestamptz;
  sibling_key text;
  sibling jsonb;
  siblings jsonb := '[]'::jsonb;
  admitted_count integer := 0;
  rejected_count integer := 0;
  i integer;
BEGIN
  IF _repeat_count IS NULL OR _repeat_count < 0 OR _repeat_count > 52 THEN
    RAISE EXCEPTION 'Invalid repeat count.' USING ERRCODE = '22023';
  END IF;
  IF _repeat_interval_days IS NULL OR _repeat_interval_days < 1 OR _repeat_interval_days > 180 THEN
    RAISE EXCEPTION 'Invalid repeat interval.' USING ERRCODE = '22023';
  END IF;
  PERFORM public.que_check_booking_abuse(_company_id, _customer_email);
  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c WHERE c.id = _company_id;

  parent := public.create_public_booking_serialized_internal(
    _company_id, _service_id, _staff_id, _assigned_staff_ids, _scheduled_at,
    _customer_name, _customer_email, _customer_phone, _notes, _party_size,
    _question_answers, _customer_account_id, _idempotency_key, _confirm_deadline,
    NULL, 0, _location_id
  );
  parent_id := (parent->>'id')::uuid;

  FOR i IN 1.._repeat_count LOOP
    sibling_at := _scheduled_at + make_interval(days => i * _repeat_interval_days);
    sibling_deadline := GREATEST(
      sibling_at - make_interval(hours => deadline_hours),
      now() + interval '60 minutes'
    );
    sibling_key := CASE WHEN _idempotency_key IS NOT NULL
      THEN _idempotency_key || ':recurrence:' || i::text ELSE NULL END;
    BEGIN
      sibling := public.create_public_booking_serialized_internal(
        _company_id, _service_id, _staff_id, _assigned_staff_ids, sibling_at,
        _customer_name, _customer_email, _customer_phone, _notes, _party_size,
        _question_answers, _customer_account_id, sibling_key, sibling_deadline,
        parent_id, i, _location_id
      );
      admitted_count := admitted_count + 1;
      siblings := siblings || jsonb_build_object(
        'index', i, 'scheduled_at', sibling_at, 'status', 'admitted',
        'booking_id', sibling->>'id'
      );
    EXCEPTION WHEN OTHERS THEN
      rejected_count := rejected_count + 1;
      siblings := siblings || jsonb_build_object(
        'index', i, 'scheduled_at', sibling_at, 'status', 'rejected',
        'reason', SQLERRM
      );
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'id', parent_id,
    'scheduled_at', _scheduled_at,
    'location_id', parent->'location_id',
    'recurrence', jsonb_build_object(
      'admitted', admitted_count, 'rejected', rejected_count, 'siblings', siblings
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer, uuid) TO anon, authenticated, service_role;

-- ─── 9. Operator admission: resolved location reaches the core ──────
-- Body verbatim from 20261212161000 except the internal call now
-- passes resolved_location (marked inline). Manager scope, A1/A2/A3
-- semantics and the audit receipt are unchanged.
CREATE OR REPLACE FUNCTION public.admit_booking_for_operator(
  _company_id uuid,
  _service_id uuid,
  _staff_id uuid,
  _scheduled_at timestamptz,
  _customer_name text,
  _customer_email text,
  _customer_phone text,
  _notes text,
  _party_size integer,
  _question_answers jsonb,
  _operation_id uuid,
  _location_id uuid DEFAULT NULL,
  _blocklist_override boolean DEFAULT false,
  _blocklist_override_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
  company public.companies;
  service public.services;
  answers jsonb := coalesce(_question_answers, '{}'::jsonb);
  request_hash text;
  receipt jsonb;
  receipt_at timestamptz;
  result jsonb;
  admission_key text;
  operator_membership public.company_members;
  assigned_location uuid;
  resolved_location uuid;
  booking_location uuid;
  booking_status public.booking_status;
  booking_version integer;
  newly_created boolean;
  blocklist_match record;
  override_reason text := nullif(btrim(coalesce(_blocklist_override_reason, '')), '');
BEGIN
  IF actor IS NULL OR NOT public.current_session_active() THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO company FROM public.companies WHERE id = _company_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
  IF company.owner_id IS DISTINCT FROM actor THEN
    SELECT * INTO operator_membership FROM public.company_members
      WHERE company_id = _company_id AND user_id = actor FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    IF operator_membership.role::text = 'manager' THEN
      IF operator_membership.manager_scope NOT IN ('company', 'location')
         OR operator_membership.manager_scope IS NULL THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      IF operator_membership.manager_scope = 'location' THEN
        PERFORM 1 FROM public.locations
          WHERE id = operator_membership.manager_location_id AND company_id = _company_id AND is_active FOR SHARE;
        IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
        assigned_location := operator_membership.manager_location_id;
      END IF;
      PERFORM 1 FROM public.staff_members
        WHERE id = _staff_id AND company_id = _company_id
          AND (assigned_location IS NULL OR location_id = assigned_location)
        FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    ELSE
      IF operator_membership.role <> 'staff'
        OR public.has_permission(actor, 'bookings.create', _company_id) IS NOT TRUE THEN
        RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
      END IF;
      PERFORM 1 FROM public.staff_members
        WHERE company_id = _company_id AND user_id = actor AND id = _staff_id FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    END IF;
  END IF;

  IF assigned_location IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.services WHERE id = _service_id AND company_id = _company_id
      AND (location_id IS NULL OR location_id = assigned_location)
  ) THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;

  _customer_name := btrim(_customer_name);
  _customer_email := nullif(lower(btrim(_customer_email)), '');
  _customer_phone := nullif(btrim(_customer_phone), '');
  _notes := nullif(btrim(_notes), '');
  IF _operation_id IS NULL OR _service_id IS NULL OR _staff_id IS NULL
     OR _scheduled_at IS NULL OR NOT isfinite(_scheduled_at)
     OR _party_size IS NULL OR _party_size NOT BETWEEN 1 AND 500
     OR _customer_name IS NULL OR char_length(_customer_name) NOT BETWEEN 1 AND 200
     OR char_length(_customer_email) > 254 OR char_length(_customer_phone) > 80
     OR char_length(_notes) > 2000
     OR jsonb_typeof(answers) <> 'object' OR octet_length(answers::text) > 16384
     OR char_length(override_reason) > 500
     OR (coalesce(_blocklist_override, false) AND override_reason IS NULL) THEN
    RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
  END IF;

  request_hash := encode(sha256(convert_to(jsonb_build_array(
    _service_id, _staff_id, extract(epoch from _scheduled_at), _party_size,
    _customer_name, _customer_email, _customer_phone, _notes, answers,
    _location_id, coalesce(_blocklist_override, false), override_reason
  )::text, 'UTF8')), 'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'que:operator-booking:' || _company_id || ':' || actor || ':' || _operation_id, 0
  ));
  SELECT metadata, created_at INTO receipt, receipt_at
  FROM public.audit_log
  WHERE action = 'booking.operator_admission' AND actor_id = actor
    AND metadata->>'company_id' = _company_id::text
    AND metadata->>'operation_id' = _operation_id::text;
  IF FOUND THEN
    IF receipt_at < statement_timestamp() - interval '24 hours'
       OR receipt->>'request_hash' IS DISTINCT FROM request_hash THEN
      RAISE EXCEPTION 'operator_booking_operation_conflict' USING ERRCODE = 'PT409';
    END IF;
    IF assigned_location IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.bookings WHERE company_id = _company_id AND location_id = assigned_location
        AND id = (receipt#>>'{result,id}')::uuid
    ) THEN RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501'; END IF;
    RETURN receipt->'result';
  END IF;

  SELECT * INTO service FROM public.services
    WHERE id = _service_id AND company_id = _company_id AND is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'operator_booking_service_unavailable' USING ERRCODE = '22023';
  END IF;
  IF assigned_location IS NOT NULL AND service.location_id IS NOT NULL
     AND service.location_id <> assigned_location THEN
    RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
  END IF;
  IF coalesce(service.assignment_mode, 'single') <> 'single' THEN
    RAISE EXCEPTION 'operator_booking_professional_selection_unavailable' USING ERRCODE = '22023';
  END IF;

  -- A3: explicit > manager's assigned location > staff > service > sole.
  IF _location_id IS NOT NULL THEN
    PERFORM 1 FROM public.locations
      WHERE id = _location_id AND company_id = _company_id AND is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023'; END IF;
    IF assigned_location IS NOT NULL AND _location_id <> assigned_location THEN
      RAISE EXCEPTION 'operator_booking_forbidden' USING ERRCODE = '42501';
    END IF;
    IF service.location_id IS NOT NULL AND service.location_id <> _location_id THEN
      RAISE EXCEPTION 'operator_booking_invalid' USING ERRCODE = '22023';
    END IF;
    resolved_location := _location_id;
  ELSE
    resolved_location := assigned_location;
    IF resolved_location IS NULL THEN
      SELECT l.id INTO resolved_location
      FROM public.staff_members p
      JOIN public.locations l ON l.id = p.location_id
        AND l.company_id = _company_id AND l.is_active
      WHERE p.id = _staff_id AND p.company_id = _company_id;
    END IF;
    IF resolved_location IS NULL AND service.location_id IS NOT NULL THEN
      SELECT l.id INTO resolved_location FROM public.locations l
      WHERE l.id = service.location_id AND l.company_id = _company_id AND l.is_active;
    END IF;
    IF resolved_location IS NULL THEN
      SELECT CASE WHEN count(*) = 1 THEN min(l.id::text)::uuid END INTO resolved_location
      FROM public.locations l
      WHERE l.company_id = _company_id AND l.is_active;
      IF resolved_location IS NULL AND EXISTS (
        SELECT 1 FROM public.locations l
        WHERE l.company_id = _company_id AND l.is_active
      ) THEN
        RAISE EXCEPTION 'operator_booking_location_required' USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  -- Booking questions: stored key is canonical, legacy id accepted
  -- (same normalization as the public path).
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(service.booking_questions, '[]'::jsonb)) AS q
    CROSS JOIN LATERAL (
      SELECT answers->coalesce(q->>'key', q->>'id') AS answer
    ) AS chosen
    WHERE q->'required' = 'true'::jsonb
      AND (NOT (q ? 'visibleIf')
        OR answers->coalesce(q#>>'{visibleIf,key}', q#>>'{visibleIf,questionId}')
          = q#>'{visibleIf,equals}')
      AND (chosen.answer IS NULL OR chosen.answer = 'null'::jsonb
        OR (jsonb_typeof(chosen.answer) = 'string' AND chosen.answer#>>'{}' ~ '^[[:space:]]*$'))
  ) THEN
    RAISE EXCEPTION 'operator_booking_required_questions' USING ERRCODE = '22023';
  END IF;

  -- A2: blocklist check with explicit audited override.
  SELECT NULL::uuid AS id, NULL::text AS scope, NULL::text AS entry_type,
         NULL::text AS entry_value INTO blocklist_match;
  IF _customer_email IS NOT NULL THEN
    SELECT b.id, b.scope, b.entry_type, b.entry_value INTO blocklist_match
    FROM public.tenant_blocklists b
    WHERE (b.scope = 'global' OR (b.scope = 'org' AND b.tenant_id = _company_id))
      AND (
        (b.entry_type = 'email' AND lower(b.entry_value) = _customer_email)
        OR (b.entry_type = 'domain'
            AND lower(b.entry_value) = split_part(_customer_email, '@', 2))
      )
    ORDER BY (b.scope = 'org') DESC, (b.entry_type = 'email') DESC, b.created_at, b.id
    LIMIT 1;
    IF FOUND AND NOT coalesce(_blocklist_override, false) THEN
      RAISE EXCEPTION 'operator_booking_blocklisted' USING ERRCODE = 'P0001',
        DETAIL = jsonb_build_object(
          'scope', blocklist_match.scope,
          'entry_type', blocklist_match.entry_type,
          'entry_value', blocklist_match.entry_value
        )::text;
    END IF;
  END IF;

  IF NOT public.check_rate_limit(
    'booking.operator_create', 'rpc:' || _company_id::text || ':' || actor::text, 60, 3600
  ) THEN
    RAISE EXCEPTION 'operator_booking_rate_limited' USING ERRCODE = 'P0001';
  END IF;

  -- A1: no confirm deadline; the booking is confirmed below in the same
  -- transaction, so it is never visible as pending and never auto-releases.
  admission_key := gen_random_uuid()::text;
  BEGIN
    -- Location scope (20261215120000): the resolved location is now
    -- an admission input, not only a stamp applied afterwards, so a
    -- slot offered for one location cannot be admitted for another.
    result := public.create_public_booking_serialized_internal(
      _company_id, _service_id, _staff_id, ARRAY[_staff_id], _scheduled_at,
      _customer_name, _customer_email, _customer_phone, _notes, _party_size, answers,
      NULL, admission_key, NULL, NULL, 0, resolved_location
    );
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM IN ('slot_not_offered', 'That time is no longer available.') THEN
      RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
    END IF;
    RAISE;
  END;

  SELECT b.idempotency_key = admission_key, b.location_id, b.status, b.operation_version
  INTO newly_created, booking_location, booking_status, booking_version
  FROM public.bookings b WHERE b.company_id = _company_id AND b.id = (result->>'id')::uuid;

  IF newly_created THEN
    UPDATE public.bookings
    SET status = 'confirmed', confirm_deadline = NULL, location_id = resolved_location
    WHERE company_id = _company_id AND id = (result->>'id')::uuid
    RETURNING operation_version INTO booking_version;
    INSERT INTO public.booking_lifecycle_events (
      booking_id, company_id, actor_id, actor_kind, operation_id,
      previous_status, next_status, previous_version, next_version
    ) VALUES (
      (result->>'id')::uuid, _company_id, actor, 'operator',
      public.booking_lifecycle_event_operation_id((result->>'id')::uuid, booking_version),
      booking_status, 'confirmed'::public.booking_status,
      booking_version - 1, booking_version
    ) ON CONFLICT (operation_id) DO NOTHING;
  ELSIF (assigned_location IS NOT NULL AND booking_location IS DISTINCT FROM assigned_location)
     OR (_location_id IS NOT NULL AND booking_location IS DISTINCT FROM _location_id) THEN
    -- Dedup returned an existing booking outside the requested scope;
    -- never mutate it from this path.
    RAISE EXCEPTION 'operator_booking_slot_conflict' USING ERRCODE = 'PT409';
  END IF;

  result := result || jsonb_build_object(
    'status', CASE WHEN newly_created THEN 'confirmed' ELSE booking_status::text END,
    'location_id', CASE WHEN newly_created THEN resolved_location ELSE booking_location END,
    'source', 'operator'
  );

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (actor, 'booking.operator_admission', 'booking', (result->>'id')::uuid,
    jsonb_build_object(
      'company_id', _company_id, 'operation_id', _operation_id,
      'request_hash', request_hash, 'result', result,
      'created', coalesce(newly_created, false),
      'source', 'operator',
      'status', result->>'status',
      'location_id', result->'location_id',
      'blocklist_override', CASE
        WHEN blocklist_match.id IS NOT NULL AND coalesce(_blocklist_override, false)
        THEN jsonb_build_object(
          'reason', override_reason,
          'matched_entry_id', blocklist_match.id,
          'scope', blocklist_match.scope,
          'entry_type', blocklist_match.entry_type,
          'entry_value', blocklist_match.entry_value
        )
        ELSE NULL
      END
    ));
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admit_booking_for_operator(
  uuid, uuid, uuid, timestamptz, text, text, text, text, integer, jsonb, uuid, uuid, boolean, text
) TO authenticated;

-- ─── 10. Idempotency lookup carries location for the fingerprint ────
-- Body verbatim from 20261125050000 plus location_id, so the TS
-- replay fingerprint can refuse a key reused for another location
-- (the admission core already does under its lock).
CREATE OR REPLACE FUNCTION public.find_booking_by_idempotency_key(
  _company_id uuid,
  _idempotency_key text
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'scheduled_at', b.scheduled_at,
    'service_id', b.service_id,
    'party_size', COALESCE(b.party_size, 1),
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'customer_phone', b.customer_phone,
    'location_id', b.location_id,
    'created_at', b.created_at
  )
  FROM public.bookings b
  WHERE b.company_id = _company_id
    AND b.idempotency_key = _idempotency_key
    AND b.status NOT IN ('cancelled', 'no_show')
  LIMIT 1;
$$;
