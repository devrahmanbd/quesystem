# Home and Dashboard Polish Audit

**Date:** 2026-08-22
**Direction:** Signal Atlas: Tactical Luminosity
**Scope:** `QueFlagshipLanding`, `TeamShell`, `DecisionDeck`, `OwnerWorkspaceRunway`, and shared styles

## What is already working

The public home page already has a clear mineral-night foundation, a product-led hero, deliberate Signal Lime action treatment, a skip link, and a restrained visual grid. The authenticated workspace already avoids the generic equal-card dashboard pattern: it has a workline, one governed decision, a chronological run sheet, and explicit loading, empty, and recovery states.

The polish pass must therefore **intensify the existing system rather than replace it**. It should not introduce a second color language, generic glass panels, copied component-library visuals, or distracting animation.

## Home-page audit

| Area                    | Current observation                                                                                                                                                    | Targeted polish                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Hero decision hierarchy | The headline and product composition already lead clearly, but the supporting operational cues need a more intentional seam that joins content to the product surface. | Add a compact signal seam and align live-state treatment between eyebrow, product caption, and primary action. |
| Primary actions         | The lime action is legible, while the secondary action can recede too far and neither action expresses the shared orbit-control feedback.                              | Add guaranteed focus-visible rings, 0.97 active response, narrow hover orbit, and equal-height mobile sizing.  |
| Copy rhythm             | Hero type is assertive, but adjacent inline treatment needs reliable word separation and a clearer reading pause before the product preview.                           | Correct inline headline spacing and strengthen line-length/measure at compact widths.                          |
| Product preview         | The dark surface communicates the product but should feel connected to the rest of the page rather than like an isolated framed mockup.                                | Use a quiet seam, stronger internal elevation hierarchy, and reduced-motion-safe entrance treatment.           |

## Dashboard audit

| Area                     | Current observation                                                                                                                                               | Targeted polish                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Workbench hierarchy      | The Decision Deck uses the right information order, but controls and status treatments need a common tactile language.                                            | Apply orbit-control focus, hover, and press behavior to dashboard actions and make decision stamps more scannable.         |
| Recovery states          | The recent resilience work is truthful, but recovery, unavailable, and onboarding surfaces can more visibly distinguish context from commitment.                  | Add a compact signal seam and explicit action framing without reviving unavailable workspace navigation.                   |
| Operational density      | Run-sheet rows are structurally sound, but compact metadata and action affordances can be easier to scan at desktop and stack more deliberately on small screens. | Refine separators, time stamps, status chips, and action alignment with responsive wrapping.                               |
| Motion and accessibility | Existing transitions are inconsistent between marketing and workspace controls.                                                                                   | Standardize short transform/opacity-only feedback and retain visible focus states plus `prefers-reduced-motion` fallbacks. |

## Preserved constraints

1. Do not change tenant isolation, role decisions, canonical booking-path behavior, or timeout recovery semantics.
2. Do not make the live dashboard test depend on production data or submit onboarding forms.
3. Do not repeat cards merely for visual fullness; each panel must represent a distinct action, decision, or status.
4. Maintain readable text contrast and keyboard-operable controls at all breakpoints.

## Initial rendered verification

On **2026-08-22**, the local home page rendered the intended mineral-night hero with a legible lime commitment action, an aqua live-context cue, the added signal seam, and the product preview visible without horizontal clipping at the default desktop viewport. The hero now reads as two deliberate visual lines, avoiding the prior inline-text extraction ambiguity in the markup while preserving the sentence visually.

The local browser console recorded Vite module-externalization and route code-splitting warnings, plus pre-existing React hydration mismatch reports during local SSR hydration. The polish component does not add invalid HTML, random values, server/client branches, or dynamic data to the landing route; these warnings are recorded as an existing local environment/route concern and are not claimed fixed by this visual pass. No new runtime exception attributable to the home polish was observed in this initial check.

The direct local `/dashboard` browser visit redirected to `/auth` because this browser session has no local Supabase user state. No sign-in or first-run creation flow was submitted. Authenticated dashboard verification therefore remains covered by the existing non-destructive Playwright owner fixture rather than a live customer or tenant session.

The initial local Playwright dashboard fixture pass could sign in, but subsequent responsive context reuse remained on a dashboard skeleton. Local server output attributes that stall to an intentionally unavailable `SUPABASE_SERVICE_ROLE_KEY`, causing the existing persona rate-limit path to fail closed before the workspace renderer can resolve. This is an environment/fixture limitation outside the CSS-only polish scope, not a home or dashboard rendering change. The browser home hero product preview did complete its entrance on a subsequent local view and was visibly rendered; the earlier blank capture was taken before the short post-hydration reveal settled.
