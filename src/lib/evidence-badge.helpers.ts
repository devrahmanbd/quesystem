/**
 * Evidence badge helpers — pure derivation and lookup, separate from the
 * component so the component file only exports React components (fast-refresh
 * baseline expectation shared by every component file in the repo).
 *
 * Phase 3.2: the render policy a marketing visual must honor.
 */
// Deployment must never import test-output paths: `.dockerignore` intentionally
// removes tests/ from clean production build contexts. The capture pipeline
// synchronizes this tracked, redacted bundle with its audit artifact.
import manifestJson from "./evidence-manifest.bundle.json";
import {
  EVIDENCE_MANIFEST_VERSION,
  isApprovedForPublishing,
  type EvidenceCapture,
} from "@/lib/evidence-manifest";

export type EvidenceBadgeState = "authentic" | "under_review" | "illustrative" | "no_record";

export interface EvidenceBadgeProps {
  /** Manifest entry driving the badge. Null explicitly opts into no_record. */
  entry: EvidenceCapture | null;
  /** Optional override caption for internal surfaces (docs, IC decks). */
  caption?: string;
}

export interface BadgeRender {
  state: EvidenceBadgeState;
  label: string;
  detail: string;
  tone: "positive" | "neutral" | "caution" | "refused";
}

/** Pure badge derivation — the render policy the component enforces. */
export function classifyEvidence(entry: EvidenceCapture | null): BadgeRender {
  if (!entry) {
    return {
      state: "no_record",
      label: "No evidence record",
      detail:
        "This visual has no entry in the evidence manifest and must not be presented as product footage.",
      tone: "refused",
    };
  }
  if (entry.sourceEnv === "illustrative") {
    return {
      state: "illustrative",
      label: "Illustrative",
      detail: "Conceptual texture only — this visual does not depict real application data.",
      tone: "neutral",
    };
  }
  if (isApprovedForPublishing(entry)) {
    const by = entry.approval.approvedBy ?? "unknown";
    const at = entry.approval.approvedAt
      ? new Date(entry.approval.approvedAt).toLocaleDateString()
      : null;
    return {
      state: "authentic",
      label: "Authentic product capture",
      detail: at
        ? `Approved by ${by} on ${at} — seeded non-production data.`
        : `Approved by ${by} — seeded non-production data.`,
      tone: "positive",
    };
  }
  if (entry.approval.status === "rejected" || entry.approval.status === "withdrawn") {
    return {
      state: "no_record",
      label: entry.approval.status === "withdrawn" ? "Withdrawn" : "Not approved",
      detail: "This capture was rejected or withdrawn during review and may not be published.",
      tone: "refused",
    };
  }
  return {
    state: "under_review",
    label: "Product capture — under review",
    detail:
      "Captured from the real product against seeded data; awaiting human approval before marketing use.",
    tone: "caution",
  };
}

/** Lookup helper used by marketing surfaces that only know a route + persona. */
export function findEvidenceEntry(
  route: string,
  persona: EvidenceCapture["persona"],
  viewport: EvidenceCapture["viewport"] = "desktop-1440",
): EvidenceCapture | null {
  const entries = (manifestJson as { entries?: EvidenceCapture[] }).entries ?? [];
  return (
    entries.find((e) => e.route === route && e.persona === persona && e.viewport === viewport) ??
    null
  );
}

/** Tone class map — one source of truth for the badge's color language.
 *  Uses the QUE workspace semantic palette (--que-*) so the badge inherits the
 *  same signal language as every operational surface (§2.1 axes, §2.4 icon policy). */
export const TONE_CLASSES: Record<BadgeRender["tone"], string> = {
  positive: "que-evidence-badge--success",
  neutral: "que-evidence-badge--neutral",
  caution: "que-evidence-badge--warning",
  refused: "que-evidence-badge--danger",
};

/** Build-time sanity anchor: the manifest version this bundle ships with. */
export const BUNDLED_EVIDENCE_MANIFEST_VERSION =
  (manifestJson as { version?: string }).version ?? "unknown";

export { EVIDENCE_MANIFEST_VERSION, manifestJson };
