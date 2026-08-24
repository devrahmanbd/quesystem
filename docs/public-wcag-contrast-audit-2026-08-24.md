# Public WCAG and Contrast Audit

**Date:** 2026-08-24
**Scope:** The 21 canonical public routes in the local production candidate.
**Status:** The verified **solid-surface public control** contrast failures were repaired and a complete 21-route, two-viewport recheck passed. This remains a focused technical audit, not a blanket WCAG 2.2 AA conformance certification.

## Executive summary

The audit rendered every canonical public route at **375 × 812** and **1440 × 900** with reduced motion enabled, producing **42 route/viewport checks**. The automated semantic and keyboard probes found no missing titles, landmark-count defects, missing visible H1s, missing image `alt` attributes, unnamed controls or links, unresolved `aria-controls` targets, focusable controls inside `aria-hidden` containers, broken skip-link targets, or initial-tab focus failures.

The initial release blocker was visual: the shared Meridian Blue control surface `#356DFF` was repeatedly paired with text colors below the **4.5:1** normal-text minimum defined by WCAG 2.2 SC 1.4.3. The most widespread form—white text on that blue—was **4.39:1** and appeared on shared navigation and flagship calls to action across 20 public routes. WCAG treats the threshold as unrounded, so 4.39:1 does not meet AA for normal-size text.[1]

> This is a **read-only local-candidate audit**, not a declaration about the already deployed site. The deployed build must be rechecked after its assets and CSS are deployed.

## Coverage and method

| Dimension                              |                                                                           Coverage |
| -------------------------------------- | ---------------------------------------------------------------------------------: |
| Canonical public routes                |                                                                                 21 |
| Rendered route/viewport checks         |                                                                                 42 |
| Viewports                              |                                               Mobile 375 × 812; desktop 1440 × 900 |
| Motion setting                         |                                                   `prefers-reduced-motion: reduce` |
| Structural/keyboard blockers           | 0 WCAG-structure blockers; 7 local runtime console entries investigated separately |
| Targeted contrast measurements         |                                                                                 14 |
| Visible solid-surface control findings |                          88 raw observations; 82 route/control-unique observations |
| Sub-3:1 contrast findings              |                                                                                  0 |

The route matrix covered `/`, `/features`, `/why-que`, `/pricing`, `/solutions`, all three solution-detail routes, all four platform routes, `/resources`, `/security`, `/contact`, `/blog`, `/docs`, `/documentation`, both legal routes, and `/refund-policy`.

The route audit checked the rendered document title, exactly one `main`, header/footer presence, exactly one visible H1, alternative text presence, accessible names for links and controls, `aria-controls` references, hidden-focusable conflicts, and skip-link validity. It then used keyboard input to verify that the first tab stop is the skip link, activation lands on `main#que-main-content`, and the first 16 keyboard stops do not lose focus or lack a detectable indicator. This gives useful evidence for SC 2.4.1, SC 2.4.7, and SC 4.1.2, but it is not a substitute for assistive-technology testing.[2] [3] [4]

The solid-surface contrast scan measured visible interactive text against its computed opaque background. It intentionally reports only controls where the rendered background can be calculated without making unsupported assumptions about image, gradient, or translucent layers.

## Initial verified findings

| Priority | Finding                                                                      | Evidence                                                                                                    | Affected routes                                                                                                 | WCAG impact                                                                                                                  |
| -------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| P0       | Shared white-on-blue CTA text is below AA.                                   | `#FFFFFF` on `#356DFF` measures **4.39:1**.                                                                 | 20 routes: every audited public route except `/`.                                                               | Fails SC 1.4.3 for normal-size CTA/navigation text.                                                                          |
| P0       | Home primary interactions use additional sub-AA blue pairings.               | `#101800` on `#356DFF`: **4.15:1**; `#0B1727` on `#356DFF`: **4.10:1**; `#07111F` on `#356DFF`: **4.31:1**. | `/`, both viewports.                                                                                            | Fails SC 1.4.3 where these are normal-size labels.                                                                           |
| P0       | Selected-state tabs/chips use an under-contrasted dark-blue-on-blue pairing. | `#071A33` on `#356DFF` measures **3.97:1**.                                                                 | `/solutions`, `/solutions/clinics-medspas`, `/solutions/studios-salons`; 10 observations across both viewports. | Fails SC 1.4.3 for selected text labels; assess the selected-state boundary separately for SC 1.4.11.                        |
| P0       | Pricing primary CTA uses under-contrasted blue-on-navy text.                 | `#356DFF` on `#071A33` measures **3.97:1**.                                                                 | `/pricing`, both viewports.                                                                                     | Fails SC 1.4.3 for normal-size CTA text.                                                                                     |
| P1       | Two local-candidate hero/product images return 404.                          | `/manus-storage/que-booking-meridian_18ee091a.jpg` and `/manus-storage/que-hero-workline_330881e0.jpg`.     | `/`, observed during both viewport passes.                                                                      | Runtime/asset issue, not automatically a WCAG failure; recheck final deployment and confirm alternatives remain appropriate. |

### What passed in the automated route matrix

The 42 rendered route checks found **no semantic or initial keyboard blockers** under the implemented probes. In particular, each tested public route exposed a title, one `main`, a header, a footer, one visible H1, a valid skip link to `main#que-main-content`, named controls and links, image `alt` attributes, and resolved `aria-controls` targets. The first keyboard stop was the skip link and activation moved focus to the main landmark. This supports the intended bypass mechanism described by SC 2.4.1.[3]

The first 16 keyboard stops per route/viewport also retained focus and exposed a detectable visual indicator. That is positive evidence for the tested paths under SC 2.4.7, which requires a visible focus indicator for keyboard-operable interfaces.[2] It does not prove every conditional menu, dialog, hover state, or third-party control across all interactions.

## Contrast pattern analysis

| Rendered pair          |  Ratio | Occurrences | Primary selectors                                     | Recommendation                                                                                                                             |
| ---------------------- | -----: | ----------: | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `#FFFFFF` on `#356DFF` | 4.39:1 |          68 | `.que-site-nav__cta`, `.que-flagship__primary-button` | Change the shared action blue or text treatment to a pair that clears **at least 4.5:1 unrounded**, preferably with a small safety margin. |
| `#071A33` on `#356DFF` | 3.97:1 |          10 | Active solution, clinic, and studio tabs              | Use an AA-safe selected-state foreground/background pair consistently across the three interactive systems.                                |
| `#356DFF` on `#071A33` | 3.97:1 |           2 | Pricing `.que-flagship__primary-button`               | Give the pricing CTA a dedicated token rather than reversing a non-compliant shared pair.                                                  |
| `#0B1727` on `#356DFF` | 4.10:1 |           2 | Home `Morning` active chip                            | Align the active-chip token with the repaired selected-control token.                                                                      |
| `#101800` on `#356DFF` | 4.15:1 |           4 | Home `.que-flagship__primary-button`                  | Remove the legacy dark/lime foreground override from the blue action treatment.                                                            |
| `#07111F` on `#356DFF` | 4.31:1 |           2 | Home `.que-site-nav__cta`                             | Normalize the home navigation CTA to the repaired shared action token.                                                                     |

The shared control issue has an exact source path in `src/styles.css`: the final `.que-site-nav__cta` and `.que-site-nav__mobile-cta` rule sets `background: #356dff` with `color: #ffffff`. The primary-button base also carries older foreground choices in some page contexts. The active-state cluster is separately expressed by `.que-solutions-page__switch-btn--active`, `.que-clinics-page__staff-tab--active`, `.que-clinics-page__model-tab--active`, `.que-clinics-page__reschedule-dot--active`, and `.que-studios-page__type-tab--active`. This makes the remediation low-risk: introduce named action and selected-state tokens, then retest every call site rather than patching each route independently.

## Initial remediation sequence

| Order | Action                                                                                                                                                 | Completion evidence                                                                                      |
| ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
|     1 | Define a single **AA-safe Meridian action token** for normal-size CTA text and apply it to shared primary and navigation CTA rules.                    | All visible `#356DFF` CTA pairings measure at least 4.5:1 unrounded at 375 px and 1440 px.               |
|     2 | Define a separate AA-safe selected-control token for tabs, chips, and status-like selected states.                                                     | The solution, clinic, and studio selected controls pass at both audited viewports.                       |
|     3 | Remove legacy foreground overrides from home and pricing CTA contexts, or provide explicit compliant variant tokens.                                   | Home `Start with QUE`, `Morning`, and pricing CTA no longer appear in the solid-control failure report.  |
|     4 | Repair or map the two `/manus-storage/` assets in the local/deployed asset pipeline, then rerun the read-only network probe.                           | No 404 request for the two asset URLs in a production-candidate check.                                   |
|     5 | Re-run this full 21-route matrix, then conduct manual screen-reader checks for the mega menu, mobile menu, dialogs, search, tabs, and form validation. | Updated report has no SC 1.4.3 control findings and documents assistive-technology/browser combinations. |

## Repair and revalidation result

The shared public action system was consolidated into medium naval-blue and porcelain tokens in `src/styles.css`. The repaired surface is `#2D5BBA` with `#F7F9FF` foreground text for primary calls to action, with a deeper selected-control surface and the same porcelain text for active tabs and chips. The repair applies to navigation CTAs, flagship CTAs, the pricing CTA, the home active chip, and the solution-detail selected-control families. Late, explicit declarations prevent legacy page-scoped foreground overrides from returning on those components.

The repair also adds a short glint transition only on hover or visible focus, plus a 160–180 ms transform/background response. These effects are disabled under `prefers-reduced-motion: reduce`; keyboard activation remains immediate. The motion therefore supplements the action feedback rather than becoming the only state signal.

The rendered solid-surface control contrast recheck **passed with zero findings** across all 21 public routes at 375 × 812 and 1440 × 900. The structural, naming, skip-link, and initial keyboard probes also found no semantic or initial-keyboard problems in the 42 route/viewport checks. The production Node/SSR build and SSR verifier completed successfully with inert local validation variables.

The home route still emitted five local-candidate 404 console entries for the two `/manus-storage/` resources. These remain a deployment/asset-path follow-up rather than a measured SC 1.4.3 control failure.

The contrast pass covers only opaque rendered control surfaces. The existing manual-review boundary remains: validate image/gradient/translucent text, browser zoom/text spacing, assistive-technology interactions, conditional menus/dialogs, and transactional form states after deployment. Re-run this matrix on the deployed build before claiming production accessibility status.

## Visual-system enhancement — 2026-08-24

The public layer now has a clearer **Signal Meridian** visual system rather than a button-only color repair. A deep-horizon canvas and raised mineral surfaces remain the reading planes. High-value hero surfaces carry a sky-blue horizon field with a restrained coral radial signal, while the hero accent text moves from porcelain to sky-blue. Product frames, section labels, and secondary controls now provide recurring sky/coral landmarks that make the palette visible away from the primary CTA.

The interactive action system uses an AA-safe medium naval-blue surface with porcelain text, a deeper selected-control state, and a glass secondary action. Hover and visible-focus states add a short surface/glint response; active controls have a compact press response. These transitions use color, transform, and opacity only, and are removed under `prefers-reduced-motion: reduce`. The visual capture was reviewed at desktop size and the full 21-route, mobile-and-desktop solid-control scan continued to report **0 contrast findings**.

## Light-mineral rebalance — 2026-08-24

The palette was then rebalanced to remove the near-black/deep-blue visual weight. The public canvas now begins with a warm mineral field; hero and product-surface energy comes from sky-blue and restrained coral, while navigation and documentation cards use porcelain surfaces with dark mineral foregrounds. This preserves the medium-blue action color as an emphasis, rather than making blue the entire page background.

Desktop and mobile visual review confirmed a readable porcelain navigation bar, a light sky/coral hero composition, and a compact mobile hierarchy that retains the primary action. The home product frame also now degrades gracefully: if a decorative generated image is unavailable, the page renders an original labeled booking-workline surface rather than raw alternate text or a broken-image icon.

During this review, the route-wide contrast scanner detected documentation cards resolving to a dark teal `--qf-paper` token while retaining dark text, at 1.67:1. The shared paper token was corrected to porcelain and the entire 21-route matrix was rerun. The resulting solid-surface control scan returned **0 findings** at 375 × 812 and 1440 × 900; structural, skip-link, initial-keyboard, and reduced-motion checks found no semantic or keyboard regressions in the 42 route/viewport probes. The audit reporter still lists nine local home-route 404 console entries, all runtime asset advisories rather than contrast, focus, or semantic defects.

## Limitations and follow-up boundaries

This is a focused technical audit, not a legal certification or an exhaustive assistive-technology conformance assessment. It did not exercise authentication, purchase, form submission, cookies customization, or state-changing flows. It also did not assert contrast on text over imagery, gradients, or translucent backgrounds, inspect every zoom/text-spacing configuration, or test with real screen-reader combinations. Those need a subsequent manual accessibility pass after deployment.

The two 404s were observed in the local candidate environment. Because the `/manus-storage/` paths may be mapped differently in final hosting, they are recorded as a **deployment risk** rather than a claim that the live site currently has broken images.

## References

[1]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html "W3C — Understanding SC 1.4.3 Contrast (Minimum)"
[2]: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html "W3C — Understanding SC 2.4.7 Focus Visible"
[3]: https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html "W3C — Understanding SC 2.4.1 Bypass Blocks"
[4]: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html "W3C — Understanding SC 4.1.2 Name, Role, Value"
