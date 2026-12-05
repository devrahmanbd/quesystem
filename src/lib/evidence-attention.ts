/**
 * QUE Evidence-led Attention Contract — Phase 1.2
 *
 * This contract turns the Prism Control attention principles into executable
 * rules. Saturated color is scarce, semantic signals are stable, and an
 * operational surface must remain useful when data is delayed or effects are
 * unavailable. The module is intentionally pure so it can be used by tests,
 * SSR code, route audits, and UI components without a browser or network.
 */

export const EVIDENCE_ATTENTION_CONTRACT_VERSION = "1.2.0" as const;

export type AttentionSignal =
  "action" | "energy" | "attention" | "live" | "risk" | "completion" | "failure" | "neutral";

export type AttentionPriority = "quiet" | "selected" | "decision" | "deadline" | "critical";

export type AttentionZone =
  "workline" | "navigation" | "action-stack" | "time-rail" | "feedback" | "content";

export type DegradedState = "loading" | "partial" | "stale" | "unavailable" | "empty";

export interface SignalPolicy {
  signal: AttentionSignal;
  cssToken: string;
  operationalMeaning: string;
  allowedPriorities: readonly AttentionPriority[];
  allowedZones: readonly AttentionZone[];
  requiresTextLabel: boolean;
  requiresIconOrShape: boolean;
  saturated: boolean;
  reservedFor: readonly string[];
}

export const SIGNAL_POLICIES: Readonly<Record<AttentionSignal, SignalPolicy>> = {
  action: {
    signal: "action",
    cssToken: "--prism-action",
    operationalMeaning:
      "A primary commit, creation, navigation selection, or visible keyboard focus.",
    allowedPriorities: ["selected", "decision"],
    allowedZones: ["navigation", "action-stack", "feedback"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: true,
    reservedFor: ["the next meaningful user action"],
  },
  energy: {
    signal: "energy",
    cssToken: "--prism-energy",
    operationalMeaning: "A selected state or restrained brand-atmosphere emphasis.",
    allowedPriorities: ["selected"],
    allowedZones: ["navigation", "content", "feedback"],
    requiresTextLabel: true,
    requiresIconOrShape: false,
    saturated: false,
    reservedFor: ["selected state", "shell atmosphere", "high-level focus"],
  },
  attention: {
    signal: "attention",
    cssToken: "--prism-attention",
    operationalMeaning: "A human follow-up, review, or decision is required.",
    allowedPriorities: ["decision", "deadline"],
    allowedZones: ["workline", "action-stack", "time-rail", "feedback"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: true,
    reservedFor: ["required human review", "follow-up", "operator attention"],
  },
  live: {
    signal: "live",
    cssToken: "--prism-live",
    operationalMeaning: "Sync, available capacity, or a live Workline state.",
    allowedPriorities: ["quiet", "selected"],
    allowedZones: ["workline", "time-rail", "feedback"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: false,
    reservedFor: ["sync", "available capacity", "live operational signal"],
  },
  risk: {
    signal: "risk",
    cssToken: "--prism-risk",
    operationalMeaning: "A due-soon commitment, scheduling risk, or capacity conflict.",
    allowedPriorities: ["deadline", "decision"],
    allowedZones: ["workline", "time-rail", "action-stack", "feedback"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: true,
    reservedFor: ["deadline risk", "capacity conflict", "time-bound escalation"],
  },
  completion: {
    signal: "completion",
    cssToken: "--prism-completion",
    operationalMeaning: "A confirmed and successfully completed operation.",
    allowedPriorities: ["quiet", "selected"],
    allowedZones: ["feedback", "content"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: false,
    reservedFor: ["confirmation", "successful completion"],
  },
  failure: {
    signal: "failure",
    cssToken: "--prism-failure",
    operationalMeaning: "An error, failed operation, or irreversible destructive condition.",
    allowedPriorities: ["critical", "decision"],
    allowedZones: ["feedback", "action-stack", "content"],
    requiresTextLabel: true,
    requiresIconOrShape: true,
    saturated: true,
    reservedFor: ["errors", "irreversible actions", "failure recovery"],
  },
  neutral: {
    signal: "neutral",
    cssToken: "--prism-muted",
    operationalMeaning: "Supporting information that does not require immediate attention.",
    allowedPriorities: ["quiet", "selected"],
    allowedZones: ["navigation", "content", "time-rail", "feedback"],
    requiresTextLabel: false,
    requiresIconOrShape: false,
    saturated: false,
    reservedFor: ["secondary information", "empty state context", "supporting metadata"],
  },
} as const;

export const ATTENTION_ZONES: Readonly<
  Record<AttentionZone, { purpose: string; maxSaturatedSignals: number }>
> = {
  workline: {
    purpose: "The current operational thread: now, next, and at risk.",
    maxSaturatedSignals: 2,
  },
  navigation: { purpose: "Destination, role, and selected route context.", maxSaturatedSignals: 1 },
  "action-stack": {
    purpose: "The small set of actions that move today's work forward.",
    maxSaturatedSignals: 2,
  },
  "time-rail": { purpose: "Time-bound commitments and capacity context.", maxSaturatedSignals: 2 },
  feedback: {
    purpose: "The result of a meaningful operation or a clear recovery path.",
    maxSaturatedSignals: 1,
  },
  content: { purpose: "Primary information and supporting evidence.", maxSaturatedSignals: 1 },
} as const;

export const SALIENCE_BUDGET = {
  maxSaturatedSignalsPerSurface: 3,
  maxDecisionSignalsPerSurface: 2,
  maxAnimatedFeedbacksPerAction: 1,
  feedbackDurationMs: { min: 120, max: 420 },
  staleAfterMs: 60_000,
  skeletonTimeoutMs: 8_000,
  focusRingWidthPx: 3,
} as const;

export const GROUPING_ZONES = [
  "workline",
  "navigation",
  "action-stack",
  "time-rail",
  "feedback",
  "content",
] as const;

export const AURA_RESTRICTED_SELECTORS = [
  ".workspace-form",
  ".workspace-table",
  ".workspace-destructive-dialog",
  ".workspace-data-grid",
  ".workspace-empty-state",
] as const;

export const CALM_FEEDBACK = {
  allowedMotion: "single-settle",
  maxDurationMs: 420,
  confetti: false,
  repeatedPulse: false,
  autoplayLoop: false,
  copyRequirement: "state-and-next-action",
} as const;

export const DEGRADED_STATE_POLICY: Readonly<
  Record<
    DegradedState,
    {
      label: string;
      preserveLayout: boolean;
      inventData: false;
      retryAllowed: boolean;
      announce: boolean;
    }
  >
> = {
  loading: {
    label: "Loading current workspace data",
    preserveLayout: true,
    inventData: false,
    retryAllowed: false,
    announce: true,
  },
  partial: {
    label: "Some workspace data is unavailable",
    preserveLayout: true,
    inventData: false,
    retryAllowed: true,
    announce: true,
  },
  stale: {
    label: "Showing data from the last successful refresh",
    preserveLayout: true,
    inventData: false,
    retryAllowed: true,
    announce: true,
  },
  unavailable: {
    label: "Workspace data is temporarily unavailable",
    preserveLayout: true,
    inventData: false,
    retryAllowed: true,
    announce: true,
  },
  empty: {
    label: "No matching workspace data",
    preserveLayout: true,
    inventData: false,
    retryAllowed: false,
    announce: true,
  },
} as const;

export interface AttentionUse {
  signal: AttentionSignal;
  priority: AttentionPriority;
  zone: AttentionZone;
  hasTextLabel: boolean;
  hasIconOrShape: boolean;
  animated?: boolean;
}

export interface AttentionAuditIssue {
  code:
    | "UNKNOWN_SIGNAL"
    | "SIGNAL_ZONE"
    | "SIGNAL_PRIORITY"
    | "MISSING_LABEL"
    | "MISSING_NONCOLOR_CUE"
    | "SATURATION_BUDGET"
    | "DECISION_BUDGET"
    | "ANIMATED_FEEDBACK"
    | "AURA_RESTRICTED";
  message: string;
  index?: number;
}

export interface AttentionAuditResult {
  ok: boolean;
  saturatedCount: number;
  decisionCount: number;
  issues: AttentionAuditIssue[];
}

export function auditAttentionUses(uses: readonly AttentionUse[]): AttentionAuditResult {
  const issues: AttentionAuditIssue[] = [];
  let saturatedCount = 0;
  let decisionCount = 0;
  let animatedFeedbacks = 0;

  uses.forEach((use, index) => {
    const policy = SIGNAL_POLICIES[use.signal];
    if (!policy) {
      issues.push({
        code: "UNKNOWN_SIGNAL",
        message: `Unknown attention signal: ${use.signal}`,
        index,
      });
      return;
    }
    if (!policy.allowedZones.includes(use.zone)) {
      issues.push({
        code: "SIGNAL_ZONE",
        message: `${use.signal} is not permitted in the ${use.zone} zone`,
        index,
      });
    }
    if (!policy.allowedPriorities.includes(use.priority)) {
      issues.push({
        code: "SIGNAL_PRIORITY",
        message: `${use.signal} is not permitted at ${use.priority} priority`,
        index,
      });
    }
    if (policy.requiresTextLabel && !use.hasTextLabel) {
      issues.push({
        code: "MISSING_LABEL",
        message: `${use.signal} must be paired with a visible text label`,
        index,
      });
    }
    if (policy.requiresIconOrShape && !use.hasIconOrShape) {
      issues.push({
        code: "MISSING_NONCOLOR_CUE",
        message: `${use.signal} must have an icon, shape, or other non-color cue`,
        index,
      });
    }
    if (policy.saturated) saturatedCount += 1;
    if (use.priority === "decision" || use.priority === "deadline" || use.priority === "critical")
      decisionCount += 1;
    if (use.animated && use.zone === "feedback") animatedFeedbacks += 1;
  });

  if (saturatedCount > SALIENCE_BUDGET.maxSaturatedSignalsPerSurface) {
    issues.push({
      code: "SATURATION_BUDGET",
      message: `Surface uses ${saturatedCount} saturated signals; maximum is ${SALIENCE_BUDGET.maxSaturatedSignalsPerSurface}`,
    });
  }
  if (decisionCount > SALIENCE_BUDGET.maxDecisionSignalsPerSurface) {
    issues.push({
      code: "DECISION_BUDGET",
      message: `Surface uses ${decisionCount} decision signals; maximum is ${SALIENCE_BUDGET.maxDecisionSignalsPerSurface}`,
    });
  }
  if (animatedFeedbacks > SALIENCE_BUDGET.maxAnimatedFeedbacksPerAction) {
    issues.push({
      code: "ANIMATED_FEEDBACK",
      message: `Action has ${animatedFeedbacks} animated feedback responses; maximum is ${SALIENCE_BUDGET.maxAnimatedFeedbacksPerAction}`,
    });
  }

  return { ok: issues.length === 0, saturatedCount, decisionCount, issues };
}

export function isAuraRestrictedSelector(selector: string): boolean {
  return AURA_RESTRICTED_SELECTORS.some((restricted) => selector.includes(restricted));
}

export function canUseAura(selector: string, reducedTransparency = false): boolean {
  return !reducedTransparency && !isAuraRestrictedSelector(selector);
}

export function resolveDegradedState(
  state: DegradedState,
  nowMs: number,
  fetchedAtMs?: number,
): DegradedState {
  if (
    state !== "loading" &&
    fetchedAtMs !== undefined &&
    nowMs - fetchedAtMs > SALIENCE_BUDGET.staleAfterMs
  ) {
    return "stale";
  }
  return state;
}

export function validateSignalSemantics(): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const tokens = new Set<string>();
  for (const policy of Object.values(SIGNAL_POLICIES)) {
    if (tokens.has(policy.cssToken)) issues.push(`duplicate signal token: ${policy.cssToken}`);
    tokens.add(policy.cssToken);
    if (!policy.operationalMeaning || policy.reservedFor.length === 0)
      issues.push(`incomplete policy: ${policy.signal}`);
    if (policy.saturated && policy.allowedPriorities.includes("quiet"))
      issues.push(`saturated signal may not be quiet: ${policy.signal}`);
  }
  return { ok: issues.length === 0, issues };
}

export function emitAttentionDataAttributes(
  use: Pick<AttentionUse, "signal" | "priority" | "zone">,
): Record<string, string> {
  return {
    "data-prism-signal": use.signal,
    "data-prism-priority": use.priority,
    "data-prism-zone": use.zone,
  };
}
