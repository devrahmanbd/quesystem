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
    src: "/marketing/que-features-grid.png",
    alt: "Illustrative QUE operating surface covering the calendar, the bookings workline, and customer history.",
  },
  whyQue: {
    src: "/marketing/que-why-disconnected.png",
    alt: "Illustrative view of the tools a service business runs that never speak to each other, with the calendar at the center.",
  },
};

/**
 * Derived and sibling surfaces that share the governed marketing chrome but
 * are not in the Phase 5 page key union (for example the Pricing route, which
 * currently renders with the features key).
 */
export const PAGE_EVIDENCE_IMAGES_EXTENDED: Record<string, EvidenceImageSpec> = {
  pricing: {
    src: "/marketing/que-pricing-preview.png",
    alt: "Illustrative preview of the day view inside a QUE workspace on the paid plan.",
  },
  solutions: {
    src: "/marketing/que-home-flow.png",
    alt: "Illustrative flow of one booking through the whole QUE operating surface.",
  },
};

/**
 * Phase 8 evidence imagery keyed by the documentation/resources page union.
 */
export const PHASE_8_EVIDENCE_IMAGES: Record<Phase8Page, EvidenceImageSpec> = {
  documentation: {
    src: "/marketing/que-product-resources.png",
    alt: "Illustrative documentation library view covering QUE concepts, bookings, scheduling and integrations.",
  },
  resources: {
    src: "/marketing/que-resources-editorial.png",
    alt: "Illustrative editorial cover of the QUE ideas and playbook library.",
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
      src: "/marketing/que-sol-clinics.png",
      alt: "Illustrative quiet schedule surface representing careful handling of booking data under QUE.",
      label: "ILLUSTRATIVE — quiet data-handling surface",
    },
    "/legal/terms": {
      src: "/marketing/que-sol-multiloc.png",
      alt: "Illustrative multi-location operations surface representing governance boundaries under QUE.",
      label: "ILLUSTRATIVE — operations governance surface",
    },
    "/security": {
      src: "/marketing/que-security.png",
      alt: "Illustrative layered defense diagram of the QUE self-hosted security model.",
      label: "ILLUSTRATIVE — QUE layered security model",
    },
    "/refund-policy": {
      src: "/marketing/que-brand-flow.png",
      alt: "Illustrative signal-flow diagram representing how decisions flow to commitments.",
      label: "ILLUSTRATIVE — commitment flow diagram",
    },
    "/contact": {
      src: "/marketing/que-contact-warm.png",
      alt: "Illustrative warm QUE brand surface shown alongside the contact form.",
      label: "ILLUSTRATIVE — QUE brand surface",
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
