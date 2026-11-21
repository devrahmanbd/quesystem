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
    (search as Record<string, unknown>)[LOCAL_VISUAL_FIXTURE_QUERY] ===
    LOCAL_VISUAL_FIXTURE_VALUE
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

const runSheet: DecisionRunSheetRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    customerName: "Preview customer A",
    scheduledAt: inHours(2),
    status: "pending",
    operationVersion: 1,
    serviceName: "Strategy session",
    durationMinutes: 45,
    staffDisplayName: "Scheduling team",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    customerName: "Preview customer B",
    scheduledAt: inHours(4),
    status: "confirmed",
    operationVersion: 1,
    serviceName: "Product consult",
    durationMinutes: 30,
    staffDisplayName: "Scheduling team",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    customerName: "Preview customer C",
    scheduledAt: inHours(6),
    status: "confirmed",
    operationVersion: 1,
    serviceName: "Implementation review",
    durationMinutes: 60,
    staffDisplayName: "Scheduling team",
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
  awaitingCount: 1,
  oldestPendingAt: inHours(-2),
  hasConflict: false,
  conflictRows: [],
  isEmpty: false,
  appointmentsCount: 3,
  releasedCount: 0,
  cancelledRows: [],
  waitingCount: 0,
  waitingRows: [],
  hasAnyBookings: true,
  nextConfirmedAt: runSheet[1].scheduledAt,
  runSheet,
  partial: false,
  primaryFailed: false,
  sheetFailed: false,
  fetchedAt: new Date().toISOString(),
};

export const LOCAL_VISUAL_BOOKINGS = runSheet.map((row, index) => ({
  id: row.id,
  scheduled_at: row.scheduledAt,
  status: row.status,
  customer_name: `Preview customer ${String.fromCharCode(65 + index)}`,
  customer_email: `preview-${index + 1}@example.test`,
  customer_phone: null,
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
