# Dashboard Visual Baseline Audit

**Date:** 2026-08-24
**Scope:** Local populated dashboard fixture at 1280 × 900 and 375 × 812, with the existing workspace shell and data behavior preserved.

## Observed baseline

The current dashboard is structurally functional, but the visual system is dominated by near-black and deep-blue planes. The workspace rail, top bar, canvas, cards, and most foreground treatment belong to the same narrow tonal range. This makes the interface feel heavy and compresses the separation between hierarchy levels.

| Perspective             | Strength to preserve                                                                                    | Visual issue to correct                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product operator        | Clear daily-first navigation and visible route labels                                                   | The all-blue canvas makes primary work, supporting tools, and low-priority chrome feel equally urgent.                                                 |
| Brand/design            | Consistent line-icon family and compact workspace structure                                             | Electric-blue icon strokes, glow borders, mono labels, and cyan rules create a technical control-room mood rather than a refined commercial workspace. |
| Accessibility/usability | Desktop sidebar and mobile dock retain their structural roles; routes passed the populated fixture test | Multiple decorative signals compete with task content; status, selection, and emphasis need calmer semantic differentiation.                           |
| Responsive experience   | Mobile prioritizes the main workflow and keeps a persistent daily dock                                  | The dark treatment, dense card frames, and broad glow language feel crowded on a 375 px viewport; the header has little visual breathing room.         |

## Directional constraints

The redesign must retain the existing route permissions, navigation taxonomy, booking data, table/list behaviors, mobile dock, focus behavior, reduced-motion handling, and explicit sidebar/sheet separation. It should move the workspace to a light mineral and porcelain foundation with dark mineral typography, a restrained ink/teal action color, muted sky information color, and limited coral only where attention is genuinely needed. Icons should be one quiet, consistent outline family with deliberate metaphor distinctions; decorative glows, repeated blue rules, and faux-system telemetry should be removed or substantially reduced.

## Baseline evidence

The existing `dashboard-populated-visual.spec.ts` passed at mobile 375 × 812, tablet 768 × 1024, desktop 1280 × 900, and wide 1536 × 960. That provides a behavior and no-overflow baseline to preserve while changing presentation.

## Cloud Ledger first implementation review

The local populated fixture was re-captured after the shared shell treatment and route-icon pass. The desktop composition now uses a porcelain rail, mineral canvas, dark mineral text, quiet sky-based context surfaces, and Ledger Teal for the active route and operational actions. The route mapping now differentiates **Today**, **Locations**, **Leads**, **Forms**, and **Integrations** rather than reusing a dashboard, user-group, document, or settings metaphor for unrelated destinations.

At 375 × 812, the topbar, daily deck, cards, and persistent dock are legible without the previous deep-blue density. At 1536 × 960, the rail remains clearly subordinate to the work surface and the visual weight now sits with operational content rather than ornamental chrome. The former workspace aurora and top-edge dock signal are removed in the Cloud Ledger override to avoid a blank hero-like panel and distracting marker dots.

The representative fixture run passed at **375 × 812**, **768 × 1024**, and **1536 × 960**. Its 1280 × 900 run encountered a Chromium renderer crash only after the Today capture, when navigating to the fixture bookings route; this was a resource-level browser crash, not an application assertion or console error, and it will be rerun in the final validation phase with fresh browser isolation.

## Representative-route application

The shared Cloud Ledger layer now carries through the populated **Today** and **Bookings** workspace routes at 375 × 812, 768 × 1024, 1280 × 900, and 1536 × 960. All four isolated fixture runs passed after the foundation pass, including navigation-target sizing, no-horizontal-overflow, populated bookings rendering, disabled preview-status control behavior, and no browser page errors.

The calendar integration page received the same page-introduction, porcelain form-surface, and semantic sync-status treatment without changing calendar connection, credential, mutation, or refetch behavior. The local populated fixture intentionally does not grant `calendar.view`, so an unauthenticated fixture capture correctly stopped at the permission boundary; it did not bypass authorization merely to obtain a visual screenshot. That authenticated screen should receive a live-role review after deployment or within an authorized test environment.

## Final validation — Cloud Ledger

The isolated **workspace sidebar fixture** passed all four cases: desktop containment, tablet shell behavior, 375 px mobile sheet and touch-safe dock behavior, and reduced-motion handling. The focused unit contracts also passed: **55 tests** across the authenticated UI and accessibility-trust contracts. The production SSR build completed and the SSR verifier confirmed all three expected chunks.

During the isolated responsive investigation, the dashboard landing route was found to inherit a bookings capability requirement. That mapping was corrected so an authenticated owner is evaluated by the dashboard’s own role-aware composition rather than being replaced by a bookings 403 boundary. The repair is behavioral rather than cosmetic, and it was validated by the isolated responsive suite after the change.

| Token pair on porcelain `#fffdf8` | Ratio | Normal-text outcome |
| --------------------------------- | ----: | ------------------- |
| Dark mineral `#263d4b`            | 11.16 | AA pass             |
| Muted mineral `#59717d`           |  5.06 | AA pass             |
| Ledger Teal `#215f80`             |  6.86 | AA pass             |
| Active teal `#174a65`             |  9.37 | AA pass             |
| Success `#178460`                 |  4.58 | AA pass             |
| Warning `#8f5815`                 |  5.78 | AA pass             |
| Attention coral `#a54d45`         |  5.51 | AA pass             |

The dashboard smoke suite’s live sign-in stage remains unavailable to this local test environment: its supplied external test account stays at the sign-in form’s `Working…` state and never resolves to a dashboard URL. That is recorded as an authentication-environment constraint, not represented as a successful dashboard-route pass. The Cloud Ledger fixture, navigation, unit-contract, contrast, and production-build evidence above is local and must not be represented as a live-deployment verification.
