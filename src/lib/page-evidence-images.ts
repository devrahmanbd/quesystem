/**
 * QUE redesign — illustrative product-surface imagery shared by the governed
 * marketing renderers (Phase 5, Phase 8, Phase 10) and any derived route.
 *
 * Every image below is an AI-generated product surface or brand-world
 * illustration. None of it is a screenshot of a real customer workspace and
 * every rendered page captions it as ILLUSTRATIVE so no visual ever presents
 * itself as a measured customer outcome.
 */
import type { Phase5PageKey } from "@/lib/phase-5-content-contract";
import type { Phase8Page } from "@/lib/phase-8-content-contract";

export type TrustPageRoute =
  "/contact" | "/legal/privacy" | "/legal/terms" | "/refund-policy" | "/security";

export interface EvidenceImageSpec {
  src: string;
  alt: string;
}

export const PAGE_EVIDENCE_IMAGES: Record<Phase5PageKey, EvidenceImageSpec> = {
  features: {
    src: "/marketing/que-product-booking.png",
    alt: "Illustrative QUE operating surface covering bookings, capacity, and team assignment.",
  },
  whyQue: {
    src: "/marketing/que-product-schedule.png",
    alt: "Illustrative schedule and operations view showing a coordinated team week.",
  },
};

/**
 * Derived and sibling surfaces that share the governed marketing chrome but
 * are not in the Phase 5 page key union (for example the Pricing route, which
 * currently renders with the features key).
 */
export const PAGE_EVIDENCE_IMAGES_EXTENDED: Record<string, EvidenceImageSpec> = {
  pricing: {
    src: "/marketing/que-product-team.png",
    alt: "Illustrative multi-location team operations surface under one workspace.",
  },
  solutions: {
    src: "/marketing/que-product-customer.png",
    alt: "Illustrative customer-facing booking surface for a QUE-powered service business.",
  },
};

/**
 * Phase 8 evidence imagery keyed by the documentation/resources page union.
 */
export const PHASE_8_EVIDENCE_IMAGES: Record<Phase8Page, EvidenceImageSpec> = {
  documentation: {
    src: "/marketing/que-product-resources.png",
    alt: "Illustrative implementation library view covering QUE documentation and planning material.",
  },
  resources: {
    src: "/marketing/que-product-team.png",
    alt: "Illustrative team operations surface under the QUE resource guide.",
  },
};

export const PHASE_8_EVIDENCE_LABELS: Record<Phase8Page, string> = {
  documentation: "ILLUSTRATIVE — QUE documentation library",
  resources: "ILLUSTRATIVE — QUE resource planning surface",
};

/**
 * Trust/legal page evidence imagery keyed by route so the same renderer can
 * pick a fitting brand-world illustration per page without branching inside
 * the component.
 */
export const TRUST_EVIDENCE_IMAGES: Record<TrustPageRoute, EvidenceImageSpec & { label: string }> =
  {
    "/legal/privacy": {
      src: "/marketing/que-product-schedule.png",
      alt: "Illustrative calendar surface representing scheduled data handling under QUE.",
      label: "ILLUSTRATIVE — scheduled data handling surface",
    },
    "/legal/terms": {
      src: "/marketing/que-product-team.png",
      alt: "Illustrative team operations surface representing governance boundaries under QUE.",
      label: "ILLUSTRATIVE — team governance surface",
    },
    "/security": {
      src: "/marketing/que-hero-cinema.png",
      alt: "Illustrative control-room view representing the security posture of QUE operations.",
      label: "ILLUSTRATIVE — QUE operational control surface",
    },
    "/refund-policy": {
      src: "/marketing/que-brand-flow.png",
      alt: "Illustrative signal-flow diagram representing how decisions flow to commitments.",
      label: "ILLUSTRATIVE — commitment flow diagram",
    },
    "/contact": {
      src: "/marketing/que-product-customer.png",
      alt: "Illustrative customer communication surface used when reaching the QUE team.",
      label: "ILLUSTRATIVE — customer communication surface",
    },
  };

/**
 * Resolve an evidence image for any governed marketing page regardless of
 * which content contract rendered it. Returns undefined when no deliberate
 * mapping exists so callers can fall back gracefully instead of showing a
 * placeholder that would read as product proof.
 */
export function evidenceForPage(page: string): EvidenceImageSpec | undefined {
  const direct = PAGE_EVIDENCE_IMAGES[page as Phase5PageKey];
  if (direct) return direct;
  const extended = PAGE_EVIDENCE_IMAGES_EXTENDED[page];
  if (extended) return extended;
  return undefined;
}
