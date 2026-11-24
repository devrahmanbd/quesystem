-- Admission hardening (2026-11-25) — implements the prioritized fix list
-- from the admission audit (~/workspace/que-core-first/admission-audit.md).
--
-- What changes, by finding:
--   * A1 (High) — direct PostgREST INSERT into bookings is revoked for
--     anon/authenticated and both insert policies are dropped, so creation
--     is RPC-only (create_public_booking_serialized / the series RPC
--     below). Enumeration BEFORE revoking (audit requirement): the only
--     SQL INSERTs into bookings in the whole chain are inside the
--     admission RPC definitions themselves (20260814090000, 20260825190000,
--     20261120010000, 20261125040000); no TypeScript file inserts into
--     bookings (repo-wide grep for .from("bookings").insert returns
--     nothing); no seed script inserts bookings (scripts/seed-dev-fixtures.sql
--     has no booking rows); the only TS write besides the RPCs is the
--     recurrence-linkage UPDATE, which uses the service-role client and
--     is removed by the series RPC in this same migration. The public
--     booking flow calls createPublicBooking -> the RPC, unchanged.
--     NOTE on the policy actually live: the chain's LAST writer of the
--     bookings insert policy is the July consolidation replay
--     (20260728092319 inlines 20260621170321), i.e. the loose
--     "bookings anon create" policy + a full GRANT INSERT TO anon —
--     NOT the tight 20260627041000 policy the audit cited. This migration
--     drops BOTH policies and revokes INSERT from anon and authenticated,
--     so the final state is RPC-only whichever policy was live.
--     No BEFORE INSERT trigger is added: the grant revoke is the
--     boundary, and a trigger would also block legitimate service-role
--     maintenance inserts.
--   * A4 (Medium) — the plan-quota lock is keyed on the CREATED month
--     (to_char(now(), 'YYYY-MM')), matching the counted month, and the
--     plan count excludes cancelled / no_show, like the evaluator's
--     daily/weekly caps. (The lock key changes from the scheduled month;
--     that is the fix, not a regression.)
--   * A6 (Medium) — the enforceable abuse checks move into the RPC:
--     que_check_booking_abuse() runs the blocklist
--     (is_email_blocklisted: global + org email/domain) and a DB-side
--     rate cap via check_rate_limit (10/hour per email per company;
--     100/hour per company when no email is supplied — a no-email
--     booking must not share one 10/hour company bucket). It runs ONCE
--     per external call (single wrapper / series RPC), never per
--     sibling. What CANNOT be enforced server-side: the IP-based bucket
--     (the RPC has no client IP) — the TS booking.create 10/hour/IP
--     bucket in createPublicBooking stays as the primary control for
--     the public path; direct-RPC callers bypass IP limiting but not
--     blocklist / per-email rate / availability / quota.
--   * A7/A16 (Medium) — the slot advisory lock is taken per target staff
--     id (sorted) and for BOTH dates the occupied (buffered) window
--     spans, in admission and in reschedule. A single-staff booking
--     inside one day takes exactly the old key, so the lock namespace
--     is unchanged for the common case.
--   * A8 (Medium) — the evaluator's non-collective overlap is computed
--     PER target staff member (no longer target_staff[1]), and an
--     existing booking counts against a member when the member is its
--     primary staff OR appears in its assigned_staff_ids (a collective
--     booking previously hid from the single-booking check when its
--     primary was a different team member). The collective branch gets
--     the same assigned_staff_ids widening.
--   * A9 (Medium) — series admission through ONE RPC:
--     create_public_booking_series() admits the parent + siblings
--     sequentially in one transaction, links each sibling to the parent
--     AT INSERT (new optional _recurrence_parent_id / _recurrence_index
--     on the internal admission function), and returns a per-sibling
--     outcome (admitted with id, or rejected with reason) instead of
--     silently dropping failures. A series retry with the parent's
--     idempotency key replays parent + siblings (derived keys); a
--     keyless retry collapses via the A11 dedup. cancel/reschedule
--     still do NOT touch siblings — that needs a series-semantics
--     product decision and is recorded as remaining, not faked here.
--     recurrence_rule is NOT interpreted by admission (it never was);
--     repeatCount/repeatIntervalDays drive the series and the rule
--     column stays display-only. The old TS Promise.all sibling loop
--     and its separate linkage UPDATE are deleted with this change.
--   * A10 (Low) — idempotency replay compares the full fingerprint
--     (service + time + party size + customer name/email/phone) and
--     expires keys 24h after the original booking was created
--     (IDEMPOTENCY_KEY_TTL_HOURS = 24 in
--     src/lib/confirm-release-config.ts; an expired key raises
--     'Idempotency key expired.' instead of silently re-booking).
--     A no_show/cancelled original does NOT replay: the retry books
--     anew, and because (company_id, idempotency_key) is unique the
--     re-booking takes a derived key (key || ':retry', walking the
--     chain to the latest re-booking) so a further retry replays the
--     re-booking instead of violating the constraint or inserting a
--     third row.
--   * A11 (Low) — a duplicate submission with a DIFFERENT key is deduped:
--     same company + service + staff + time + customer email (non-null)
--     + customer name, status not cancelled/no_show, returns the
--     existing booking (replay semantics). Rule recorded: a genuinely
--     different booking for the same slot must differ in customer name
--     or staff, or use a larger party size; bookings without an email
--     are not deduped (no stable customer identity).
--   * A2 (High) — reschedule recomputes confirm_deadline from the new
--     scheduled_at with the company's rule (deadline hours, floored at
--     now + 60m) and returns it.
--   * A3 (Medium) — reschedule and confirm take an optional
--     _expected_version (NULL = legacy, no check); on mismatch they
--     raise ERRCODE 40001. Confirm also locks the row (FOR UPDATE) and
--     its UPDATE carries a status = 'pending' predicate. The TS callers
--     read the current version server-side and pass it, so no client
--     change is needed.
--   * A12 (Low) — count_service_bookings excludes no_show as well as
--     cancelled, matching the evaluator. (The TS reorder — round-robin
--     before the overlap pre-check — is in src/lib/booking.functions.ts.)
--   * A13 (Low) — waitlist.party_size (default 1) so a refill books the
--     waiter's real party size instead of 1. The waitlist join is a
--     direct client insert, so the join page must start sending
--     party_size; until then the default 1 preserves current behaviour.
--   * A5 (Medium) — the no-op TS checkBookingQuota call is deleted in
--     src/lib/tenant-quotas.server.ts / booking.functions.ts; the RPC
--     plan check (fixed by A4) is the single monthly enforcement.
--     DECIDED default: a company with no subscription row (or a plan
--     with no limit) is UNLIMITED — enforcement stays a no-op for them.
--     enforceQuota(..., "bookings_per_month") is deliberately NOT wired
--     into admission: it counts without a lock (racy) and without a
--     status filter; the RPC check under the quota lock is the authority.
--   * A15 (Low) — createPublicBooking accepts an optional slug and
--     rejects a mismatched companyId (TS-side; the book page must start
--     sending the slug — frontend follow-up).
--
-- Structure: the admission body now lives in
-- create_public_booking_serialized_internal() (NO public grants — only
-- SECURITY DEFINER callers owned by the same role can execute it). The
-- public 14-arg create_public_booking_serialized() keeps its exact
-- signature and grants and delegates to it after the abuse check; the
-- series RPC calls the internal function per sibling. The availability
-- .local.sql assertion that the public admission function calls the
-- evaluator is updated to check the internal function instead.
--
-- No manager concept is introduced anywhere (owner + staff only).
-- Files-only migration; never applied by this change.

-- ─── A1. RPC-only booking creation ──────────────────────────────────────────
-- Drop both insert policies (the tight one from 20260627041000 and the
-- loose one replayed by the July consolidation files) and revoke INSERT
-- from anon/authenticated. service_role keeps its grant (maintenance /
-- seeds); the admission RPCs are SECURITY DEFINER and unaffected.

DROP POLICY IF EXISTS "bookings public create" ON public.bookings;
DROP POLICY IF EXISTS "bookings anon create" ON public.bookings;
REVOKE INSERT ON public.bookings FROM anon, authenticated;
DROP FUNCTION IF EXISTS public.booking_parent_matches(uuid, uuid, uuid, text);

-- ─── A13. Waitlist party size ───────────────────────────────────────────────

ALTER TABLE public.waitlist
  ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1
    CHECK (party_size >= 1);

-- ─── A12. Cap counts exclude no_show, like the evaluator ────────────────────

CREATE OR REPLACE FUNCTION public.count_service_bookings(_service_id uuid, _from timestamptz, _to timestamptz)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(count(*),0)::int FROM public.bookings
   WHERE service_id = _service_id
     AND scheduled_at >= _from AND scheduled_at < _to
     AND status NOT IN ('cancelled'::public.booking_status, 'no_show'::public.booking_status)
$$;

-- ─── A6. Abuse checks that live in the RPC ──────────────────────────────────
-- Internal helper: blocklist + DB-side rate cap, once per external call.
-- No public grants: only the SECURITY DEFINER admission entry points
-- (same owner) can execute it. Raises with the same generic messages
-- the TS path uses, so a blocklist hit is never distinguishable from
-- any other booking failure.

CREATE OR REPLACE FUNCTION public.que_check_booking_abuse(
  _company_id uuid,
  _customer_email text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _customer_email IS NOT NULL AND _customer_email <> '' THEN
    IF public.is_email_blocklisted(_customer_email, _company_id) THEN
      RAISE EXCEPTION 'Booking could not be completed. Please try again later.' USING ERRCODE = 'P0001';
    END IF;
    IF NOT public.check_rate_limit(
      'booking.create',
      'rpc:' || _company_id::text || ':' || lower(_customer_email),
      10, 3600
    ) THEN
      RAISE EXCEPTION 'Too many booking attempts. Please try again later.' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    -- No email identity: cap per company so one anonymous source cannot
    -- hammer a tenant, at a level above any legitimate no-email volume.
    IF NOT public.check_rate_limit(
      'booking.create',
      'rpc:' || _company_id::text || ':no-email',
      100, 3600
    ) THEN
      RAISE EXCEPTION 'Too many booking attempts. Please try again later.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.que_check_booking_abuse(uuid, text) FROM PUBLIC;

-- ─── A8. Evaluator overlap: every target member, both staff fields ──────────
-- Signature unchanged (CREATE OR REPLACE suffices). Only the overlap
-- section changes: the collective branch matches an existing booking when
-- ANY of its staff (primary or assigned) intersects the target set, and
-- the non-collective branch checks the party-sum PER target member
-- instead of only target_staff[1]. The rest of the body is verbatim
-- 20261125040000 (step 13 now reads: collective — any overlap on any
-- member of the target set blocks; otherwise the party-sum must fit on
-- EVERY target member).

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

REVOKE ALL ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_booking_slot_available_authoritative(uuid, uuid, uuid[], timestamptz, integer, uuid) TO anon, authenticated, service_role;

-- ─── Admission core (A4/A6/A7/A8/A10/A11/A16) ────────────────────────────────
-- The admission body lives in the INTERNAL function (no public grants).
-- The public 14-arg wrapper keeps its exact signature and grants and
-- runs the abuse check once, then delegates. The series RPC calls the
-- internal function once per sibling. Lock order inside one call:
-- config rows FOR SHARE -> quota lock (created month) -> slot locks
-- (sorted staff, ascending occupied dates) -> replay/dedup -> evaluator
-- -> plan count -> insert. The occupied window is computed from the
-- service row (duration + buffers; events use the raw window) before
-- the locks are taken, so the lock dates are the dates the window spans.

CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal(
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
  _recurrence_parent_id uuid DEFAULT NULL,
  _recurrence_index integer DEFAULT 0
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
  retry_key text;
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  lock_dates date[];
  staff_id_item uuid;
  lock_date date;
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
             b.customer_name, b.customer_email, b.customer_phone, b.created_at, b.status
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
         OR existing.customer_phone IS DISTINCT FROM _customer_phone THEN
        RAISE EXCEPTION 'Idempotency key already used for a different booking.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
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
    SELECT b.id, b.scheduled_at
    INTO existing
    FROM public.bookings b
    WHERE b.company_id = _company_id
      AND b.service_id = _service_id
      AND b.staff_id = _staff_id
      AND b.scheduled_at = _scheduled_at
      AND b.status NOT IN ('cancelled', 'no_show')
      AND lower(b.customer_email) = lower(_customer_email)
      AND b.customer_name IS NOT DISTINCT FROM _customer_name
    LIMIT 1;
    IF existing.id IS NOT NULL THEN
      RETURN jsonb_build_object('id', existing.id, 'scheduled_at', existing.scheduled_at);
    END IF;
  END IF;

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
    idempotency_key, confirm_deadline
  ) VALUES (
    booking_id, _company_id, _service_id, _staff_id, target_staff, COALESCE(_question_answers, '{}'::jsonb),
    _customer_name, NULLIF(_customer_email, ''), NULLIF(_customer_phone, ''), NULLIF(_notes, ''), _scheduled_at,
    _party_size, 'pending', _customer_account_id, _recurrence_index, _recurrence_parent_id,
    _idempotency_key, _confirm_deadline
  );

  RETURN jsonb_build_object('id', booking_id, 'scheduled_at', _scheduled_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized_internal(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, uuid, integer) FROM PUBLIC;

-- ─── Public admission wrapper — same 14-arg signature and grants ───────────
-- Runs the abuse checks once, then delegates to the internal function.
-- Existing callers (public booking server fn, waitlist refill) are unchanged.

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
BEGIN
  PERFORM public.que_check_booking_abuse(_company_id, _customer_email);
  RETURN public.create_public_booking_serialized_internal(
    _company_id, _service_id, _staff_id, _assigned_staff_ids, _scheduled_at,
    _customer_name, _customer_email, _customer_phone, _notes, _party_size,
    _question_answers, _customer_account_id, _idempotency_key, _confirm_deadline
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz) TO anon, authenticated, service_role;

-- ─── A9. Series admission — one RPC, per-sibling outcomes ───────────────────
-- Admits the parent + siblings sequentially in ONE transaction. Each
-- sibling runs in its own savepoint: a rejected sibling is recorded with
-- its reason and the series continues; the parent is returned regardless
-- of how many siblings failed (the caller sees every outcome — nothing
-- is silently dropped). Siblings are linked to the parent AT INSERT.
-- Sibling times step in fixed 24h multiples, exactly as the old TS loop
-- did (slotStart + i * interval * 86_400_000); sibling confirm deadlines
-- are recomputed from the sibling time with the company rule. The abuse
-- check runs once for the whole series, not per sibling.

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
  _repeat_interval_days integer DEFAULT 7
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
    NULL, 0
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
        parent_id, i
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
    'recurrence', jsonb_build_object(
      'admitted', admitted_count, 'rejected', rejected_count, 'siblings', siblings
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking_series(uuid, uuid, uuid, uuid[], timestamptz, text, text, text, text, integer, jsonb, uuid, text, timestamptz, integer, integer) TO anon, authenticated, service_role;

-- ─── A2/A3/A7/A16. Reschedule — version check, recomputed deadline ──────────
-- Signature change (new optional _expected_version) requires DROP first;
-- callers passing two arguments keep working through the default.
-- The row lock is taken first, then the widened slot locks (per target
-- staff, both occupied dates), then the evaluator. The confirm deadline
-- is recomputed from the NEW time with the company rule (deadline hours,
-- floored at now + 60m) so the sweep can no longer release a booking
-- that was just moved. The UPDATE returns the post-bump version.

DROP FUNCTION IF EXISTS public.reschedule_booking_by_management_token(uuid, timestamptz);

CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token(
  _token uuid,
  _scheduled_at timestamptz,
  _expected_version integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  window_hours integer;
  new_start timestamptz := _scheduled_at;
  deadline_hours integer := 24;
  new_deadline timestamptz;
  new_version integer;
  target_staff uuid[];
  slot_end timestamptz;
  occupied_start timestamptz;
  occupied_end timestamptz;
  lock_dates date[];
  staff_id_item uuid;
  lock_date date;
BEGIN
  SELECT bk.id, bk.scheduled_at, bk.status, bk.operation_version, bk.company_id, bk.service_id, bk.staff_id,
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

  -- A3: optimistic concurrency, matching the versioned operator path.
  -- NULL keeps the legacy behaviour for callers that do not pass a version.
  IF _expected_version IS NOT NULL AND _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_reschedule_conflict' USING ERRCODE = '40001';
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

  -- A7/A16: slot locks for every staff on the booking and both dates the
  -- occupied (buffered) window spans, in deterministic order.
  target_staff := ARRAY(
    SELECT DISTINCT value FROM unnest(
      COALESCE(b.assigned_staff_ids, ARRAY[b.staff_id]::uuid[])
    ) AS value ORDER BY value
  );
  IF NOT (b.staff_id = ANY(target_staff)) THEN
    target_staff := ARRAY(
      SELECT value FROM unnest(target_staff || b.staff_id) AS value ORDER BY value
    );
  END IF;
  slot_end := new_start + make_interval(mins => COALESCE(b.duration_minutes, 30));
  occupied_start := new_start - make_interval(mins => COALESCE(b.buffer_before_min, 0));
  occupied_end := slot_end + make_interval(mins => COALESCE(b.buffer_after_min, 0));
  lock_dates := ARRAY(
    SELECT DISTINCT d FROM unnest(ARRAY[occupied_start::date, occupied_end::date]) AS d ORDER BY d
  );
  FOREACH staff_id_item IN ARRAY target_staff LOOP
    FOREACH lock_date IN ARRAY lock_dates LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(
        'que:slot:' || b.company_id::text || ':' || staff_id_item::text || ':' || lock_date::text, 0
      ));
    END LOOP;
  END LOOP;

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

  -- A2: the deadline follows the NEW appointment (same rule as admission:
  -- scheduled minus the company deadline hours, floored at now + 60m).
  SELECT COALESCE(c.confirm_deadline_hours, 24) INTO deadline_hours
  FROM public.companies c WHERE c.id = b.company_id;
  new_deadline := GREATEST(
    new_start - make_interval(hours => deadline_hours),
    now() + interval '60 minutes'
  );

  UPDATE public.bookings
  SET scheduled_at = new_start, status = 'pending', confirm_deadline = new_deadline, updated_at = now()
  WHERE id = b.id
  RETURNING operation_version INTO new_version;

  RETURN jsonb_build_object('ok', true, 'booking_id', b.id, 'confirm_deadline', new_deadline, 'operation_version', new_version);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reschedule_booking_by_management_token(uuid, timestamptz, integer) TO anon, authenticated;

-- ─── A3. Confirm — row lock, version check, status predicate ────────────────
-- Signature change (new optional _expected_version) requires DROP first.
-- An already-confirmed booking still replays ok WITHOUT a version check
-- (idempotent confirm must not conflict with itself).

DROP FUNCTION IF EXISTS public.confirm_booking_by_management_token(uuid);

CREATE OR REPLACE FUNCTION public.confirm_booking_by_management_token(
  _token uuid,
  _expected_version integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  updated_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('que:booking-confirm:' || _token::text, 0));
  SELECT bk.id, bk.status, bk.operation_version, bk.confirm_deadline
  INTO b
  FROM public.bookings bk
  WHERE bk.management_token = _token
  FOR UPDATE;

  IF b.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF b.status = 'confirmed' THEN
    RETURN jsonb_build_object('ok', true, 'already_confirmed', true, 'booking_id', b.id);
  END IF;
  IF b.status <> 'pending' THEN
    RAISE EXCEPTION 'Booking cannot be confirmed.';
  END IF;
  IF b.confirm_deadline IS NOT NULL AND now() > b.confirm_deadline THEN
    RAISE EXCEPTION 'Confirmation deadline has passed.';
  END IF;
  IF _expected_version IS NOT NULL AND _expected_version <> b.operation_version THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = '40001';
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed', updated_at = now()
  WHERE id = b.id AND status = 'pending';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'booking_confirm_conflict' USING ERRCODE = '40001';
  END IF;

  RETURN jsonb_build_object('ok', true, 'already_confirmed', false, 'booking_id', b.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_booking_by_management_token(uuid, integer) TO anon, authenticated;

-- ─── Booking lookup by token now also returns operation_version ─────────────
-- The TS reschedule/confirm callers read the current version server-side
-- and pass it as _expected_version, so no client change is needed.
-- Signature unchanged; CREATE OR REPLACE preserves the existing grants.

CREATE OR REPLACE FUNCTION public.booking_by_management_token(_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'scheduled_at', b.scheduled_at,
    'status', b.status,
    'operation_version', b.operation_version,
    'customer_name', b.customer_name,
    'customer_email', b.customer_email,
    'party_size', b.party_size,
    'notes', b.notes,
    'company_id', b.company_id,
    'service_id', b.service_id,
    'staff_id', b.staff_id,
    'confirm_deadline', b.confirm_deadline,
    'service', jsonb_build_object(
      'name', s.name,
      'duration_minutes', s.duration_minutes,
      'cancellation_window_hours', s.cancellation_window_hours,
      'min_notice_minutes', s.min_notice_minutes,
      'booking_window_days', s.booking_window_days,
      'is_event', s.is_event
    ),
    'staff', jsonb_build_object('display_name', st.display_name),
    'company', jsonb_build_object('name', c.name, 'slug', c.slug, 'timezone', c.timezone)
  )
  FROM public.bookings b
  LEFT JOIN public.services s ON s.id = b.service_id
  LEFT JOIN public.staff_members st ON st.id = b.staff_id
  JOIN public.companies c ON c.id = b.company_id
  WHERE b.management_token = _token
  LIMIT 1;
$$;

-- ─── A10. Idempotency lookup: full fingerprint + no_show exclusion ──────────
-- Returns the fields the TS pre-check compares (service, time, party,
-- customer identity, creation time for the 24h TTL). A no_show original
-- is not returned, so a retry falls through to admission instead of
-- replaying a booking that did not happen. Signature unchanged.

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
    'created_at', b.created_at
  )
  FROM public.bookings b
  WHERE b.company_id = _company_id
    AND b.idempotency_key = _idempotency_key
    AND b.status NOT IN ('cancelled', 'no_show')
  LIMIT 1;
$$;
