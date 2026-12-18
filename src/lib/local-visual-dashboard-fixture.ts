/**
 * Local visual-regression fixture.
 *
 * This module is intentionally inert in production. It is activated only by
 * Vite development mode plus the `?queVisualFixture=populated` query parameter.
 * The authenticated route only admits this query in development; Vite compiles
 * `import.meta.env.DEV` to false in production. The fixture never calls a server
 * function, exposes a production route, or supplies mutable IDs.
 */
import type { DecisionRunSheetRow } from "@/lib/decision-deck";
import type { PersonaContextEnvelope } from "@/lib/persona-context";
import type { WorkspaceAccessResult } from "@/lib/workspace-access.functions";

export const LOCAL_VISUAL_FIXTURE_QUERY = "queVisualFixture";
export const LOCAL_VISUAL_FIXTURE_VALUE = "populated";

/**
 * Router state is available during both SSR and browser rendering. Route
 * components use this helper instead of `window.location` so the development
 * fixture cannot start a live server query during SSR before hydration sees
 * the same query string. `import.meta.env.DEV` compiles to false in a
 * production build, so an arbitrary production query parameter stays inert.
 */
export function isLocalVisualDashboardFixtureSearch(search: unknown) {
  if (!import.meta.env.DEV || !search || typeof search !== "object") return false;
  return (
    (search as Record<string, unknown>)[LOCAL_VISUAL_FIXTURE_QUERY] === LOCAL_VISUAL_FIXTURE_VALUE
  );
}

export function isLocalVisualDashboardFixture() {
  if (!import.meta.env.DEV || typeof window === "undefined") return false;
  return isLocalVisualDashboardFixtureSearch(
    Object.fromEntries(new URLSearchParams(window.location.search).entries()),
  );
}

export const LOCAL_VISUAL_WORKSPACE_ACCESS: WorkspaceAccessResult = {
  status: "ready",
  roles: ["owner"],
};

/**
 * Development-only permission envelope for visual regression. This list mirrors
 * the owner destinations rendered in the local fixture and is never evaluated
 * in a production build because `isLocalVisualDashboardFixture` is DEV-only.
 */
export const LOCAL_VISUAL_OWNER_PERMISSIONS = [
  "bookings.view",
  "bookings.create",
  "bookings.edit",
  "bookings.cancel",
  "calendar.view",
  "services.manage",
  "staff.manage",
  "workspace.manage",
  "locations.manage",
  "analytics.view",
  "cms.manage",
  "communications.manage",
  "developer_keys.manage",
  "pages.manage",
  "reliability.view",
  "newsletter.manage",
  "forms.manage",
  "embeds.manage",
];

/**
 * Local-only authority-shaped envelope for the populated visual fixture. It is
 * deliberately non-customer-authorized, has no production identity, and exists
 * only to prevent an irrelevant deferred authority read during local captures.
 */
export const LOCAL_VISUAL_PERSONA_CONTEXT: PersonaContextEnvelope = {
  persona: "manage",
  companyId: "00000000-0000-4000-8000-000000000000",
  companyName: "Atlas Preview Workspace",
  customerEmail: null,
  appointmentCount: 0,
  authorized: false,
  partial: false,
  checkedAt: "2026-08-22T00:00:00.000Z",
};

function inHours(hours: number) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

/** Today (UTC, the fixture timezone) at a fixed daytime hour. */
function atHour(hour: number, minute = 0) {
  const day = new Date();
  day.setUTCHours(hour, minute, 0, 0);
  return day.toISOString();
}

const runSheet: DecisionRunSheetRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    customerName: "Preview customer A",
    scheduledAt: inHours(0.5),
    status: "pending",
    operationVersion: 1,
    serviceName: "Strategy session",
    durationMinutes: 45,
    staffDisplayName: "Mira Shah",
    staffId: "00000000-0000-4000-8000-000000000101",
    locationId: "00000000-0000-4000-8000-000000000201",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    customerName: "Preview customer B",
    scheduledAt: inHours(1),
    status: "confirmed",
    operationVersion: 1,
    serviceName: "Product consult",
    durationMinutes: 30,
    staffDisplayName: "Ellis Park",
    staffId: "00000000-0000-4000-8000-000000000102",
    locationId: "00000000-0000-4000-8000-000000000201",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    customerName: "Preview customer C",
    scheduledAt: inHours(2),
    status: "confirmed",
    operationVersion: 1,
    serviceName: "Implementation review",
    durationMinutes: 60,
    staffDisplayName: "Mira Shah",
    staffId: "00000000-0000-4000-8000-000000000101",
    locationId: "00000000-0000-4000-8000-000000000201",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    customerName: "Preview customer D",
    scheduledAt: inHours(3),
    status: "confirmed",
    operationVersion: 1,
    serviceName: "Studio session",
    durationMinutes: 60,
    staffDisplayName: "June Okafor",
    staffId: "00000000-0000-4000-8000-000000000103",
    locationId: "00000000-0000-4000-8000-000000000201",
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    customerName: "Preview customer E",
    scheduledAt: inHours(6),
    status: "pending",
    operationVersion: 1,
    serviceName: "Follow-up review",
    durationMinutes: 30,
    staffDisplayName: "Ellis Park",
    staffId: "00000000-0000-4000-8000-000000000102",
    locationId: "00000000-0000-4000-8000-000000000201",
  },
];

export const LOCAL_VISUAL_DECISION_DECK = {
  companyName: "Atlas Preview Workspace",
  companySlug: "atlas-preview",
  companyTimezone: "UTC",
  // The fixture is a UTC specimen of today: the viewed day is the current
  // UTC calendar date and the sheet rows are in-hours offsets from now.
  viewedDay: new Date().toISOString().slice(0, 10),
  isToday: true,
  priority: "awaiting-confirmation" as const,
  awaitingCount: 2,
  oldestPendingAt: inHours(-2),
  hasConflict: false,
  conflictRows: [],
  isEmpty: false,
  appointmentsCount: 5,
  dayStatusCounts: { pending: 2, confirmed: 3, completed: 2, cancelled: 1, no_show: 0 },
  releasedCount: 1,
  cancelledRows: [
    {
      id: "00000000-0000-4000-8000-000000000006",
      customerName: "Preview customer F",
      scheduledAt: atHour(12, 0),
      status: "cancelled" as const,
      operationVersion: 2,
      serviceName: "Product consult",
      durationMinutes: 30,
      staffDisplayName: "June Okafor",
      staffId: "00000000-0000-4000-8000-000000000103",
      locationId: "00000000-0000-4000-8000-000000000201",
    },
  ],
  cancelledTruncated: false,
  cancelledTotal: 1,
  waitingCount: 2,
  waitingTotal: 2,
  waitlistTruncated: false,
  waitingRows: [
    {
      id: "00000000-0000-4000-8000-000000000701",
      customerName: "Preview customer G",
      preferredFrom: inHours(1),
      preferredTo: inHours(5),
    },
    {
      id: "00000000-0000-4000-8000-000000000702",
      customerName: "Preview customer H",
      preferredFrom: inHours(5),
      preferredTo: inHours(9),
    },
  ],
  reminderFailedCount: 0,
  reminderFailedRows: [],
  nextUpcomingAt: runSheet[0].scheduledAt,
  nextUpcomingStatus: "pending" as const,
  hasAnyBookings: true,
  nextConfirmedAt: runSheet[1].scheduledAt,
  runSheet,
  partial: false,
  primaryFailed: false,
  sheetFailed: false,
  fetchedAt: new Date().toISOString(),
};

// Bookings directory specimen (Task 4): five rows spanning the real
// lifecycle statuses so every status pill and the Recover action render,
// with distinct short references, contact lines, and persisted-total fees
// in the fixture company currency (USD). Specimen data only.
const LOCAL_VISUAL_BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "confirmed",
  "no_show",
  "completed",
] as const;
const LOCAL_VISUAL_BOOKING_FEES_CENTS = [9500, 6500, 14000, 9500, 6500];
const LOCAL_VISUAL_BOOKING_STAFF_IDS: Record<string, string> = {
  "Mira Shah": "00000000-0000-4000-8000-000000000501",
  "Ellis Park": "00000000-0000-4000-8000-000000000502",
  "June Okafor": "00000000-0000-4000-8000-000000000503",
};
export const LOCAL_VISUAL_BOOKINGS = runSheet.map((row, index) => ({
  id: `${["a1b2c3", "d4e5f6", "071829", "3a4b5c", "6d7e8f"][index]}00-0000-4000-8000-00000000000${index + 1}`,
  scheduled_at: row.scheduledAt,
  created_at: inHours(-24 * (index + 1)),
  status: LOCAL_VISUAL_BOOKING_STATUSES[index],
  operation_version: 1,
  party_size: 1,
  total_cents: LOCAL_VISUAL_BOOKING_FEES_CENTS[index],
  location_id: "00000000-0000-4000-8000-000000000601",
  // Staff ids mirror LOCAL_VISUAL_STAFF below (declared later in the
  // module, so the ids are spelled out here to avoid a TDZ reference).
  staff_id: LOCAL_VISUAL_BOOKING_STAFF_IDS[row.staffDisplayName ?? ""] ?? null,
  assigned_staff_ids: [LOCAL_VISUAL_BOOKING_STAFF_IDS[row.staffDisplayName ?? ""] ?? ""],
  assigned_staff: [
    {
      id: LOCAL_VISUAL_BOOKING_STAFF_IDS[row.staffDisplayName ?? ""] ?? "",
      display_name: row.staffDisplayName,
    },
  ],
  customer_name: `Preview customer ${String.fromCharCode(65 + index)}`,
  customer_email: `preview-${index + 1}@example.test`,
  customer_phone: `+1 555 010 000${index + 1}`,
  question_answers: null,
  service: row.serviceName
    ? { name: row.serviceName, duration_minutes: row.durationMinutes }
    : null,
  staff: row.staffDisplayName ? { display_name: row.staffDisplayName } : null,
}));

/**
 * Phase 7.1 fixture data deliberately contains no raw recipient, message,
 * provider, credential, template, action-token, or mutable operation value.
 */
export const LOCAL_VISUAL_COMMUNICATION_INTENTS = [
  {
    id: "00000000-0000-4000-8000-000000000201",
    company_id: "00000000-0000-4000-8000-000000000000",
    booking_id: "00000000-0000-4000-8000-000000000001",
    lifecycle_kind: "booking_created" as const,
    booking_operation_version: 1,
    recipient_class: "booking_participants" as const,
    status: "delivery_disabled" as const,
    reason_code: "outbound_delivery_not_enabled" as const,
    provenance: "booking_lifecycle_trigger" as const,
    created_at: inHours(-2),
  },
  {
    id: "00000000-0000-4000-8000-000000000202",
    company_id: "00000000-0000-4000-8000-000000000000",
    booking_id: "00000000-0000-4000-8000-000000000002",
    lifecycle_kind: "booking_rescheduled" as const,
    booking_operation_version: 2,
    recipient_class: "booking_participants" as const,
    status: "delivery_disabled" as const,
    reason_code: "outbound_delivery_not_enabled" as const,
    provenance: "booking_lifecycle_trigger" as const,
    created_at: inHours(-1),
  },
];

/**
 * Phase 8 fixture data deliberately has no raw secret, digest, usable endpoint,
 * scope, webhook target, customer identity, or mutable operation value.
 */
export const LOCAL_VISUAL_GOVERNED_DEVELOPER_KEYS = [
  {
    id: "00000000-0000-4000-8000-000000000301",
    company_id: "00000000-0000-4000-8000-000000000000",
    label: "Local integration review",
    key_prefix: "que_dev_" as const,
    environment: "test" as const,
    status: "issuance_disabled" as const,
    reason_code: "public_api_not_enabled" as const,
    operation_version: 1,
    created_at: inHours(-3),
    revoked_at: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000302",
    company_id: "00000000-0000-4000-8000-000000000000",
    label: "Retired test credential",
    key_prefix: "que_dev_" as const,
    environment: "test" as const,
    status: "revoked" as const,
    reason_code: "operator_revoked" as const,
    operation_version: 2,
    created_at: inHours(-24),
    revoked_at: inHours(-1),
  },
];

/**
 * Phase 9 fixture data is aggregate recovery evidence only. It includes no
 * backup location, storage credential, WAL segment, database name, restore
 * target, drill log, alert destination, or operation identifier.
 */
export const LOCAL_VISUAL_GOVERNED_DR_HEALTH = {
  overallState: "unknown" as const,
  tiers: [
    {
      tier: "tier_1" as const,
      rpo_target_seconds: 900,
      rto_target_seconds: 3600,
      backup_evidence_state: "current" as const,
      last_backup_age_seconds: 540,
      backup_rpo_compliant: true,
      wal_evidence_state: "unknown" as const,
      wal_gap_seconds: null,
      wal_last_archived_age_seconds: null,
      wal_compliant: false,
      drill_evidence_state: "verified" as const,
      last_verified_drill_at: inHours(-24),
      last_drill_duration_seconds: 1240,
      last_drill_rto_compliant: true,
      overall_state: "unknown" as const,
      observed_at: inHours(0),
    },
    {
      tier: "tier_2" as const,
      rpo_target_seconds: 3600,
      rto_target_seconds: 14400,
      backup_evidence_state: "stale" as const,
      last_backup_age_seconds: 7200,
      backup_rpo_compliant: false,
      wal_evidence_state: "current" as const,
      wal_gap_seconds: 300,
      wal_last_archived_age_seconds: 300,
      wal_compliant: true,
      drill_evidence_state: "not_recorded" as const,
      last_verified_drill_at: null,
      last_drill_duration_seconds: null,
      last_drill_rto_compliant: null,
      overall_state: "breach" as const,
      observed_at: inHours(0),
    },
    {
      tier: "tier_3" as const,
      rpo_target_seconds: 86400,
      rto_target_seconds: 86400,
      backup_evidence_state: "unknown" as const,
      last_backup_age_seconds: null,
      backup_rpo_compliant: false,
      wal_evidence_state: "unknown" as const,
      wal_gap_seconds: null,
      wal_last_archived_age_seconds: null,
      wal_compliant: false,
      drill_evidence_state: "overdue_or_stale" as const,
      last_verified_drill_at: inHours(-24 * 120),
      last_drill_duration_seconds: 72000,
      last_drill_rto_compliant: true,
      overall_state: "unknown" as const,
      observed_at: inHours(0),
    },
  ],
  drills: [
    {
      id: "00000000-0000-4000-8000-000000000401",
      tier: "tier_1" as const,
      drill_type: "monthly" as const,
      status: "success" as const,
      completed_at: inHours(-24),
      duration_seconds: 1240,
      rto_target_seconds: 3600,
      rto_compliant: true,
    },
    {
      id: "00000000-0000-4000-8000-000000000402",
      tier: "tier_2" as const,
      drill_type: "monthly" as const,
      status: "failure" as const,
      completed_at: inHours(-24 * 7),
      duration_seconds: 7200,
      rto_target_seconds: 14400,
      rto_compliant: true,
    },
  ],
};

/**
 * P1 visual data is deliberately aggregate-only. It has no booking ids,
 * customers, reminder destinations, provider signals, or task text.
 */
export const LOCAL_VISUAL_BOOKING_OPERATIONS = {
  lifecycle: {
    status: "ok" as const,
    unavailableReason: null,
    recent: [
      { occurredAt: inHours(-1), status: "confirmed" as const },
      { occurredAt: inHours(-4), status: "pending" as const },
      { occurredAt: inHours(-8), status: "completed" as const },
    ],
  },
  reminders: {
    status: "ok" as const,
    unavailableReason: null,
    scheduledSoon: 3,
    pending: 3,
    sent: 2,
    failed: 0,
    suppressed: 1,
    cancelled: 0,
    total: 6,
    bookingsWithReminders: 4,
    capped: false,
    earliestScheduledAt: inHours(2),
    windowHours: 48,
  },
  followUps: {
    status: "ok" as const,
    unavailableReason: null,
    open: 4,
    urgent: 2,
    overdue: 1,
    byKind: {
      noshow_recovery: 1,
      rebook_declined: 1,
      first_visit_welcome: 0,
      confirm_pending: 1,
      review_request: 0,
      general: 1,
    },
  },
  partial: false,
  fetchedAt: new Date().toISOString(),
};

/**
 * Development-only owner scenario for the Recovery workspace. It supplies no
 * mutable identifiers, delivery targets, or provider state and is inert in a
 * production build.
 */
export const LOCAL_VISUAL_RECOVERY_QUEUE = {
  tasks: [
    {
      id: "00000000-0000-4000-8000-000000000101",
      kind: "noshow_recovery" as const,
      title: "Follow up on a missed strategy session",
      description: "Confirm whether the customer needs a new time before the day closes.",
      priority: 0 as const,
      status: "open" as const,
      dueAt: inHours(-2),
      createdAt: inHours(-6),
    },
    {
      id: "00000000-0000-4000-8000-000000000102",
      kind: "confirm_pending" as const,
      title: "Resolve an unanswered confirmation",
      description: "Review the booking record and choose the documented next step.",
      priority: 1 as const,
      status: "in_progress" as const,
      dueAt: inHours(1),
      createdAt: inHours(-3),
    },
    {
      id: "00000000-0000-4000-8000-000000000103",
      kind: "rebook_declined" as const,
      title: "Review a declined booking request",
      description: null,
      priority: 2 as const,
      status: "open" as const,
      dueAt: inHours(18),
      createdAt: inHours(-1),
    },
  ],
  openCount: 3,
  urgentCount: 2,
  overdueCount: 1,
  fetchedAt: new Date().toISOString(),
};

/**
 * Populated directory fixtures for the Stitch visual round (Home, Calendar,
 * Customers, Services, Team). Preview-only specimen data: example.test
 * contacts, zeroed ids, no mutable authority. These branches exist so the
 * preview renders populated states instead of skeletons/errors; production
 * builds compile the fixture out entirely.
 */
export const LOCAL_VISUAL_STAFF = [
  {
    id: "00000000-0000-4000-8000-000000000501",
    display_name: "Mira Shah",
    title: "Workspace Owner · Practitioner",
    bio: "Strategy and implementation sessions.",
    avatar_url: null,
    sort_order: 0,
    location_id: "00000000-0000-4000-8000-000000000601",
    user_id: "00000000-0000-4000-8000-000000000900",
  },
  {
    id: "00000000-0000-4000-8000-000000000502",
    display_name: "Ellis Park",
    title: "Senior Practitioner",
    bio: "Product consults and follow-up reviews.",
    avatar_url: null,
    sort_order: 1,
    location_id: "00000000-0000-4000-8000-000000000601",
    user_id: "00000000-0000-4000-8000-000000000901",
  },
  {
    id: "00000000-0000-4000-8000-000000000503",
    display_name: "June Okafor",
    title: "Practitioner",
    bio: "Studio sessions.",
    avatar_url: null,
    sort_order: 2,
    location_id: "00000000-0000-4000-8000-000000000601",
    user_id: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000504",
    display_name: "Theo Lindqvist",
    title: "Front Desk Coordinator",
    bio: "Operations only.",
    avatar_url: null,
    sort_order: 3,
    location_id: "00000000-0000-4000-8000-000000000601",
    user_id: null,
  },
];

export const LOCAL_VISUAL_LOCATIONS = [
  { id: "00000000-0000-4000-8000-000000000601", name: "Preview Studio" },
];

export const LOCAL_VISUAL_COMPANY = {
  id: "00000000-0000-4000-8000-000000000000",
  name: "Atlas Preview Workspace",
  slug: "atlas-preview",
  owner_id: "00000000-0000-4000-8000-000000000900",
  default_currency: "USD",
  timezone: "UTC",
};

const serviceBase = {
  description: null as string | null,
  sort_order: 0,
  buffer_before_min: 0,
  capacity: 1,
  is_recurring: false,
  recurrence_rule: null,
  cancellation_window_hours: 24,
  min_notice_minutes: 0,
  booking_window_days: 60,
  is_event: false,
  event_start_at: null,
  event_end_at: null,
  allow_group: false,
  max_party_size: 1,
  assignment_mode: "single" as const,
  daily_booking_cap: 0,
  weekly_booking_cap: 0,
  booking_questions: [],
  deposit_amount_cents: 0,
  deposit_percent: 0,
};

export const LOCAL_VISUAL_SERVICES = [
  {
    ...serviceBase,
    id: "00000000-0000-4000-8000-000000000401",
    name: "Strategy session",
    description: "Consultations",
    duration_minutes: 45,
    price_cents: 9500,
    is_active: true,
    buffer_after_min: 15,
    deposit_amount_cents: 2500,
    assigned_staff_ids: [
      LOCAL_VISUAL_STAFF[0].id,
      LOCAL_VISUAL_STAFF[1].id,
      LOCAL_VISUAL_STAFF[2].id,
    ],
  },
  {
    ...serviceBase,
    id: "00000000-0000-4000-8000-000000000402",
    name: "Product consult",
    description: "Consultations",
    duration_minutes: 30,
    price_cents: 6500,
    is_active: true,
    buffer_after_min: 10,
    deposit_amount_cents: 2000,
    assigned_staff_ids: [LOCAL_VISUAL_STAFF[0].id, LOCAL_VISUAL_STAFF[1].id],
  },
  {
    ...serviceBase,
    id: "00000000-0000-4000-8000-000000000403",
    name: "Studio session",
    description: "Studio sessions",
    duration_minutes: 60,
    price_cents: 14000,
    is_active: true,
    buffer_after_min: 15,
    deposit_percent: 50,
    assigned_staff_ids: [
      LOCAL_VISUAL_STAFF[0].id,
      LOCAL_VISUAL_STAFF[1].id,
      LOCAL_VISUAL_STAFF[2].id,
    ],
  },
  {
    ...serviceBase,
    id: "00000000-0000-4000-8000-000000000404",
    name: "Express check-in",
    description: "Follow-ups",
    duration_minutes: 15,
    price_cents: 3500,
    is_active: false,
    buffer_after_min: 5,
    assigned_staff_ids: [LOCAL_VISUAL_STAFF[1].id],
  },
];

function fixtureCustomer(
  index: number,
  bookingCount: number,
  lastServiceName: string,
  lastStaffName: string,
  statusCounts: Record<string, number>,
) {
  const letter = String.fromCharCode(65 + index);
  return {
    key: `email:preview-${index + 1}@example.test`,
    displayName: `Preview customer ${letter}`,
    email: `preview-${index + 1}@example.test`,
    phone: `+1 416 555 010${index}`,
    bookingCount,
    visitCount: statusCounts.completed ?? 0,
    firstBookingAt: inHours(-24 * 60),
    lastBookingAt: inHours(index + 1),
    firstVisitAt: inHours(-24 * 60),
    lastVisitAt: inHours(-24 * (index + 2)),
    nextBookingAt: inHours(index + 1),
    upcomingCount: 1,
    statusCounts,
    lastServiceName,
    lastStaffName,
    hasAccount: index % 2 === 0,
    recentBookings: [
      {
        id: `00000000-0000-4000-8000-00000000010${index}`,
        scheduledAt: inHours(index + 1),
        status: "confirmed",
        serviceName: lastServiceName,
        staffName: lastStaffName,
      },
      {
        id: `00000000-0000-4000-8000-00000000011${index}`,
        scheduledAt: inHours(-24 * (index + 2)),
        status: "completed",
        serviceName: lastServiceName,
        staffName: lastStaffName,
      },
    ],
  };
}

export const LOCAL_VISUAL_CUSTOMERS = {
  linked: true as const,
  scope: "company" as const,
  customers: [
    fixtureCustomer(0, 8, "Strategy session", "Mira Shah", {
      completed: 6,
      confirmed: 1,
      pending: 1,
    }),
    fixtureCustomer(1, 12, "Product consult", "Ellis Park", { completed: 10, confirmed: 2 }),
    fixtureCustomer(2, 3, "Implementation review", "Mira Shah", { completed: 2, confirmed: 1 }),
    fixtureCustomer(3, 2, "Studio session", "June Okafor", { completed: 1, no_show: 1 }),
    fixtureCustomer(4, 5, "Follow-up review", "Ellis Park", { completed: 4, pending: 1 }),
  ],
};

/** Calendar rows derived from the same run sheet the deck shows. */
export const LOCAL_VISUAL_CALENDAR = {
  timezone: "UTC",
  from: atHour(0),
  to: atHour(23, 59),
  rows: runSheet.map((row) => ({
    id: row.id,
    scheduled_at: row.scheduledAt,
    status: row.status,
    customer_name: row.customerName,
    customer_email: null,
    customer_phone: null,
    question_answers: null,
    created_at: row.scheduledAt,
    operation_version: 1,
    party_size: 1,
    total_cents: 0,
    location_id: "00000000-0000-4000-8000-000000000601",
    staff_id:
      LOCAL_VISUAL_STAFF.find((person) => person.display_name === row.staffDisplayName)?.id ?? null,
    assigned_staff_ids: [
      LOCAL_VISUAL_STAFF.find((person) => person.display_name === row.staffDisplayName)?.id ?? "",
    ],
    assigned_staff: [
      {
        id:
          LOCAL_VISUAL_STAFF.find((person) => person.display_name === row.staffDisplayName)?.id ??
          "",
        display_name: row.staffDisplayName,
      },
    ],
    service: { name: row.serviceName, duration_minutes: row.durationMinutes },
    staff: { display_name: row.staffDisplayName },
  })),
  total: runSheet.length,
  returned: runSheet.length,
  truncated: false,
  truncatedDays: [] as string[],
};

/**
 * Populated analytics for the visual fixture, shaped exactly like
 * getOwnerBookingReport: service breakdown is today and reconciles with
 * today's total (3+2+2+1 = 8); the trend carries the last 7 days.
 */
export const LOCAL_VISUAL_BOOKING_REPORT = {
  timezone: "UTC",
  locations: [{ id: "00000000-0000-4000-8000-000000000201", name: "Atlas Preview" }],
  staff: [
    { id: "00000000-0000-4000-8000-000000000101", name: "Mira Shah" },
    { id: "00000000-0000-4000-8000-000000000102", name: "Ellis Park" },
    { id: "00000000-0000-4000-8000-000000000103", name: "June Okafor" },
  ],
  today: {
    label: "selected",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    startIso: atHour(0, 0),
    endIso: inHours(24),
    total: 8,
    byStatus: { pending: 2, confirmed: 3, completed: 2, cancelled: 1, no_show: 0 },
    daily: [{ date: new Date().toISOString().slice(0, 10), total: 8 }],
  },
  bookings: {
    label: "selected",
    startDate: new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    startIso: inHours(-144),
    endIso: inHours(24),
    total: 50,
    byStatus: { pending: 2, confirmed: 3, completed: 44, cancelled: 2, no_show: 0 },
    daily: [6, 8, 5, 9, 7, 7, 8].map((total, i) => ({
      date: new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10),
      total,
    })),
  },
  services: [
    { id: "svc-1", name: "Studio session", total: 3 },
    { id: "svc-2", name: "Product consult", total: 2 },
    { id: "svc-3", name: "Strategy session", total: 2 },
    { id: "svc-4", name: "Follow-up review", total: 1 },
  ],
  professionals: [],
  locationTotals: [],
};
