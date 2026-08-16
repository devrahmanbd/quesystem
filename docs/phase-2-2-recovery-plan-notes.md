# Phase 2.2 recovery-plan notes

## PDF audit checkpoint

Pages 8-10 of `QUE_—_Product_Experience_Recovery_Plan.pdf` do **not** define Recovery Plan Phase 2.2. They cover later sections:

- **Page 8:** Phase 3.1 public narrative rewrite and Phase 3.2 evidence-based public visuals.
- **Page 9:** Phase 3.3 landing architecture and Phase 3.4 public performance/SEO.
- **Page 10:** Section 4.1 Prism Control shell and the start of **4.2 Make the Workline the signature**.

This means the exact **2.2** acceptance criteria must be on earlier pages, immediately after the Phase 2.1 material already implemented.

## Exact Phase 2.2 scope from the PDF

Phase 2 sits under **“Brand Contract: Fix the Foundation Before More Routes.”** The section-level acceptance statement says a user should see **one QUE identity** across the logo, favicon, public header, subscriber shell, typography, action color, and icon language.

### 2.2 Typography and data rhythm

The checklist on page 6 defines five requirements:

1. **Standardize Sora for display hierarchy, Manrope for all interface reading, and JetBrains Mono only for time, IDs, counters, timestamps, currency, and compact status metadata.**
2. **Remove unneeded global font families and public Google Fonts stylesheet loading.** Self-host approved webfont subsets or use the project’s optimized local font-loading path with `font-display: swap`.
3. **Enable tabular numerals** for calendars, time, money, counts, and percentages to prevent perceptual jitter.
4. **Define one scale** for page titles, object titles, data labels, supporting copy, and metadata; do not use large editorial serif moments inside operational screens.
5. **Audit all visible copy for direct, action-based language.** Users manage bookings, resolve follow-up, and open a calendar; they never “activate a workflow artifact.”

### Adjacent constraints that affect 2.2 implementation

- Phase **2.1** explicitly requires semantic aliasing, state audits, opaque fallbacks, and aurora containment; the typography work must inherit this locked visual system rather than create a new route-specific identity.
- Phase **2.3** establishes the logo and wordmark source-of-truth path, which means 2.2 should avoid introducing typography-based logo substitutes.
- Phase **2.4** replaces icon fonts with typed SVG icons, which means any typographic hierarchy should preserve readable labels rather than relying on icon-only navigation.

### Working interpretation for implementation

Phase 2.2 is not just a font swap. It requires a **typed, route-aware typography contract** that differentiates public/editorial surfaces from subscriber operational surfaces, narrows monospace usage to verified data contexts, removes legacy font-loading drift, and adds machine-checkable audits for scale, tabular numerals, and forbidden editorial/operator language inside authenticated product screens.
