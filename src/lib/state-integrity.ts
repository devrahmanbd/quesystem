/**
 * QUE Phase 6.1 — Backend and state integrity rules for every visual rebuild.
 *
 * CONTRACT VERSION: 6.1.0 — pinned by the static audit; any drift fails the
 * build before the drift ships.
 *
 * Section 6 of the TODO is "Execution Routes: Make Daily Work Faster Than
 * Open-Source Alternatives". The point is not more decoration; it is fewer
 * scans, fewer clicks, less uncertainty, and faster recovery when something
 * goes wrong. This contract is the integrity layer underneath that promise:
 *
 *   1. Every list, metric, status, filter count, and detail panel has a
 *      defined authorized query source and a bounded payload — a surface may
 *      not conjure numbers, and it may not let an unbounded server response
 *      through.
 *
 *   2. Every mutation moves through a closed lifecycle (`idle` → `busy` →
 *      `success-settled` / `failed` → `retrying`) and always settles through
 *      one safe generic failure message per error class — raw Postgres codes
 *      and stack traces never reach the user. Recovery is a first-class
 *      affordance (a retry path), not a hope.
 *
 *   3. Nothing — color, animation, or optimistic UI — may imply that a
 *      mutation has succeeded before the backend policy allows it. The only
 *      success kind is `success-settled`, and settlement obeys the Phase 5.3
 *      proven-success window.
 *
 *   4. Tenant lookup happens in exactly one place
 *      (`resolveCallerCompanyId` / `requireCompanyAccess` from the shared
 *      company-access module). Routes and components must not duplicate that
 *      logic; duplicated tenant resolution is how cross-tenant reads happen.
 *
 *   5. The existing integrity remediation stays intact: serialized booking
 *      admission, webhook idempotency, the CSRF/origin guard, authorization
 *      middleware, rate buckets, CI, and operational verification. This
 *      contract fails the build when their literals disappear from the tree.
 *
 *   6. Authenticated surfaces stay private (`noindex, nofollow, noarchive`
 *      inherited from the layout head) and every authenticated route keeps
 *      an error boundary.
 *
 * This is a client-side governance contract in the Phase 5.3 style: nothing
 * here reaches the network, so there is no server function, no rate bucket,
 * and no wire. Its enforcement happens in
 * `tests/unit/state-integrity.test.ts`, which reads source files statically.
 *
 * @module src/lib/state-integrity
 */

export const STATE_INTEGRITY_CONTRACT_VERSION = "6.1.0";

/* ---------------------------------------------------------------------------
 * 1. Authorized query source and bounded payload.
 * --------------------------------------------------------------------------- */

/**
 * The closed vocabulary of what a "surface datum" is. Every visual element
 * that presents server-derived information must declare itself as exactly
 * one of these — a list, a metric, a status, a filter count, or a detail
 * panel — and each kind carries its own bounded-payload rule.
 */
export const SURFACE_DATUM_KINDS = [
  "list",
  "metric",
  "status",
  "filter-count",
  "detail-panel",
] as const;
export type SurfaceDatumKind = (typeof SURFACE_DATUM_KINDS)[number];

/** A list surface may never render more than this many rows. */
export const MAX_LIST_PAYLOAD_ROWS = 100;

/** A metric or status value label may never exceed this many characters —
 *  long labels are a design smell and a layout-shift risk. */
export const MAX_METRIC_VALUE_LABEL_LEN = 40;

/** A detail panel may never surface more than this many distinct fields. */
export const MAX_DETAIL_PANEL_FIELDS = 24;

export function isSurfaceDatumKind(kind: string): boolean {
  return (SURFACE_DATUM_KINDS as readonly string[]).includes(kind as never);
}

/** True when a list response respects the bounded-payload rule. */
export function validateBoundedList<T>(rows: T[] | readonly T[]): boolean {
  return Array.isArray(rows) && rows.length <= MAX_LIST_PAYLOAD_ROWS;
}

/** True when a metric/status label respects the bounded-label rule. */
export function validateBoundedMetricLabel(label: string): boolean {
  const len = String(label ?? "").length;
  return Number.isFinite(len) && len >= 1 && len <= MAX_METRIC_VALUE_LABEL_LEN;
}

/** True when a detail payload respects the bounded-fields rule. */
export function validateBoundedDetailFields(
  fields: Record<string, unknown> | null | undefined,
): boolean {
  if (!fields || typeof fields !== "object") return false;
  return Object.keys(fields).length <= MAX_DETAIL_PANEL_FIELDS;
}

/* ---------------------------------------------------------------------------
 * 2. Mutation lifecycle and safe failure messaging.
 * --------------------------------------------------------------------------- */

/**
 * The closed mutation lifecycle. `success-settled` is the ONLY kind that
 * counts as succeeded — `busy` is in-flight, `failed` is proven failed, and
 * `retrying` is an active recovery attempt. Nothing paints the settled state
 * before a kind transition into `success-settled`.
 */
export const MUTATION_LIFECYCLE_KINDS = [
  "idle",
  "busy",
  "success-settled",
  "failed",
  "retrying",
] as const;
export type MutationLifecycleKind = (typeof MUTATION_LIFECYCLE_KINDS)[number];

export function isMutationLifecycleKind(kind: string): boolean {
  return (MUTATION_LIFECYCLE_KINDS as readonly string[]).includes(kind as never);
}

/** True only for the proven-success kind — never for busy/retrying/failed. */
export function isSettledSuccess(kind: string): boolean {
  return kind === "success-settled";
}

/** True when the lifecycle permits a retry affordance. */
export function isRetryableLifecycleKind(kind: string): boolean {
  return kind === "failed" || kind === "retrying";
}

/**
 * Safe generic failure messages per classified error class. These are the
 * ONLY messages a mutation surface may render — they acknowledge the failure,
 * name no raw Postgres code, and carry one recovery path (retry). The error
 * classes mirror `WorkspaceErrorClass` from the Phase 1.2 classification
 * layer so the UI keys off stable strings.
 */
export const MUTATION_FAILURE_MESSAGES: Record<string, { title: string; nextActionLabel: string }> =
  {
    transient: {
      title: "The workspace is briefly unavailable. Your change has not been lost.",
      nextActionLabel: "Try again",
    },
    timeout: {
      title: "The workspace took too long to respond. Nothing was changed.",
      nextActionLabel: "Try again",
    },
    not_found: {
      title: "That item no longer exists in this workspace.",
      nextActionLabel: "Refresh the list",
    },
    permission: {
      title: "This workspace does not allow that change for your account.",
      nextActionLabel: "Ask the workspace owner",
    },
    quota: {
      title: "The workspace has reached its limit for this action.",
      nextActionLabel: "Review the plan limits",
    },
    conflict: {
      title: "Something else changed this item just now. Your version was not applied.",
      nextActionLabel: "Reload and retry",
    },
    client: {
      title: "That change is not valid. Check the form and try again.",
      nextActionLabel: "Fix and try again",
    },
    unknown: {
      title: "The workspace could not complete that change. Nothing was lost.",
      nextActionLabel: "Try again",
    },
  } as const;

/** Safe generic failure message for an error class; `unknown` for unmapped classes. */
export function messageForMutationFailure(klass: string): {
  title: string;
  nextActionLabel: string;
} {
  return MUTATION_FAILURE_MESSAGES[klass] ?? MUTATION_FAILURE_MESSAGES["unknown"];
}

/* ---------------------------------------------------------------------------
 * 3. No implied success (color, animation, optimistic UI).
 * --------------------------------------------------------------------------- */

/**
 * Visual states that must never render for a mutation that has not reached
 * `success-settled`. The static audit scans component sources for these
 * tokens adjacent to mutation state so a green success color, an entry
 * animation, or an optimistic insertion cannot imply success early.
 */
export const IMPLIES_SUCCESS_MARKERS = ["success", "applied", "saved", "confirmed"] as const;

/** Lifecycle kinds that are NOT allowed to carry any implied-success marker. */
export const SUCCESS_NEVER_KINDS = ["idle", "busy", "failed", "retrying"] as const;

/* ---------------------------------------------------------------------------
 * 4. Tenant lookup discipline.
 * --------------------------------------------------------------------------- */

/**
 * Tenant resolution happens in exactly one place: the shared company-access
 * module (`resolveCallerCompanyId`, `requireCompanyAccess`,
 * `isCompanyMember`). Duplicating that logic in a route — a hand-rolled
 * `companies.select(...).eq("owner_id", ...)` — is how cross-tenant reads
 * happen when one policy is forgotten. The audit scans route and component
 * sources for raw tenant-resolution query chains; their presence fails the
 * build.
 */
export const TENANT_LOOKUP_FORBIDDEN_PATTERNS = [
  // Raw tenant-resolution query chains on the two tenant tables.
  '\\.from("companies")',
  ".from('companies')",
  '\\.from("company_members")',
  ".from('company_members')",
] as const;

/* ---------------------------------------------------------------------------
 * 5. Integrity-preservation inventory (must remain intact in the tree).
 * --------------------------------------------------------------------------- */

/**
 * Every literal below is an anchor to existing remediation that must stay
 * present in the source tree. The static audit requires every anchor to be
 * found at least once under `src/`; removal or renaming of any anchor fails
 * the build. These are markers only — the audit never executes them.
 *
 *   - `create_public_booking_serialized` — the serialized booking admission
 *     boundary (serialized admission, Phase 1.x remediation)
 *   - `upsertWebhook` — the webhook server function (webhook idempotency)
 *   - `csrf` / `CsrfResult` — the CSRF/origin guard (CSRF policy)
 *   - `idempoten` — idempotency semantics across the workspace layers
 *   - `checkWorkspaceBucket` — the rate-limit registry (rate limit)
 *   - `requireCompanyAccess` / `resolveCallerCompanyId` — authorization
 */
export const PRESERVED_INTEGRITY_ANCHORS = [
  "create_public_booking_serialized",
  "upsertWebhook",
  "CsrfResult",
  "idempoten",
  "checkWorkspaceBucket",
  "requireCompanyAccess",
  "resolveCallerCompanyId",
] as const;

/* ---------------------------------------------------------------------------
 * 6. Private metadata and route error boundaries.
 * --------------------------------------------------------------------------- */

/** The exact directive string authenticated surfaces must carry. */
export const AUTHENTICATED_PRIVATE_DIRECTIVE = "noindex, nofollow, noarchive";

/** Token order the audit requires inside the directive string. */
export const PRIVATE_DIRECTIVE_TOKENS = ["noindex", "nofollow", "noarchive"] as const;

export function validatePrivateDirective(directive: string): boolean {
  const lowered = String(directive ?? "").toLowerCase();
  return (PRIVATE_DIRECTIVE_TOKENS as readonly string[]).every((token) => lowered.includes(token));
}
