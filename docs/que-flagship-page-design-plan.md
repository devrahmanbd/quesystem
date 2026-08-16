# QUE Flagship Page — Signal Atlas Design Plan

## Decision

The attached master prompt is the binding specification for this redesign. Three visual directions were generated and reviewed: **Prism Control**, **Ledger Cinema**, and **Signal Atlas**. Signal Atlas is the selected direction because it best preserves QUE’s existing dark mineral identity while making the product, workflow, and category legible to an executive buyer. It has enough visual variance to feel authored, but it does not depend on decorative gradients or an abstract visual metaphor that competes with the product.

> The first impression should be: “This looks like a serious product.” The second should be: “I understand what they do.” The third should be: “Their product looks excellent.” The fourth should be: “I want to see a demo.”

## Design dials

| Dial                       | Value | Guardrail                                                                                                          |
| -------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------ |
| Design variance            |  8/10 | Use asymmetric compositions and distinct scenes; do not repeat centered card grids.                                |
| Motion intensity           |  8/10 | Motion must show causality, hierarchy, and state; no animation without meaning.                                    |
| Visual density             |  5/10 | Product surfaces can be information-rich, but the surrounding page must breathe.                                   |
| Typographic expressiveness |  8/10 | Use a strong grotesk display system, tight tracking, deliberate line breaks, and restrained kinetic reveals.       |
| Product visual fidelity    |  9/10 | Show realistic booking, schedule, customer, staff, capacity, and handoff states; label illustrative data honestly. |

## Brand direction

Signal Atlas combines premium B2B software, editorial composition, and a cinematic operational map. The canvas is deep midnight ink with restrained mineral texture and thin cartographic lines. Solar yellow is the single memorable brand accent and is reserved for the active operational signal, conversion actions, selected states, and meaningful motion. Cool blue is a secondary system color for navigation and context. White and graphite carry the information hierarchy. No purple AI gradients, rainbow gradients, random glow, decorative blobs, or glass surfaces without a clear hierarchy role.

Typography uses the strongest available self-hosted contemporary grotesk for display and a clean reading sans for body copy. Operational metadata uses a compact mono style. Display text is large and editorial, but copy remains specific: bookings, availability, team capacity, customer updates, resource allocation, and synchronized operations. The page must never use generic phrases such as “unlock your potential” or “seamless powerful effortless.”

The visual language uses a disciplined 10px radius for product shells, sharper corners for editorial blocks, hairline borders only where they improve grouping, and soft directional shadows rather than pervasive elevation. Depth comes from layered product windows, controlled perspective, and route lines that explain how a booking moves through the system.

## Scene architecture

| Scene                   | Narrative job                                              | Visual composition                                                                                                                                                                     | Interaction / motion                                                                                                                     |
| ----------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 00. Navigation          | Establish confidence and orientation.                      | Sparse nav with QUE mark, platform/solutions/resources/company, sign-in, and one primary demo action.                                                                                  | Settles into position on entry; transitions from transparent to ink surface on scroll.                                                   |
| 01. Category            | Explain what QUE is and who it serves.                     | Oversized headline beside the real product window. The hero route line begins at “booking created.”                                                                                    | Choreographed entrance: canvas, nav, headline lines, lede, CTA, then product. A restrained route line begins only after product arrival. |
| 02. The old way         | Make fragmented work visible without inventing statistics. | Calendar, message, spreadsheet, and notes fragments appear as a scattered operational field.                                                                                           | Scroll-driven convergence begins as the user moves toward QUE; each fragment connects to a corresponding operational decision.           |
| 03. The operating layer | Show the structural advantage.                             | Fragments consolidate into one QUE command surface with schedule, capacity, customer, and event stream.                                                                                | Pinned transformation scene using a controlled progress state; route lines merge and product panels settle into one system.              |
| 04. How it works        | Demonstrate causality.                                     | Five-step workflow timeline: booking created, availability checked, team notified, resources allocated, customer updated, operations synchronized.                                     | Active step advances from user scroll or keyboard controls; product state changes with the step rather than generic fade-ins.            |
| 05. Product depth       | Prove that the software is more than a promise.            | Product explorer with realistic states for schedule, follow-up, capacity, and customer context.                                                                                        | Tabs use `stateTransition`; selected state changes the internal product surface and metadata.                                            |
| 06. Systems map         | Explain the platform breadth without card clutter.         | One visual map connecting booking operations, scheduling, communication, resources, automation, reporting, and visibility.                                                             | Hover/focus highlights the relevant route and reveals one concise explanation. No decorative icon wall.                                  |
| 07. Proof               | Build trust without fabricated claims.                     | Real-content slots for customer stories, measured outcomes, logos, or integration evidence. If inputs are absent, show clearly marked replacement slots only in non-production review. | Proof panels enter as a deliberate editorial sequence; no invented numbers or testimonials.                                              |
| 08. Differentiation     | Explain why QUE is structurally different.                 | Comparison through workflow shape: fragmented coordination versus one controlled operating layer.                                                                                      | Before/after slider or keyboard-controlled comparison; the difference is operational structure, not vague adjectives.                    |
| 09. Conversion          | Make the next action calm and obvious.                     | High-contrast CTA band with one primary action, one secondary exploration path, and a trust note.                                                                                      | CTA has hover, focus, pressed, loading, success, and error states where a real form is connected.                                        |

## Product visualization rules

The product is the hero of the page. Product surfaces must use realistic information architecture: schedule lanes, booking status, staff ownership, capacity indicators, customer context, event history, and operational handoffs. All current demo values are illustrative and must not be presented as measured business outcomes. Until real screenshots or approved seeded captures are supplied, the visual should carry an explicit “illustrative workspace” label in the review build.

The product explorer must be decomposed into reusable components: `ProductWindow`, `ScheduleSurface`, `WorkflowTimeline`, `ContextPanel`, `SystemMap`, and `ProofSlot`. A giant page component is not acceptable for the final implementation.

## Motion system

The internal motion layer uses named patterns with centralized durations and cleanup:

| Pattern            | Purpose                                     | Default behavior                                                   |
| ------------------ | ------------------------------------------- | ------------------------------------------------------------------ |
| `revealUp`         | Introduce a block in the reading hierarchy. | Opacity plus transform; no layout animation.                       |
| `revealLines`      | Reveal an editorial headline line by line.  | Clip-path and transform with delayed stagger.                      |
| `productEnter`     | Establish the product as the visual proof.  | Perspective settle plus opacity; once per route entry.             |
| `staggerGroup`     | Sequence related labels or workflow steps.  | Small stagger, never simultaneous noise.                           |
| `magneticHover`    | Add restrained CTA physics.                 | Bounded pointer response; disabled on touch and reduced motion.    |
| `parallaxDepth`    | Separate layered product planes.            | Transform-only, bounded amplitude, disabled on mobile when costly. |
| `pinTransform`     | Communicate the before/after consolidation. | ScrollTrigger with cleanup and a static fallback.                  |
| `stateTransition`  | Explain product state changes.              | Crossfade/slide of the changed region, preserving context.         |
| `sectionCrossfade` | Transition between narrative scenes.        | Opacity and color-space shift; no generic fade-up stack.           |

All GSAP contexts and ScrollTriggers must be reverted on unmount. `prefers-reduced-motion` replaces cinematic sequences with immediate content visibility and restrained state transitions. No critical information may depend on motion.

## Responsive art direction

The page is intentionally composed for 1440px+, 1280px, 1024px, 768px, 390px, and 375px. Desktop can use layered perspective and pinned scenes. Tablet reduces depth and preserves hierarchy. Mobile re-composes each scene: the product surface becomes a readable vertical sequence, the old-way fragments become a short horizontal-to-vertical transformation, the systems map becomes a focused list with route highlighting, and the CTA remains thumb-reachable. The design must never simply stack the desktop cards.

## SEO and accessibility

The route must provide an accurate title, concise meta description, canonical URL, Open Graph and Twitter/X metadata, semantic heading order, and structured data where justified. Interactive product controls must be keyboard-operable with visible focus. Tabs must expose selected state and associated panels. All visual-only status indicators require text equivalents. Reduced-motion behavior, contrast, skip navigation, and screen-reader labels are mandatory.

## Anti-slop acceptance gate

The redesign is rejected if it can be mistaken for a generic AI-generated SaaS template, if the product is less legible than the decorative art, if sections repeat the same container/card pattern, if claims are fabricated, if motion is only decorative, if the mobile composition is mechanically stacked, or if removing the QUE logo would make the site visually indistinguishable from another SaaS landing page.

## Required real-content inputs before production launch

Customer logos, approved customer stories, measured operational outcomes, integration names, exact pricing/demo destination, and final product screenshots remain external inputs. The review build must label their absence rather than inventing them.

## References

[1]: https://owasp.org/Top10/2025/en/ "OWASP Top 10:2025"
[2]: https://www.framer.com/ "Framer"
[3]: https://webflow.com/ "Webflow"
