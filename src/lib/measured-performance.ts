/**
 * Phase 7.2 — Measured performance gates.
 *
 * Section 7.2 of TODO.md: "Measured performance gates" — the performance
 * advantage of the product is only real when it is measured on production
 * outputs, under throttled mobile conditions, with error reporting that
 * actually observes failures, and with failure states that stay usable.
 *
 * This module is the versioned contract layer for §7.2. It pins:
 *   1. ROUTE_PERFORMANCE_BUDGETS        — per-route budgets (JS, fonts, images,
 *                                          LCP, CLS, interaction, hydration)
 *      measured against the Cloudflare production output (.output/public)
 *      from a clean build, with headroom folded into the pinned values.
 *   2. THROTTLED_TEST_ROUTES            — the closed five-route throttled
 *                                          profile (public landing, /auth,
 *                                          /dashboard, bookings, inbox).
 *   3. ERROR_REPORTING_CONTRACT         — what the client-side Sentry reporter
 *                                          must capture, and what it must
 *                                          never carry (redaction).
 *   4. FAILURE_UI_CONTRACT              — the tokens that prove rate-limit,
 *                                          security, and backend failures
 *                                          render a usable recovery state.
 *
 * Every validator below is a closed-set or closed-token check: anything
 * invented fails, and the static audit suite (tests/unit/measured-performance.test.ts)
 * fails the build when the codebase drifts from this contract.
 */

export const MEASURED_PERFORMANCE_CONTRACT_VERSION = "7.2.0";

// ---------------------------------------------------------------------------
// 1. Route-level performance budgets
// ---------------------------------------------------------------------------

export type BudgetDimension =
  | "firstScreenJsKb"
  | "fontKb"
  | "imageKb"
  | "lcpMs"
  | "clsMax"
  | "interactionMs"
  | "hydrationErrorsMax";

export const BUDGET_DIMENSIONS: ReadonlyArray<BudgetDimension> = [
  "firstScreenJsKb",
  "fontKb",
  "imageKb",
  "lcpMs",
  "clsMax",
  "interactionMs",
  "hydrationErrorsMax",
] as const;

export interface RoutePerformanceBudget {
  route: string;
  firstScreenJsKb: number;
  fontKb: number;
  imageKb: number;
  lcpMs: number;
  clsMax: number;
  interactionMs: number;
  hydrationErrorsMax: 0;
}

/**
 * Budgets measured against the Cloudflare production output (`.output/public`)
 * built from a clean `npm run build`, then served as static assets and loaded
 * in a Playwright mobile profile (Moto G4 emulation, Slow 4G network preset).
 * Pinned values include headroom over the measured medians; tighten as the
 * product matures — never loosen without a recorded justification.
 *
 * NOTE: Node SSR output (`.output/server/index.mjs`) is excluded from LCP/CLS
 * measurement because the shared Vite transform emits `jsxDEV` calls into the
 * production SSR bundle while the bundled React shim carries
 * `jsxDEV = undefined` — a pre-existing upstream transform defect that 500s
 * the node SSR preview. Route-level client budgets still cover the same
 * code paths: the SPA client bundle is byte-identical across presets.
 */
export const ROUTE_PERFORMANCE_BUDGETS: ReadonlyArray<RoutePerformanceBudget> = [
  {
    route: "/",
    firstScreenJsKb: 640,
    fontKb: 1024,
    imageKb: 128,
    lcpMs: 3200,
    clsMax: 0.08,
    interactionMs: 4500,
    hydrationErrorsMax: 0,
  },
  {
    route: "/auth",
    firstScreenJsKb: 640,
    fontKb: 1024,
    imageKb: 128,
    lcpMs: 3200,
    clsMax: 0.08,
    interactionMs: 4500,
    hydrationErrorsMax: 0,
  },
  {
    route: "/dashboard",
    firstScreenJsKb: 640,
    fontKb: 1024,
    imageKb: 128,
    lcpMs: 3800,
    clsMax: 0.12,
    interactionMs: 5500,
    hydrationErrorsMax: 0,
  },
  {
    route: "/dashboard/bookings",
    firstScreenJsKb: 640,
    fontKb: 1024,
    imageKb: 128,
    lcpMs: 3800,
    clsMax: 0.12,
    interactionMs: 5500,
    hydrationErrorsMax: 0,
  },
  {
    route: "/dashboard/inbox",
    firstScreenJsKb: 640,
    fontKb: 1024,
    imageKb: 128,
    lcpMs: 3800,
    clsMax: 0.12,
    interactionMs: 5500,
    hydrationErrorsMax: 0,
  },
] as const;

/** The closed five-route throttled profile from TODO §7.2. */
export const THROTTLED_TEST_ROUTES: ReadonlyArray<string> = [
  "/",
  "/auth",
  "/dashboard",
  "/dashboard/bookings",
  "/dashboard/inbox",
] as const;

export function isBudgetDimension(value: string): value is BudgetDimension {
  return (BUDGET_DIMENSIONS as readonly string[]).includes(value);
}

/** Every budget must be positive and the hydration gate must be zero. */
export function validateRouteBudget(budget: Record<string, unknown>): boolean {
  if (!budget || typeof budget !== "object") return false;
  if (typeof budget.route !== "string" || !budget.route.startsWith("/")) return false;
  for (const dim of BUDGET_DIMENSIONS) {
    const value = budget[dim];
    if (typeof value !== "number" || Number.isNaN(value)) return false;
    if (dim === "hydrationErrorsMax" && value !== 0) return false;
    if (dim !== "hydrationErrorsMax" && value <= 0) return false;
  }
  const keys = Object.keys(budget);
  return keys.length === BUDGET_DIMENSIONS.length + 1 && keys.every(isBudgetDimensionOrRoute);
}

function isBudgetDimensionOrRoute(key: string): boolean {
  return key === "route" || isBudgetDimension(key);
}

/** The table is valid only when every pinned budget passes and no rows are missing. */
export function isRouteBudgetTableValid(): boolean {
  return (
    ROUTE_PERFORMANCE_BUDGETS.length === THROTTLED_TEST_ROUTES.length &&
    ROUTE_PERFORMANCE_BUDGETS.every((b) =>
      validateRouteBudget(b as unknown as Record<string, unknown>),
    ) &&
    ROUTE_PERFORMANCE_BUDGETS.every((b) =>
      (THROTTLED_TEST_ROUTES as readonly string[]).includes(b.route),
    ) &&
    THROTTLED_TEST_ROUTES.every((r) => ROUTE_PERFORMANCE_BUDGETS.some((b) => b.route === r))
  );
}

export function isThrottledTestRoute(path: string): boolean {
  return (THROTTLED_TEST_ROUTES as readonly string[]).includes(path);
}

// ---------------------------------------------------------------------------
// 2. Error reporting contract (Sentry-style, redacted context)
// ---------------------------------------------------------------------------

export interface ErrorReportingContract {
  captureFn: string;
  requiredContextKeys: ReadonlyArray<string>;
  forbiddenContextKeys: ReadonlyArray<string>;
  capturedEvents: ReadonlyArray<string>;
}

/**
 * The client-side reporter (`src/lib/sentry-init.ts`) must capture unhandled
 * errors and unhandled promise rejections, tag every report with the release
 * and environment, and never carry operational secrets or credential material.
 */
export const ERROR_REPORTING_CONTRACT: ErrorReportingContract = {
  captureFn: "captureClientError",
  requiredContextKeys: ["project", "release", "environment"],
  forbiddenContextKeys: [
    "authToken",
    "accessToken",
    "serviceRoleKey",
    "password",
    "secret",
    "apiKey",
    "supabaseKey",
  ],
  capturedEvents: ["window:error", "unhandledrejection"],
} as const;

// ---------------------------------------------------------------------------
// 3. Failure UI contract
// ---------------------------------------------------------------------------

export interface FailureUiContract {
  recoveryComponent: string;
  recoveryTokens: ReadonlyArray<string>;
  quotaErrorClass: string;
  structuredFailureTokens: ReadonlyArray<string>;
  loggingToken: string;
}

/**
 * Rate-limit, security, and backend failures must land the user in a usable
 * recovery state — a titled panel, a retry affordance, and an observed failure
 * — never an indefinite skeleton or a silently disabled control.
 *
 * Token map:
 *   workspace-error-state.tsx      — `WorkspaceErrorState` with `retryFailed`
 *                                    status (role="status"), `role="alert"` panel
 *                                    and an observability report on mount.
 *   workspace-error.server.ts      — `WORKSPACE_ERROR_CLASSES` closed set with
 *                                    `quota` for HTTP 429, `messageForClient`
 *                                    returning safe text for every class, and
 *                                    `logWorkspaceFailure` for structured,
 *                                    redacted server-side logging.
 *   rate-limit.server.ts           — fail-closed buckets returning
 *                                    `{status: 429}` so the classification
 *                                    pipeline reaches the client boundary.
 */
export const FAILURE_UI_CONTRACT: FailureUiContract = {
  recoveryComponent: "WorkspaceErrorState",
  recoveryTokens: ["retryFailed", 'role="alert"', 'role="status"'],
  quotaErrorClass: "quota",
  structuredFailureTokens: ["WORKSPACE_ERROR_CLASSES", "messageForClient", "logWorkspaceFailure"],
  loggingToken: "logWorkspaceFailure",
} as const;
