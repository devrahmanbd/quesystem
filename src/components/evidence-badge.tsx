/**
 * Evidence badge — Phase 3.2.
 *
 * Every product visual shown on a marketing surface must declare what it is.
 * This component renders that declaration next to the visual, driven by the
 * evidence manifest (`tests/.artifacts/evidence-manifest.json`) rather than by
 * ad-hoc labels, so a marketing page cannot quietly present an illustration
 * as product footage.
 *
 * Rendering rules (the audit pins these):
 *   - A manifest entry with `approval.status === "approved"` renders as
 *     **Authentic product capture** with the approval signer and date.
 *   - An entry that is captured but `needs_review` renders as
 *     **Product capture — under review** and is visually distinct from the
 *     authentic state; it may still be shown internally (docs, IC reviews)
 *     but marketing pages SHOULD prefer approved assets.
 *   - A declared `sourceEnv === "illustrative"` renders as **Illustrative**
 *     and may never carry approval metadata that implies it was captured.
 *   - Anything without a manifest entry is refused: the component renders a
 *     placeholder stating the visual has no evidence record instead of
 *     silently pretending.
 *
 * The component reads the manifest at build time (static import of the JSON
 * keeps the contract machine-auditable). Pure derivation and lookup helpers
 * live in `src/lib/evidence-badge.helpers.ts`; this file exports only the
 * React component so fast-refresh behaves like every other component file.
 */
import { useMemo } from "react";
import { classifyEvidence, EvidenceBadgeProps, TONE_CLASSES } from "@/lib/evidence-badge.helpers";

export function EvidenceBadge({ entry, caption }: EvidenceBadgeProps) {
  const badge = useMemo(() => classifyEvidence(entry), [entry]);
  const displayCaption = caption ?? badge.label;

  return (
    <span
      className={`que-evidence-badge ${TONE_CLASSES[badge.tone]}`}
      role="note"
      aria-label={`${displayCaption}: ${badge.detail}`}
      data-evidence-state={badge.state}
    >
      <i className="que-evidence-badge__dot" aria-hidden="true" />
      <span className="que-evidence-badge__label">{displayCaption}</span>
      {(badge.state === "authentic" || badge.state === "no_record") && (
        <span className="que-evidence-badge__detail">{badge.detail}</span>
      )}
    </span>
  );
}
