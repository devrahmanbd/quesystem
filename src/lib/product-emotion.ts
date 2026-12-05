/**
 * QUE §1.3 — Product emotion map.
 *
 * This is a behavioral contract, not a marketing mood board. It names the
 * feeling a product moment should create and the observable interface cues
 * allowed to produce it. Downstream shells, Workline surfaces, action flows,
 * and public proof components should consume this contract rather than invent
 * local emotional semantics.
 */

import type { AttentionSignal, AttentionZone } from "@/lib/evidence-attention";

export const PRODUCT_EMOTION_CONTRACT_VERSION = "1.3.0" as const;

export const PRODUCT_MOMENTS = [
  "dashboard-open",
  "action-complete",
  "exception-seen",
  "context-switch",
  "public-visit",
] as const;
export type ProductMoment = (typeof PRODUCT_MOMENTS)[number];

export const INTENDED_FEELINGS = [
  "operational-clarity",
  "settled-control",
  "diagnosable-resolution",
  "role-confidence",
  "friction-relief",
] as const;
export type IntendedFeeling = (typeof INTENDED_FEELINGS)[number];

export const EXPRESSION_CUES = [
  "dominant-action-cluster",
  "quiet-secondary-information",
  "workline-priority",
  "settled-confirmation",
  "timeline-update",
  "single-settle-motion",
  "direct-exception-label",
  "affected-object",
  "single-resolution-path",
  "role-name",
  "identity-cue",
  "clean-context-transition",
  "product-evidence",
  "real-workflow-language",
  "single-primary-cta",
] as const;
export type ExpressionCue = (typeof EXPRESSION_CUES)[number];

export const FORBIDDEN_EXPRESSION_CUES = [
  "celebration-animation",
  "confetti",
  "fake-urgency",
  "repeated-pulse",
  "autoplay-loop",
  "ambiguous-authority",
  "blended-role-label",
  "decorative-metric",
  "invented-proof",
  "multiple-primary-ctas",
  "generic-danger-only",
] as const;
export type ForbiddenExpressionCue = (typeof FORBIDDEN_EXPRESSION_CUES)[number];

export const EMOTION_SIGNAL_MAP: Readonly<Record<ProductMoment, readonly AttentionSignal[]>> = {
  "dashboard-open": ["neutral", "action", "live"],
  "action-complete": ["completion", "neutral"],
  "exception-seen": ["risk", "failure", "attention"],
  "context-switch": ["neutral", "action"],
  "public-visit": ["action", "energy", "neutral"],
} as const;

export const PRODUCT_MOMENT_POLICIES: Readonly<
  Record<
    ProductMoment,
    {
      feeling: IntendedFeeling;
      summary: string;
      allowedZones: readonly AttentionZone[];
      requiredCues: readonly ExpressionCue[];
      forbiddenCues: readonly ForbiddenExpressionCue[];
      allowedSignals: readonly AttentionSignal[];
      maxPrimaryActions: number;
      requiresNonColorMeaning: boolean;
      allowsCelebration: false;
    }
  >
> = {
  "dashboard-open": {
    feeling: "operational-clarity",
    summary: "The operator knows what matters without scanning a card wall.",
    allowedZones: ["workline", "navigation", "action-stack", "content"],
    requiredCues: ["dominant-action-cluster", "quiet-secondary-information", "workline-priority"],
    forbiddenCues: ["decorative-metric", "multiple-primary-ctas", "generic-danger-only"],
    allowedSignals: EMOTION_SIGNAL_MAP["dashboard-open"],
    maxPrimaryActions: 1,
    requiresNonColorMeaning: true,
    allowsCelebration: false,
  },
  "action-complete": {
    feeling: "settled-control",
    summary: "The completed action is visibly handled and the next state is trustworthy.",
    allowedZones: ["feedback", "workline", "content"],
    requiredCues: ["settled-confirmation", "timeline-update", "single-settle-motion"],
    forbiddenCues: ["celebration-animation", "confetti", "repeated-pulse", "autoplay-loop"],
    allowedSignals: EMOTION_SIGNAL_MAP["action-complete"],
    maxPrimaryActions: 1,
    requiresNonColorMeaning: true,
    allowsCelebration: false,
  },
  "exception-seen": {
    feeling: "diagnosable-resolution",
    summary: "The operator knows what is affected and has one clear way to fix it.",
    allowedZones: ["workline", "feedback", "content", "action-stack"],
    requiredCues: ["direct-exception-label", "affected-object", "single-resolution-path"],
    forbiddenCues: ["generic-danger-only", "decorative-metric", "fake-urgency", "repeated-pulse"],
    allowedSignals: EMOTION_SIGNAL_MAP["exception-seen"],
    maxPrimaryActions: 1,
    requiresNonColorMeaning: true,
    allowsCelebration: false,
  },
  "context-switch": {
    feeling: "role-confidence",
    summary: "The user can tell which authority and context are active.",
    allowedZones: ["navigation", "content", "feedback"],
    requiredCues: ["role-name", "identity-cue", "clean-context-transition"],
    forbiddenCues: ["ambiguous-authority", "blended-role-label", "fake-urgency"],
    allowedSignals: EMOTION_SIGNAL_MAP["context-switch"],
    maxPrimaryActions: 1,
    requiresNonColorMeaning: true,
    allowsCelebration: false,
  },
  "public-visit": {
    feeling: "friction-relief",
    summary: "A first-time visitor sees how QUE removes operational friction.",
    allowedZones: ["content", "action-stack", "navigation"],
    requiredCues: ["product-evidence", "real-workflow-language", "single-primary-cta"],
    forbiddenCues: ["invented-proof", "fake-urgency", "multiple-primary-ctas", "decorative-metric"],
    allowedSignals: EMOTION_SIGNAL_MAP["public-visit"],
    maxPrimaryActions: 1,
    requiresNonColorMeaning: true,
    allowsCelebration: false,
  },
} as const;

export interface ProductMomentExpression {
  moment: ProductMoment;
  zone: AttentionZone;
  signals: readonly AttentionSignal[];
  cues: readonly ExpressionCue[];
  forbiddenCuesPresent?: readonly ForbiddenExpressionCue[];
  primaryActionCount: number;
  hasVisibleMeaning: boolean;
  hasNonColorMeaning: boolean;
  hasAffectedObject?: boolean;
  hasResolutionPath?: boolean;
  hasRoleIdentity?: boolean;
  evidenceSource?: "live-data" | "approved-fixture" | "conceptual-copy";
}

export type ProductEmotionIssueCode =
  | "UNKNOWN_MOMENT"
  | "WRONG_ZONE"
  | "MISSING_CUE"
  | "FORBIDDEN_CUE"
  | "SIGNAL_NOT_ALLOWED"
  | "PRIMARY_ACTION_BUDGET"
  | "MISSING_VISIBLE_MEANING"
  | "MISSING_NONCOLOR_MEANING"
  | "MISSING_AFFECTED_OBJECT"
  | "MISSING_RESOLUTION_PATH"
  | "MISSING_ROLE_IDENTITY"
  | "UNAPPROVED_EVIDENCE";

export interface ProductEmotionIssue {
  code: ProductEmotionIssueCode;
  message: string;
  cue?: string;
  signal?: string;
}

export interface ProductEmotionAuditResult {
  ok: boolean;
  feeling?: IntendedFeeling;
  issues: ProductEmotionIssue[];
}

export function getProductMomentPolicy(
  moment: ProductMoment,
): (typeof PRODUCT_MOMENT_POLICIES)[ProductMoment] {
  return PRODUCT_MOMENT_POLICIES[moment];
}

export function validateProductMomentExpression(
  expression: ProductMomentExpression,
): ProductEmotionAuditResult {
  const policy = PRODUCT_MOMENT_POLICIES[expression.moment];
  if (!policy) {
    return {
      ok: false,
      issues: [{ code: "UNKNOWN_MOMENT", message: `Unknown product moment: ${expression.moment}` }],
    };
  }

  const issues: ProductEmotionIssue[] = [];
  if (!policy.allowedZones.includes(expression.zone)) {
    issues.push({
      code: "WRONG_ZONE",
      message: `${expression.moment} is not permitted in the ${expression.zone} zone`,
    });
  }

  for (const cue of policy.requiredCues) {
    if (!expression.cues.includes(cue)) {
      issues.push({
        code: "MISSING_CUE",
        message: `${expression.moment} requires the ${cue} expression cue`,
        cue,
      });
    }
  }

  for (const cue of expression.forbiddenCuesPresent ?? []) {
    issues.push({
      code: "FORBIDDEN_CUE",
      message: `${cue} is forbidden for ${expression.moment}`,
      cue,
    });
  }

  for (const signal of expression.signals) {
    if (!policy.allowedSignals.includes(signal)) {
      issues.push({
        code: "SIGNAL_NOT_ALLOWED",
        message: `${signal} is not an allowed signal for ${expression.moment}`,
        signal,
      });
    }
  }

  if (expression.primaryActionCount > policy.maxPrimaryActions) {
    issues.push({
      code: "PRIMARY_ACTION_BUDGET",
      message: `${expression.moment} allows at most ${policy.maxPrimaryActions} primary action`,
    });
  }
  if (!expression.hasVisibleMeaning) {
    issues.push({
      code: "MISSING_VISIBLE_MEANING",
      message: `${expression.moment} must expose its meaning in visible text or an equivalent accessible label`,
    });
  }
  if (policy.requiresNonColorMeaning && !expression.hasNonColorMeaning) {
    issues.push({
      code: "MISSING_NONCOLOR_MEANING",
      message: `${expression.moment} must not communicate its outcome through color alone`,
    });
  }
  if (
    expression.moment === "exception-seen" &&
    (!expression.hasAffectedObject || !expression.hasResolutionPath)
  ) {
    if (!expression.hasAffectedObject)
      issues.push({
        code: "MISSING_AFFECTED_OBJECT",
        message: "An exception must identify the affected object",
      });
    if (!expression.hasResolutionPath)
      issues.push({
        code: "MISSING_RESOLUTION_PATH",
        message: "An exception must expose one resolution path",
      });
  }
  if (expression.moment === "context-switch" && !expression.hasRoleIdentity) {
    issues.push({
      code: "MISSING_ROLE_IDENTITY",
      message: "A context switch must identify the active role and identity",
    });
  }
  if (expression.moment === "public-visit" && expression.evidenceSource === "conceptual-copy") {
    issues.push({
      code: "UNAPPROVED_EVIDENCE",
      message: "Public product proof cannot be represented as conceptual evidence",
    });
  }

  return { ok: issues.length === 0, feeling: policy.feeling, issues };
}

export function auditProductMomentExpressions(
  expressions: readonly ProductMomentExpression[],
): ProductEmotionAuditResult {
  const issues: ProductEmotionIssue[] = [];
  let feeling: IntendedFeeling | undefined;
  for (const expression of expressions) {
    const result = validateProductMomentExpression(expression);
    if (!feeling && result.feeling) feeling = result.feeling;
    issues.push(...result.issues);
  }
  return { ok: issues.length === 0, feeling, issues };
}

export function emotionMomentAttributes(
  moment: ProductMoment,
  feeling = PRODUCT_MOMENT_POLICIES[moment].feeling,
): Readonly<Record<string, string>> {
  return {
    "data-product-moment": moment,
    "data-intended-feeling": feeling,
    "data-emotion-contract": PRODUCT_EMOTION_CONTRACT_VERSION,
  };
}

export function isProductMoment(value: string): value is ProductMoment {
  return (PRODUCT_MOMENTS as readonly string[]).includes(value);
}
