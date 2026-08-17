# Live public IA audit — 2026-08-17

Source: https://que.qubickle.com/

The deployed home page title is “QUE — The operations layer for booking-led teams.” The visible top navigation currently exposes only `System`, `Roles`, `Why QUE`, `Sign in`, and `Start with QUE`. It does not expose the requested parent-page groups for Product, Solutions, Resources, Company, or Pricing.

The page exposes a large in-page table of contents with items including Hero, The first signal, Proof strip, The operating model, Product surface, What QUE replaces, Adoption path, Who QUE is for, Architecture trust block, Evidence gallery, FAQ, Final CTA, Motion and accessibility notes, Internal links, and Editorial references. The presence of these labels indicates that extensive editorial and documentation-style material is being rendered in the home page rather than being distributed across dedicated parent routes.

The live page’s extracted content includes explicit internal-link and editorial-reference sections after the main conversion story. The first viewport visually presents a dark Signal Atlas hero with “Make the day feel obvious.”, a product illustration, two CTAs, and a top navigation that is too shallow for the requested product-led SaaS architecture.

The current local home route confirms the composition source: `src/routes/index.tsx` renders both `QueFlagshipLanding` and `HomeContentPage`; it also defines FAQ data and emits FAQ JSON-LD at the home route. `src/routes/index.tsx` contains a large legacy landing implementation and a `PublicNav` component, but the primary `Landing()` return currently delegates the public home to the flagship landing plus HomeContentPage rather than a focused landing-only composition.

Required correction: make Home a focused conversion narrative with a restrained number of sections; move FAQ, editorial references, documentation/resource content, proof/evidence galleries, role explanations, and deep product/solution narratives to their dedicated routes; replace the shallow header with grouped parent navigation and a Cal.com-style accessible mega menu; preserve tenant-host behavior, auth CTAs, SEO metadata, consent, and security boundaries.
