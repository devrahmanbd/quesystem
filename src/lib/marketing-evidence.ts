/**
 * QUE marketing evidence and visual-proof contract — Phase 3.
 *
 * Evidence records are deliberately explicit: a claim is not proof merely
 * because a screenshot exists. The record must state its provenance, state,
 * role, redaction, accessibility, and page usage.
 */

export const MARKETING_EVIDENCE_CONTRACT_VERSION = "1.0.0" as const;

export type EvidenceClass =
  | "live-product-capture"
  | "approved-fixture-capture"
  | "workflow-evidence"
  | "architecture-evidence"
  | "documentation-evidence"
  | "conceptual-illustration";

export type EvidenceState =
  | "ready"
  | "loading"
  | "empty"
  | "partial"
  | "stale"
  | "unavailable"
  | "error"
  | "permission-limited";

export type EvidenceReviewStatus = "approved" | "review-required" | "rejected";
export type EvidenceRedactionStatus = "verified" | "pending" | "failed";
export type VisualAssetKind = "product-capture" | "diagram" | "conceptual-art" | "icon";

export interface EvidenceRecord {
  evidenceId: string;
  claimIds: readonly string[];
  pageIds: readonly string[];
  class: EvidenceClass;
  surface: string;
  state: EvidenceState;
  audience: string;
  sourcePath: string;
  fixtureId: string | null;
  role: string;
  environment: string;
  capturedAt: string;
  reviewedAt: string | null;
  owner: string;
  redactionStatus: EvidenceRedactionStatus;
  accessibilityStatus: "verified" | "pending" | "failed";
  reviewStatus: EvidenceReviewStatus;
  altText: string;
  caption: string;
  notes: string;
}

export interface VisualAssetContract {
  assetId: string;
  kind: VisualAssetKind;
  source: string;
  selfHosted: boolean;
  conceptual: boolean;
  altText: string;
  reducedMotionFallback: string;
  breakpointCoverage: readonly ("mobile" | "tablet" | "desktop" | "wide")[];
  contrastVerified: boolean;
  reviewStatus: EvidenceReviewStatus;
}

export interface DiagramContract {
  diagramId: string;
  kind: "workflow" | "architecture" | "integration";
  nodes: readonly string[];
  arrows: readonly string[];
  strokePx: number;
  hasTextEquivalent: boolean;
  sourceCapabilities: readonly string[];
  reviewStatus: EvidenceReviewStatus;
}

export const REQUIRED_EVIDENCE_STATES: readonly EvidenceState[] = [
  "ready",
  "loading",
  "empty",
  "partial",
  "stale",
  "unavailable",
  "error",
  "permission-limited",
] as const;

export const PHASE_3_EVIDENCE_RECORDS: readonly EvidenceRecord[] = [
  {
    evidenceId: "EVID-HOME-BOOKING-READY",
    claimIds: ["C-001", "C-002"],
    pageIds: ["home", "features", "solutions"],
    class: "live-product-capture",
    surface: "public booking route and seeded confirmation state",
    state: "ready",
    audience: "customer and operator",
    sourcePath: "/screenshots/phase-3/home-booking-ready.png",
    fixtureId: "booking-public-v1",
    role: "customer",
    environment: "seeded-demo",
    capturedAt: "pending-capture",
    reviewedAt: null,
    owner: "product",
    redactionStatus: "pending",
    accessibilityStatus: "pending",
    reviewStatus: "review-required",
    altText: "Seeded public booking route showing service selection and the next available step.",
    caption:
      "Public booking view — a seeded customer can choose a service without exposing real customer data.",
    notes: "Capture only after the approved theme registry and route fixture are confirmed.",
  },
  {
    evidenceId: "EVID-OPS-ROLE-READY",
    claimIds: ["C-003", "C-004"],
    pageIds: ["home", "features", "why-que"],
    class: "live-product-capture",
    surface: "operator work surface with role-aware ownership",
    state: "ready",
    audience: "operator",
    sourcePath: "/screenshots/phase-3/operator-role-ready.png",
    fixtureId: "operator-role-v1",
    role: "operator",
    environment: "seeded-demo",
    capturedAt: "pending-capture",
    reviewedAt: null,
    owner: "product",
    redactionStatus: "pending",
    accessibilityStatus: "pending",
    reviewStatus: "review-required",
    altText: "Seeded operator view showing a booking-related work item with visible ownership.",
    caption: "Operator view — a seeded work item has a visible owner and next action.",
    notes: "Requires role matrix review before publishing as proof.",
  },
  {
    evidenceId: "EVID-ARCH-SELF-HOSTED",
    claimIds: ["C-010", "C-011"],
    pageIds: ["home", "why-que", "documentation", "security"],
    class: "architecture-evidence",
    surface: "self-hosted deployment and observability boundary",
    state: "ready",
    audience: "technical evaluator",
    sourcePath: "docs/SYSTEM.md",
    fixtureId: null,
    role: "operator",
    environment: "self-hosted reference architecture",
    capturedAt: "documented-source",
    reviewedAt: null,
    owner: "engineering",
    redactionStatus: "verified",
    accessibilityStatus: "verified",
    reviewStatus: "review-required",
    altText:
      "Architecture diagram showing the QUE application, self-hosted data services, and observability boundary.",
    caption:
      "Reference architecture — the deploying team owns the documented application, data, and observability dependencies.",
    notes: "Do not imply zero-configuration operation or bundled provider infrastructure.",
  },
] as const;

export const PHASE_3_VISUAL_ASSETS: readonly VisualAssetContract[] = [
  {
    assetId: "VIS-HOME-HERO-SCENE",
    kind: "product-capture",
    source: "/screenshots/phase-3/home-booking-ready.png",
    selfHosted: true,
    conceptual: false,
    altText: "Seeded QUE booking workflow shown in a dark glass product panel.",
    reducedMotionFallback: "Static product panel with the same caption and action.",
    breakpointCoverage: ["mobile", "tablet", "desktop", "wide"],
    contrastVerified: false,
    reviewStatus: "review-required",
  },
  {
    assetId: "VIS-SIGNAL-ATLAS-ABSTRACT",
    kind: "conceptual-art",
    source: "/images/signal-atlas/operations-field.svg",
    selfHosted: true,
    conceptual: true,
    altText: "Conceptual illustration of signals converging into a clear operating path.",
    reducedMotionFallback: "Static illustration with no animated signal paths.",
    breakpointCoverage: ["mobile", "tablet", "desktop", "wide"],
    contrastVerified: true,
    reviewStatus: "approved",
  },
] as const;

export function validateEvidenceRecord(record: EvidenceRecord): string[] {
  const findings: string[] = [];
  if (!record.evidenceId.trim()) findings.push("evidenceId is required");
  if (record.claimIds.length === 0 && record.class !== "conceptual-illustration") {
    findings.push(`${record.evidenceId}: product evidence requires at least one claim ID`);
  }
  if (record.pageIds.length === 0) findings.push(`${record.evidenceId}: pageIds are required`);
  if (!record.sourcePath.trim()) findings.push(`${record.evidenceId}: sourcePath is required`);
  if (!record.altText.trim()) findings.push(`${record.evidenceId}: altText is required`);
  if (!record.caption.trim()) findings.push(`${record.evidenceId}: caption is required`);
  if (record.class === "approved-fixture-capture" && !record.fixtureId) {
    findings.push(`${record.evidenceId}: fixture evidence requires fixtureId`);
  }
  if (
    record.class === "conceptual-illustration" &&
    record.reviewStatus === "approved" &&
    record.claimIds.length > 0
  ) {
    findings.push(`${record.evidenceId}: conceptual art cannot prove product claim IDs`);
  }
  if (
    record.reviewStatus === "approved" &&
    (record.redactionStatus !== "verified" || record.accessibilityStatus !== "verified")
  ) {
    findings.push(
      `${record.evidenceId}: approved evidence requires redaction and accessibility verification`,
    );
  }
  return findings;
}

export function validateVisualAsset(asset: VisualAssetContract): string[] {
  const findings: string[] = [];
  if (!asset.selfHosted)
    findings.push(`${asset.assetId}: marketing visual assets must be self-hosted`);
  if (!asset.source.startsWith("/"))
    findings.push(`${asset.assetId}: asset source must be a local path`);
  if (!asset.altText.trim()) findings.push(`${asset.assetId}: altText is required`);
  if (!asset.reducedMotionFallback.trim())
    findings.push(`${asset.assetId}: reduced-motion fallback is required`);
  if (asset.conceptual && asset.kind === "product-capture")
    findings.push(`${asset.assetId}: conceptual asset cannot be product-capture kind`);
  if (asset.reviewStatus === "approved" && !asset.contrastVerified)
    findings.push(`${asset.assetId}: approved visual requires contrast verification`);
  return findings;
}

export function validateDiagramContract(diagram: DiagramContract): string[] {
  const findings: string[] = [];
  if (diagram.nodes.length < 2)
    findings.push(`${diagram.diagramId}: diagram requires at least two nodes`);
  if (diagram.arrows.length === 0)
    findings.push(`${diagram.diagramId}: diagram requires directional arrows`);
  if (diagram.strokePx !== 1.5)
    findings.push(`${diagram.diagramId}: diagram primary stroke must be 1.5px`);
  if (!diagram.hasTextEquivalent)
    findings.push(`${diagram.diagramId}: diagram requires a text equivalent`);
  if (diagram.sourceCapabilities.length === 0)
    findings.push(`${diagram.diagramId}: diagram requires source capabilities`);
  return findings;
}

export function validatePhase3EvidenceRegistry(): string[] {
  return [
    ...PHASE_3_EVIDENCE_RECORDS.flatMap(validateEvidenceRecord),
    ...PHASE_3_VISUAL_ASSETS.flatMap(validateVisualAsset),
  ];
}
