# QUE Phase 3 Visual Production Contract

**Phase:** 3 — Product evidence library, imagery system, diagrams, and contrast upgrade
**Status:** Baseline for visual production

## Signal Atlas visual language

Signal Atlas is a visual system for making operational state legible. Mineral-night surfaces create a quiet field for evidence. Electric signal blue marks the primary route. Aqua marks live or accepted state. Violet may indicate system energy or a secondary relationship. Coral marks attention, risk, or a required decision. These meanings must remain stable across pages.

Color is not the only carrier of meaning. Every state needs a label, icon, text treatment, or shape distinction. Contrast must support reading before atmosphere. Glass surfaces use the closed material tokens already defined by `src/lib/imagery-policy.ts`; new blur, border, shadow, or alpha values require a registry decision.

## Imagery rules

Marketing surfaces use self-hosted product captures, approved fixture captures, locally authored SVG diagrams, and clearly labeled conceptual illustrations. Stock photography and third-party image CDNs are prohibited. Faces appear only inside approved tenant-demo captures and must be synthetic or authorized. A generated atmospheric image may support an editorial transition, but it must never be mistaken for a QUE product screen.

Every image receives meaningful alt text unless it is purely decorative. Product evidence alt text describes the visible workflow and state. Conceptual art alt text describes the idea it represents and includes “conceptual illustration” when confusion is possible. Decorative texture receives an empty alt attribute and no duplicate caption.

## Hero scene contract

A page may use one dominant composed device scene: a product panel with a restrained tilt and an aurora reflection. The existing imagery policy pins the perspective and tilt bounds. The scene must not be the only explanation of the product. The first viewport must contain readable text and a clear action without requiring animation or image loading.

## Diagram contract

Architecture and workflow diagrams use pure SVG with a consistent 1.5px primary stroke, hairline grid, mono labels, explicit arrow direction, and a legend when color or line style carries meaning. Every diagram has a text equivalent in the page narrative or an adjacent details disclosure. Nodes represent real system boundaries or explicitly conceptual steps; a diagram must not imply an integration or feature that the product-truth ledger does not support.

A workflow diagram should show actor, trigger, state transition, ownership, and recovery path. An architecture diagram should show trust boundary, data boundary, storage, queue or cache where relevant, external provider, and operator responsibility. Arrows must not terminate ambiguously. Labels must remain readable at mobile widths.

## Motion contract

Motion explains hierarchy, state, and continuity. It may reveal a section, trace a workflow, or bring a live-state marker into focus. It may not delay access to the message, hide evidence, simulate a result that has not occurred, or add urgency through countdowns or strobing. All motion must have a `prefers-reduced-motion: reduce` equivalence that preserves content, order, labels, and action.

Interactive motion must be cancellable, must not trap focus, and must not rely on hover for essential information. Decorative parallax and tilt must stay within the existing visual policy bounds. Animation should stop when an element is no longer relevant or when the page is backgrounded where applicable.

## Responsive composition

The visual story must remain coherent at mobile, tablet, desktop, and wide desktop widths. A device scene may flatten or become a stacked evidence panel on small screens. A diagram may switch to a vertical flow with explicit connectors. Bento tiles may become a reading sequence rather than a compressed grid. No essential proof may be clipped, require horizontal scrolling, or depend on a hover-only tooltip.

## Contrast and focus

Text and interactive controls must meet the project’s accessibility contract in every supported state, including overlays, glass panels, error states, disabled controls, and reduced-motion mode. Focus-visible treatment must remain visible against mineral-night surfaces and bright action surfaces. Attention colors cannot be the sole distinction for risk, success, or live state.

A visual review must inspect the first viewport, long-form reading rhythm, interactive states, error and empty states, mobile re-composition, keyboard focus, and reduced-motion rendering. Screenshots should be captured at the same breakpoints as the flagship QA suite so visual regressions are comparable.

## Visual evidence captions

A caption is part of proof, not decorative metadata. It should state what the reader is seeing, which role or state applies, and what conclusion the evidence supports. For example: “Operator view — a seeded booking request is assigned to a visible owner; no customer data is used.” Avoid captions such as “Powerful dashboard” or “The future of scheduling.”

## Production checklist

Before a visual asset enters a page, confirm its source class, claim IDs, route/page IDs, state, role, redaction, alt text, caption, breakpoint coverage, contrast, reduced-motion fallback, and owner. If any item is unknown, the asset is `review-required` and cannot be used as current-product proof.
