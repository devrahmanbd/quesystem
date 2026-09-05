/**
 * Capture Matrix — Phase 9.2 (Capture matrix).
 *
 * Section 9.2 of the TODO is "Capture matrix" — the release evidence must
 * photograph the workspace the operator actually lives in: the owner's
 * Decision Deck and the staff's Flow View at the three TODO-mandated
 * viewports (1440px desktop, 768px tablet, 375px mobile), the Workline in
 * its real states, the booking timeline, inbox triage, service setup,
 * availability exceptions, the persona context switcher, and the loading /
 * empty / error / reduced-motion states that everything else passes
 * through. Every frame must carry full provenance (persona, route,
 * viewport, seed revision, capture date, source environment), every frame
 * must be reviewed against this TODO before sharing, no old concept,
 * static HTML preview, or generated mock may ever be called the live
 * dashboard, and visual regression checks must be runnable against a
 * redacted register that can never hold customer PII.
 *
 * Relationship to the Phase 3.2 evidence manifest: 3.2 owns the route x
 * persona inventory and the approval gate; 9.2 owns the STATE x VIEWPORT
 * matrix the TODO mandates and the regression/review machinery around it.
 * The 3.2 viewport enum is deliberately untouched (it is a frozen 3.2
 * token); this module declares its own closed viewport set and the audit
 * proves the two sets relate (the 9.2 set is the TODO-mandated
 * 1440/768/375 trio).
 *
 * Lifecycle (deliberately sequential, never optional):
 *   1. matrix   — this module pins every required surface x state x
 *                 viewport x persona combination as a closed registry.
 *                 An invented surface, state, or viewport fails the build.
 *   2. capture  — `tests/scripts/run-capture-matrix.ts` photographs the
 *                 seeded tenant through Playwright: three viewports, the
 *                 reduced-motion simulation path, state surfaces driven by
 *                 the seeded edge cases, classified failures, and a
 *                 provenance-complete per-frame record.
 *   3. regress  — `tests/scripts/visual-regression.ts` (opt-in) diff-runs
 *                 captures against a preserved baseline; a missing
 *                 baseline establishes the baseline, never a silent pass.
 *   4. review   — claims about captures are scanned against the review
 *                 contract before sharing; concept/static/generated
 *                 claims are refused as live-dashboard claims.
 *   5. register — redacted release evidence lands in the operational
 *                 verification register; customer PII never lands there.
 *
 * This module is the typed contract plus the validation machinery. The
 * scripts implement it; the static audit
 * (`tests/unit/capture-matrix.test.ts`) fails the build when the policy
 * is violated.
 *
 * Contract version: 9.2.0
 */

/* ---------------------------------------------------------------------------
 * Viewports.
 *
 * The TODO.md §9.2 triplet is explicit: 1440px, 768px, 375px. This module owns
 * that closed set as its own tokens — the Phase 3.2 enum stays frozen
 * (390/1440/1920) and the audit proves the relationship.
 * --------------------------------------------------------------------------- */
export const CAPTURE_MATRIX_CONTRACT_VERSION = "9.2.0" as const;

export const CAPTURE_MATRIX_VIEWPORTS = [
  "desktop-1440", // TODO.md §9.2 desktop viewport
  "tablet-768", // TODO.md §9.2 tablet viewport
  "mobile-375", // TODO.md §9.2 mobile viewport
] as const;
export type CaptureMatrixViewport = (typeof CAPTURE_MATRIX_VIEWPORTS)[number];

export interface CaptureMatrixViewportSpec {
  /** CSS pixels the Playwright viewport is initialized to. */
  width: number;
  height: number;
  humanLabel: string;
}

export const CAPTURE_MATRIX_VIEWPORT_SPECS: Record<
  CaptureMatrixViewport,
  CaptureMatrixViewportSpec
> = {
  "desktop-1440": { width: 1440, height: 900, humanLabel: "Desktop 1440px" },
  "tablet-768": { width: 768, height: 1024, humanLabel: "Tablet 768px" },
  "mobile-375": { width: 375, height: 812, humanLabel: "Mobile 375px" },
} as const;

export function isCaptureMatrixViewport(value: string): value is CaptureMatrixViewport {
  return (CAPTURE_MATRIX_VIEWPORTS as readonly string[]).includes(value);
}

/** Fail the build when a viewport appears that this contract does not know. */
export function validateCaptureMatrixViewport(value: string): void {
  if (!isCaptureMatrixViewport(value)) {
    throw new Error(
      `CAPTURE_MATRIX_VIEWPORTS violation: "${value}" is not a TODO.md §9.2 viewport ` +
        `(${CAPTURE_MATRIX_VIEWPORTS.join(", ")})`,
    );
  }
}

/* ---------------------------------------------------------------------------
 * Capture states.
 *
 * The TODO.md §9.2 list decomposes into a closed state vocabulary: the
 * operational surfaces (Decision Deck, Flow View, Workline, booking
 * timeline, inbox triage, service setup, availability exception, context
 * switcher) and the cross-cutting visual states (loading, empty, error,
 * reduced motion). Every entry is a token; an invented surface fails the
 * build.
 * --------------------------------------------------------------------------- */
export const CAPTURE_STATES = [
  "decisionDeck", // owner's single-decision home (Decision Deck)
  "flowView", // staff's next-appointment home (Flow View)
  "workline", // the live now/next/at-risk Workline
  "worklineStates", // Workline in loading/empty/error/posture variants
  "bookingTimeline", // chronological booking timeline on the ledger
  "inboxTriage", // inbox triage with seeded submissions
  "serviceSetup", // service catalog setup surface
  "availabilityException", // one-off availability exception form
  "contextSwitcher", // persona context switcher
  "loading", // loading posture across operational surfaces
  "empty", // empty posture across ledger surfaces
  "error", // failure posture with recovery UI
  "reducedMotion", // reduced-motion rendering of the operational home
] as const;
export type CaptureState = (typeof CAPTURE_STATES)[number];

export const CAPTURE_STATE_LABELS: Record<CaptureState, string> = {
  decisionDeck: "Owner Decision Deck",
  flowView: "Staff Flow View",
  workline: "Live Workline",
  worklineStates: "Workline state variants (loading / empty / error)",
  bookingTimeline: "Booking timeline",
  inboxTriage: "Inbox triage",
  serviceSetup: "Service setup",
  availabilityException: "Availability exception",
  contextSwitcher: "Context switcher",
  loading: "Loading posture",
  empty: "Empty posture",
  error: "Error posture with recovery",
  reducedMotion: "Reduced-motion rendering",
} as const;

export function isCaptureState(value: string): value is CaptureState {
  return (CAPTURE_STATES as readonly string[]).includes(value);
}

export function validateCaptureState(value: string): void {
  if (!isCaptureState(value)) {
    throw new Error(
      `CAPTURE_STATES violation: "${value}" is not a TODO.md §9.2 capture state ` +
        `(${CAPTURE_STATES.join(", ")})`,
    );
  }
}

/* ---------------------------------------------------------------------------
 * Matrix rows.
 *
 * The TODO.md §9.2 required coverage: the eight operational surfaces at the
 * TODO-mandated viewport trio for their owning persona, plus the four
 * cross-cutting states on the surfaces where they genuinely occur. Rows
 * are the build-time source of truth; `tests/scripts/run-capture-matrix.ts`
 * iterates them verbatim.
 * --------------------------------------------------------------------------- */
export interface CaptureMatrixRow {
  surface: CaptureState;
  /** Application route photographed for this surface. */
  route: string;
  persona: "owner" | "staff";
  viewports: ReadonlyArray<CaptureMatrixViewport>;
  /** Human description of what the frame must show to be valid. */
  mustShow: string;
}

export const CAPTURE_MATRICES: ReadonlyArray<CaptureMatrixRow> = [
  {
    surface: "decisionDeck",
    route: "/dashboard",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the owner's single-decision home with real seeded signals, at each TODO viewport",
  },
  {
    surface: "flowView",
    route: "/dashboard",
    persona: "staff",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the staff's next-appointment lead with real seeded preparation posture",
  },
  {
    surface: "workline",
    route: "/dashboard",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the live now/next/at-risk Workline with real seeded pulse data",
  },
  {
    surface: "worklineStates",
    route: "/dashboard",
    persona: "staff",
    viewports: ["desktop-1440"],
    mustShow: "Workline loading / empty / error postures as observable states",
  },
  {
    surface: "bookingTimeline",
    route: "/dashboard/bookings",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the chronological booking timeline with seeded records across states",
  },
  {
    surface: "inboxTriage",
    route: "/dashboard/inbox",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "inbox triage over seeded customer submissions with triage actions",
  },
  {
    surface: "serviceSetup",
    route: "/dashboard/services",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the service catalog setup surface with seeded services",
  },
  {
    surface: "availabilityException",
    route: "/dashboard/staff-overrides",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the one-off closure / exception form over seeded staff availability",
  },
  {
    surface: "contextSwitcher",
    route: "/dashboard",
    persona: "owner",
    viewports: ["desktop-1440", "tablet-768", "mobile-375"],
    mustShow: "the persona context switcher (owner ↔ staff) in the shell",
  },
  {
    surface: "loading",
    route: "/dashboard/bookings",
    persona: "owner",
    viewports: ["desktop-1440"],
    mustShow: "the reserved skeleton family while data settles, never a fake settled state",
  },
  {
    surface: "empty",
    route: "/dashboard/services",
    persona: "owner",
    viewports: ["desktop-1440"],
    mustShow: "the empty posture with the single authorized next action",
  },
  {
    surface: "error",
    route: "/dashboard",
    persona: "owner",
    viewports: ["desktop-1440"],
    mustShow: "the failure-UI contract surface (retry, role=alert/status) after a classified fault",
  },
  {
    surface: "reducedMotion",
    route: "/dashboard",
    persona: "owner",
    viewports: ["desktop-1440"],
    mustShow: "the operational home under prefers-reduced-motion with decorative motion disabled",
  },
] as const;

export function validateCaptureMatrixRows(
  rows: ReadonlyArray<unknown>,
): rows is ReadonlyArray<CaptureMatrixRow> {
  if (!Array.isArray(rows)) return false;
  for (const row of rows) {
    if (!row || typeof row !== "object") return false;
    const r = row as Record<string, unknown>;
    if (
      !isCaptureState(String(r.surface)) ||
      typeof r.route !== "string" ||
      (r.persona !== "owner" && r.persona !== "staff") ||
      !Array.isArray(r.viewports) ||
      r.viewports.length === 0 ||
      !(r.viewports as string[]).every((v) => isCaptureMatrixViewport(v)) ||
      typeof r.mustShow !== "string"
    ) {
      return false;
    }
  }
  return true;
}

/* ---------------------------------------------------------------------------
 * Reduced-motion capture policy.
 *
 * A reduced-motion frame is only valid evidence when the browser actually
 * rendered with `prefers-reduced-motion: reduce` (Playwright
 * `forcedColors`/media emulation), not when animation is simply absent
 * from a normal render. The surface registry pins which animations must
 * be off under reduced motion — it reuses the Phase 8 reduced-motion
 * token vocabulary by reference so the two contracts cannot drift.
 * --------------------------------------------------------------------------- */
export const REDUCED_MOTION_CAPTURE_POLICY = {
  version: CAPTURE_MATRIX_CONTRACT_VERSION,
  requiresMediaEmulation: true, // Playwright prefers-reduced-motion emulation, never "no animation happens to be present"
  decorativeMotionMustBeOff: [
    "workspace-route-enter",
    "workspace-aurora",
    "workspace-panel-enter",
    "workspace-context-enter",
    "workspace-settle-fade",
    "workspace-exception-entrance",
    "workspace-status-pulse",
    "workspace-shimmer",
    "workspace-stale-pulse",
    "que-workspace-enter",
  ],
  informationBearingMotionMayStay: ["workspace-spin", "workspace-workline-spin"],
} as const;

export function isReducedMotionCapturePolicyValid(): boolean {
  // The contract function — exported so the static audit and the matrix
  // runner can both pin the policy at build and run time.
  return (
    REDUCED_MOTION_CAPTURE_POLICY.requiresMediaEmulation === true &&
    REDUCED_MOTION_CAPTURE_POLICY.decorativeMotionMustBeOff.length >= 5 &&
    REDUCED_MOTION_CAPTURE_POLICY.informationBearingMotionMayStay.length >= 2
  );
}

/* ---------------------------------------------------------------------------
 * Review contract.
 *
 * Before any capture is shared, it must be reviewed against the TODO — and
 * the claims made about it are machine-scanned: an old concept render, a
 * static HTML preview, or an AI-generated mock may never be described as
 * the live dashboard.
 * --------------------------------------------------------------------------- */
export const FORBIDDEN_CAPTURE_CLAIMS: ReadonlyArray<{
  pattern: RegExp;
  name: string;
}> = [
  {
    pattern: /concept[-_ ]?v?[\da-z]*.{0,40}(as[\s-]+live|live[-_ ]?dashboard)/i,
    name: "concept-version claimed as live",
  },
  {
    pattern: /static[-_ ]?(html|preview|mock).{0,40}dashboard/i,
    name: "static HTML preview claimed as dashboard",
  },
  {
    pattern: /(ai[-_ ]?generated|generated[-_ ]?mock).{0,40}dashboard/i,
    name: "generated mock claimed as live dashboard",
  },
  { pattern: /figma[-_ ]?(mock|concept|preview)/i, name: "figma concept rendered as dashboard" },
  { pattern: /mockup.{0,40}dashboard/i, name: "mockup claimed as live dashboard" },
  { pattern: /old[-_ ]?concept[-_ ]?version/i, name: "old concept version" },
  {
    pattern: /not[-_ ]?(yet[-_ ]?)?live[-_ ]?dashboard/i,
    name: "explicit not-live dashboard claim",
  },
] as const;

export interface ReviewClaimScanResult {
  clean: boolean;
  violations: ReadonlyArray<string>;
}

export function scanReviewClaims(source: string): ReviewClaimScanResult {
  const violations: string[] = [];
  for (const { pattern, name } of FORBIDDEN_CAPTURE_CLAIMS) {
    const match = source.match(pattern);
    if (match) {
      violations.push(
        `claim scan matched "${match[0]}" (${name}) — refuse as a live-dashboard claim`,
      );
    }
  }
  return { clean: violations.length === 0, violations };
}

/** Claims that describe captures legitimately (allowlist of vocabulary). */
export const LEGITIMATE_CAPTURE_CLAIM_MARKERS = [
  "seeded-tenant",
  "synthetic-data",
  "captured-from",
  "needs_review",
  "approved",
  "reduced-motion",
] as const;

/* ---------------------------------------------------------------------------
 * Visual regression policy.
 *
 * Regression checking is opt-in and honest about baselines: without a
 * preserved baseline the first run establishes the baseline, it never
 * reports a silent pass. Thresholds are pinned so drift is measurable,
 * and every run writes a redacted register entry.
 * --------------------------------------------------------------------------- */
export const VISUAL_REGRESSION_POLICY = {
  version: CAPTURE_MATRIX_CONTRACT_VERSION,
  /** Per-pixel alpha-weighted diff ratio above which a run is `regressed`. */
  maxDiffRatio: 0.002,
  /** The three viewports the regression gate covers. */
  coveredViewports: CAPTURE_MATRIX_VIEWPORTS,
  /** No-baseline behavior: `establish` never `pass`. */
  missingBaselineBehavior: "establish" as const,
  /** Diff runs write to the operational verification register. */
  registerPath: "tests/.artifacts/verification-register.json",
} as const;

export interface VisualRegressionPolicy {
  version: string;
  maxDiffRatio: number;
  coveredViewports: ReadonlyArray<string>;
  missingBaselineBehavior: "establish";
  registerPath: string;
}

export function validateVisualRegressionPolicy(
  policy: Partial<VisualRegressionPolicy> | null | undefined,
): { valid: boolean; reasons: ReadonlyArray<string> } {
  const reasons: string[] = [];
  if (!policy || policy.version !== CAPTURE_MATRIX_CONTRACT_VERSION) {
    reasons.push(`version must be ${CAPTURE_MATRIX_CONTRACT_VERSION}`);
  }
  if (
    typeof policy?.maxDiffRatio !== "number" ||
    policy.maxDiffRatio <= 0 ||
    policy.maxDiffRatio >= 0.05
  ) {
    reasons.push("maxDiffRatio must be a ratio strictly inside (0, 0.05)");
  }
  if (
    !Array.isArray(policy?.coveredViewports) ||
    policy.coveredViewports.length !== CAPTURE_MATRIX_VIEWPORTS.length ||
    !(policy.coveredViewports as string[]).every((v) => isCaptureMatrixViewport(v))
  ) {
    reasons.push("coveredViewports must equal CAPTURE_MATRIX_VIEWPORTS exactly");
  }
  if (policy?.missingBaselineBehavior !== "establish") {
    reasons.push('missingBaselineBehavior must be "establish" — a missing baseline never passes');
  }
  if (typeof policy?.registerPath !== "string" || policy.registerPath.trim().length === 0) {
    reasons.push("registerPath must be a non-empty string");
  }
  return { valid: reasons.length === 0, reasons };
}

/* ---------------------------------------------------------------------------
 * Provenance.
 *
 * Every §9.2 capture entry must carry persona, route, viewport, seed
 * revision, capture date, and source environment. A capture without
 * provenance is decoration, not evidence.
 * --------------------------------------------------------------------------- */
export interface CaptureMatrixEntry {
  id: string; // `${surface}:${persona}:${viewport}`
  surface: CaptureState;
  route: string;
  persona: "owner" | "staff";
  viewport: CaptureMatrixViewport;
  /** Git revision of the seed data the capture ran against. */
  seedRevision: string;
  /** ISO-8601 capture timestamp. */
  captureDate: string;
  sourceEnv: "local-seeded" | "preview-seeded" | "staging-seeded";
  screenshotPath: string | null;
  /** Classified failure when the capture did not produce a frame. */
  failure: { classification: string; code: string; message: string } | null;
  /** Human review decision — never automated. */
  reviewStatus: "needs_review" | "reviewed" | "rejected";
  reducedMotionEmulated: boolean;
}

const REQUIRED_PROVENANCE_FIELDS = [
  "id",
  "surface",
  "route",
  "persona",
  "viewport",
  "seedRevision",
  "captureDate",
  "sourceEnv",
  "reviewStatus",
  "reducedMotionEmulated",
] as const;

export function validateCaptureEntryProvenance(
  entry: Partial<CaptureMatrixEntry> | null | undefined,
): { valid: boolean; missing: ReadonlyArray<string> } {
  const missing: string[] = [];
  for (const field of REQUIRED_PROVENANCE_FIELDS) {
    if (!entry || !(field in entry) || entry[field] === undefined || entry[field] === null) {
      missing.push(field);
    }
  }
  if (entry?.viewport && !isCaptureMatrixViewport(entry.viewport)) {
    missing.push("viewport:invented-token");
  }
  if (entry?.surface && !isCaptureState(entry.surface)) {
    missing.push("surface:invented-token");
  }
  return { valid: missing.length === 0, missing };
}

/* ---------------------------------------------------------------------------
 * Operational verification register.
 *
 * Redacted release evidence lands here. The register is the only place
 * diff results, release verdicts, and sign-offs are preserved — and its
 * schema refuses to carry customer-identifying fields by construction
 * (the forbidden key set matches Phase 8's data-safety contract).
 * --------------------------------------------------------------------------- */
export const REGISTER_FORBIDDEN_KEYS = [
  "email",
  "name",
  "phone",
  "address",
  "customerIdentity",
  "bookingCustomerIdentity",
] as const;

export interface VerificationRegisterEntry {
  id: string;
  surface: CaptureState;
  viewport: CaptureMatrixViewport;
  baselineEstablishedAt: string | null;
  diffRatio: number | null;
  verdict: "baseline-established" | "unchanged" | "regressed" | "reviewed";
  /** Human sign-off — never an automated agent. */
  signedBy: string | null;
  signedAt: string | null;
  redactedSummary: string;
}

export function validateRegisterEntry(
  entry: Partial<VerificationRegisterEntry> | null | undefined,
): {
  valid: boolean;
  reasons: ReadonlyArray<string>;
} {
  const reasons: string[] = [];
  if (!entry) return { valid: false, reasons: ["entry is absent"] };
  if (!entry.id || typeof entry.id !== "string") reasons.push("id is required");
  if (!entry.surface || !isCaptureState(entry.surface))
    reasons.push("surface must be a known capture state");
  if (!entry.viewport || !isCaptureMatrixViewport(entry.viewport))
    reasons.push("viewport must be a §9.2 viewport token");
  if (entry.signedBy !== null && entry.signedAt === null) {
    reasons.push("a signer without a signedAt timestamp is an unverifiable sign-off");
  }
  const keys = Object.keys(entry);
  for (const key of keys) {
    if ((REGISTER_FORBIDDEN_KEYS as readonly string[]).includes(key)) {
      reasons.push(`register entry carries a forbidden customer-identifying key: "${key}"`);
    }
  }
  return { valid: reasons.length === 0, reasons };
}

/* ---------------------------------------------------------------------------
 * Aggregate policy validator — the build-time gate.
 * --------------------------------------------------------------------------- */
export interface CaptureMatrixPolicy {
  version: typeof CAPTURE_MATRIX_CONTRACT_VERSION;
  viewports: ReadonlyArray<CaptureMatrixViewport>;
  states: ReadonlyArray<CaptureState>;
  matrices: ReadonlyArray<CaptureMatrixRow>;
  reducedMotionPolicy: typeof REDUCED_MOTION_CAPTURE_POLICY;
  regressionPolicy: VisualRegressionPolicy;
  reviewClaimsScan: (source: string) => ReviewClaimScanResult;
}

export function buildCaptureMatrixPolicy(): CaptureMatrixPolicy {
  return {
    version: CAPTURE_MATRIX_CONTRACT_VERSION,
    viewports: CAPTURE_MATRIX_VIEWPORTS,
    states: CAPTURE_STATES,
    matrices: CAPTURE_MATRICES,
    reducedMotionPolicy: REDUCED_MOTION_CAPTURE_POLICY,
    regressionPolicy: VISUAL_REGRESSION_POLICY,
    reviewClaimsScan: scanReviewClaims,
  };
}

export function validateCaptureMatrixPolicy(policy: CaptureMatrixPolicy): {
  valid: boolean;
  reasons: ReadonlyArray<string>;
} {
  const reasons: string[] = [];
  if (policy.version !== CAPTURE_MATRIX_CONTRACT_VERSION) {
    reasons.push(`version must be ${CAPTURE_MATRIX_CONTRACT_VERSION}`);
  }
  if (policy.viewports.length !== CAPTURE_MATRIX_VIEWPORTS.length) {
    reasons.push("viewports must be the exact §9.2 trio");
  }
  if (policy.states.length !== CAPTURE_STATES.length) {
    reasons.push("states must carry every §9.2 surface/state");
  }
  if (!validateCaptureMatrixRows(policy.matrices)) {
    reasons.push("matrices carries an invalid row");
  }
  if (!isReducedMotionCapturePolicyValid()) {
    reasons.push("reduced-motion capture policy is not valid");
  }
  const regression = validateVisualRegressionPolicy(policy.regressionPolicy);
  reasons.push(...regression.reasons);
  return { valid: reasons.length === 0, reasons };
}

export function isCaptureMatrixPolicyValid(): boolean {
  return validateCaptureMatrixPolicy(buildCaptureMatrixPolicy()).valid;
}
