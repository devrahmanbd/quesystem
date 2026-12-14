/**
 * Execution Routes — evidence map (Phase 6.2)
 *
 * Section 6 of TODO.md ("Execution Routes: Make Daily Work Faster Than
 * Open-Source Alternatives") is a table of routes the product must answer
 * quickly, each with "Required recovery work" and a "Product advantage to
 * prove". Phase 6.1 laid the state-integrity rules that govern every visual
 * rebuild; this release is the closing artifact of the section — the versioned
 * evidence map that ties each table row to the concrete artifacts that prove
 * it, and fails the build when the proof drifts.
 *
 * The product advantage is not decoration: fewer scans, fewer clicks, less
 * uncertainty, and faster recovery when something goes wrong. Every row's
 * proof is structural — a closed priority set, a pinned set of recovery-work
 * tokens, and a pinned set of source files that must carry them.
 *
 * Pinned in source: EXECUTION_ROUTES_CONTRACT_VERSION "6.2.0"
 */

export const EXECUTION_ROUTES_CONTRACT_VERSION = "6.2.0";

/** The table's three priority classes. Closed. */
export type ExecutionPriority = "P0" | "P1" | "P2";
export const EXECUTION_PRIORITIES: readonly ExecutionPriority[] = ["P0", "P1", "P2"] as const;

/** One row of the Execution Routes table, pinned verbatim. */
export interface ExecutionRouteRow {
  priority: ExecutionPriority;
  /** The surface the table names (route or group). */
  surface: string;
  /** The table's "Required recovery work" column. */
  requiredWork: readonly string[];
  /** The table's "Product advantage to prove" column. */
  advantage: string;
}

/**
 * The seven rows of the Execution Routes table, pinned verbatim. The evidence
 * map is only useful if it cannot silently diverge from the plan it proves.
 */
export const EXECUTION_ROUTES: readonly ExecutionRouteRow[] = [
  {
    priority: "P0",
    surface: "TeamShell, Workline, context switcher",
    requiredWork: [
      "prism-control-tokens",
      "canonical-assets",
      "svg-icons",
      "navigation-hierarchy",
      "mobile-sheet",
      "real-operational-orientation",
    ],
    advantage: "The user knows where they are and what matters instantly.",
  },
  {
    priority: "P0",
    surface: "/dashboard owner/staff homes",
    requiredWork: ["decision-deck-authorized-pulse", "flow-view-authorized-pulse"],
    advantage:
      "Owner and staff each receive a useful first screen rather than a generic dashboard.",
  },
  {
    priority: "P0",
    surface: "Bookings and calendar",
    requiredWork: [
      "chronological-handling",
      "day-timeline-list-views",
      "stable-filters",
      "sticky-actions",
      "clear-state-transitions",
      "conflict-retry-states",
    ],
    advantage: "Fast time-slot decisions with low search cost.",
  },
  {
    priority: "P0",
    surface: "Inbox and meetings",
    requiredWork: [
      "conversation-triage-flow",
      "persistent-message-context",
      "next-action",
      "reply-state",
      "scheduling-handoff",
      "inline-failure-recovery",
    ],
    advantage: "Customer follow-up never becomes a buried form table.",
  },
  {
    priority: "P1",
    surface: "Services, availability, staff, staff self-service",
    requiredWork: [
      "progressive-disclosure",
      "validated-ranges",
      "scheduling-questions",
      "role-safe-changes",
      "availability-ownership",
    ],
    advantage: "Complex setup remains understandable and reversible.",
  },
  {
    priority: "P1",
    surface: "Locations, profile, forms, leads, newsletter, integrations, billing",
    requiredWork: ["shared-primitives", "form-setting-layout", "no-aurora-in-config"],
    advantage: "Configuration stays calm and fast.",
  },
  {
    priority: "P1",
    surface: "Customer account handoff",
    requiredWork: [
      "distinct-appointments-receipts-reviews-history",
      "two-contexts-no-privilege-confusion",
    ],
    advantage: "One identity can hold two contexts without privilege confusion.",
  },
  {
    priority: "P2",
    surface: "Root platform console",
    requiredWork: ["audit-separately", "no-shared-component-isolation"],
    advantage: "Platform safety remains intact.",
  },
] as const;

/** The closed vocabulary of recovery-work tokens the table may carry. */
export const EXECUTION_REQUIRED_WORK_TOKENS: readonly string[] = [
  "prism-control-tokens",
  "canonical-assets",
  "svg-icons",
  "navigation-hierarchy",
  "mobile-sheet",
  "real-operational-orientation",
  "decision-deck-authorized-pulse",
  "flow-view-authorized-pulse",
  "chronological-handling",
  "day-timeline-list-views",
  "stable-filters",
  "sticky-actions",
  "clear-state-transitions",
  "conflict-retry-states",
  "conversation-triage-flow",
  "persistent-message-context",
  "next-action",
  "reply-state",
  "scheduling-handoff",
  "inline-failure-recovery",
  "progressive-disclosure",
  "validated-ranges",
  "scheduling-questions",
  "role-safe-changes",
  "availability-ownership",
  "shared-primitives",
  "form-setting-layout",
  "no-aurora-in-config",
  "distinct-appointments-receipts-reviews-history",
  "two-contexts-no-privilege-confusion",
  "audit-separately",
  "no-shared-component-isolation",
] as const;

export function isExecutionPriority(value: unknown): value is ExecutionPriority {
  return EXECUTION_PRIORITIES.includes(value as ExecutionPriority);
}

/** The vocabulary above is closed — no row may carry an unlisted token. */
export function isRequiredWorkToken(token: string): boolean {
  return EXECUTION_REQUIRED_WORK_TOKENS.includes(
    token as (typeof EXECUTION_REQUIRED_WORK_TOKENS)[number],
  );
}

export function validateExecutionRow(row: unknown): row is ExecutionRouteRow {
  if (!row || typeof row !== "object") return false;
  const r = row as Record<string, unknown>;
  if (!isExecutionPriority(r.priority)) return false;
  if (typeof r.surface !== "string" || r.surface.length === 0) return false;
  if (!Array.isArray(r.requiredWork) || r.requiredWork.length === 0) return false;
  for (const token of r.requiredWork) {
    if (typeof token !== "string" || !isRequiredWorkToken(token)) return false;
  }
  if (typeof r.advantage !== "string" || r.advantage.length === 0) return false;
  return true;
}

/**
 * The surface → proof artifact map. Each table row proves itself through the
 * source files that carry its required recovery work. This is the loop closer:
 * the table promises, the contract pins the promise, the files prove it.
 *
 * `mustContain` tokens must appear in the source of every listed file;
 * `mustNotContain` tokens must appear in NONE of the listed files.
 */
export interface ExecutionProofArtifact {
  routeKey: string;
  /** Which table row this artifact proves. */
  proofFor: ExecutionPriority;
  files: readonly string[];
  mustContain: readonly string[];
  mustNotContain: readonly string[];
}

/** Source files must not carry decorative motion into dense configuration.
 *  "workspace-aurora" is the decorative halo reserved for the TeamShell;
 *  "workspace-route-enter" is the route-transition animation. The
 *  workspace-pulse FUNCTIONS are data layer and are allowed; the decorative
 *  pulse STRIP/METRIC classes belong only to the operational home. None of
 *  these belong in config screens, the inbox, bookings, setup, the customer
 *  account, or the platform console. */
export const CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS = [
  "workspace-aurora",
  "workspace-route-enter",
] as const;

/** The platform console must never share workspace UI components. */
export const CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS = [
  "customer-shell",
  "decision-deck",
  "staff-flow-view",
  "team-shell",
] as const;

/**
 * Every row's proof artifact. Rows are indexed by the order of
 * EXECUTION_ROUTES: 0 TeamShell, 1 homes, 2 bookings, 3 inbox, 4 setup,
 * 5 config, 6 customer, 7 console.
 */
export const EXECUTION_PROOF_ARTIFACTS: readonly ExecutionProofArtifact[] = [
  {
    routeKey: "p0-teamshell",
    proofFor: "P0",
    // Phase C: the LiveWorkline strip left the header (status now lives
    // in a status card inside the page content). The component itself
    // still exists and still renders inside the staff flow view.
    files: ["src/components/team-shell.tsx", "src/lib/prism-shell.ts"],
    mustContain: ["TeamShell", "PRISM_SHELL_CONTRACT_VERSION", "DAILY_NAV_ORDER"],
    /** The halo is the TeamShell's own reserved decoration — exempted here,
     *  and asserted absent everywhere else by the other artifacts. */
    mustNotContain: ["workspace-route-enter"],
  },
  {
    routeKey: "p0-homes",
    proofFor: "P0",
    files: [
      "src/components/decision-deck.tsx",
      "src/routes/_authenticated/staff.tsx",
      "src/lib/decision-deck.functions.ts",
      "src/lib/flow-view.functions.ts",
      "src/lib/decision-deck.ts",
      "src/lib/flow-view.ts",
    ],
    mustContain: [
      "getOwnerDecisionDeck",
      "getStaffFlowView",
      "DECISION_DECK_CONTRACT_VERSION",
      "FLOW_VIEW_CONTRACT_VERSION",
    ],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p0-bookings",
    proofFor: "P0",
    files: [
      "src/routes/_authenticated/dashboard.bookings.tsx",
      "src/routes/_authenticated/dashboard.calendar.tsx",
      "src/routes/_authenticated/-dashboard.calendar-integrations.tsx",
    ],
    mustContain: [
      "filteredRows",
      "listMyStaff",
      "listStaffCalendarConnections",
      "listExternalFeeds",
      "que.booking-view",
    ],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p0-inbox",
    proofFor: "P0",
    files: ["src/routes/_authenticated/dashboard.inbox.tsx"],
    mustContain: [
      "replyDraft",
      "mutationFn",
      "isPending",
      "aria-busy",
      "retry: 1",
      "reply-notes-title",
    ],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p1-setup",
    proofFor: "P1",
    files: [
      "src/routes/_authenticated/dashboard.services.tsx",
      "src/routes/_authenticated/staff.tsx",
    ],
    mustContain: [
      "service-form-validation",
      "workspace-staff-self",
      "my-staff-profile",
      "workspace-filter-chips",
    ],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p1-config",
    proofFor: "P1",
    files: [
      "src/routes/_authenticated/dashboard.locations.tsx",
      "src/routes/_authenticated/dashboard.profile.tsx",
      "src/routes/_authenticated/dashboard.forms.tsx",
      "src/routes/_authenticated/dashboard.leads.tsx",
      "src/routes/_authenticated/dashboard.newsletter.tsx",
      "src/routes/_authenticated/dashboard.integrations.tsx",
      "src/routes/_authenticated/dashboard.billing.tsx",
    ],
    mustContain: [],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p1-customer",
    proofFor: "P1",
    files: [
      "src/components/customer-shell.tsx",
      "src/routes/_authenticated/account.bookings.tsx",
      "src/routes/_authenticated/account.reviews.tsx",
    ],
    mustContain: ["CustomerShell", "listMyCustomerBookings"],
    mustNotContain: [...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS],
  },
  {
    routeKey: "p2-console",
    proofFor: "P2",
    files: [
      "src/routes/_authenticated/admin.tsx",
      "src/routes/_authenticated/admin.experiments.tsx",
      "src/routes/_authenticated/admin.system.tsx",
      "src/routes/_authenticated/admin.db-health.tsx",
    ],
    mustContain: ["admin"],
    mustNotContain: [
      ...CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS,
      ...CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS,
    ],
  },
] as const;

/**
 * The full evidence map is valid only when every table row has a proof
 * artifact, every artifact's route key matches row order, and every artifact
 * itself validates.
 */
export function isExecutionRouteMapValid(): boolean {
  if (EXECUTION_PROOF_ARTIFACTS.length !== EXECUTION_ROUTES.length) return false;
  for (let index = 0; index < EXECUTION_ROUTES.length; index++) {
    const row = EXECUTION_ROUTES[index];
    const artifact = EXECUTION_PROOF_ARTIFACTS[index];
    if (artifact.proofFor !== row.priority) return false;
    if (typeof artifact.routeKey !== "string" || artifact.routeKey.length === 0) return false;
    if (!Array.isArray(artifact.files) || artifact.files.length === 0) return false;
    if (!Array.isArray(artifact.mustContain)) return false;
    if (!Array.isArray(artifact.mustNotContain)) return false;
  }
  return true;
}
