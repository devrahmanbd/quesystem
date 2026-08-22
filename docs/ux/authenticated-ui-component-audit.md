# QUE Authenticated UI Component Audit

**Date:** 2026-08-22
**Scope:** Shared authenticated shell, high-frequency booking workbench, owner-first setup, and reusable workspace states.

## What is already safe and must remain intact

The active shell is `TeamShell`, not the older parallel `DashboardShell`. `TeamShell` deliberately withholds navigation, the workline, and the mobile dock until `hasVerifiedWorkspaceAccess` is true. Its mobile sheet has an explicit focus trap, restores focus when it closes, and locks body scrolling only while open. Account actions and persona controls resolve from verified authority state. The visual pass must enhance these surfaces without moving that logic or making unavailable navigation appear actionable.

The onboarding runway is also behavioral infrastructure, not a generic form. It validates the canonical `que.qubickle.com/<slug>` address, provides live availability feedback, keeps its radio control accessible, and disables creation when input is invalid. The booking workbench owns real search, status filtering, optimistic status updates, live acknowledgement, list/calendar views, and safe empty states. Its controls should be restyled as a single system rather than replaced.

## Component inventory and shared treatment

| Surface                                     | Existing hooks                                                                             | Expanded Signal Atlas treatment                                                                                                                                    | Preserve                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Desktop rail                                | `.workspace-rail`, `.workspace-nav-link`, `.workspace-rail-toggle`                         | A quiet mineral perimeter with a segmented active indicator, readable group rhythm, orbit control feedback, and compact rail labels.                               | Verified-access gate, keyboard expansion, saved rail preference.             |
| Top bar and account menu                    | `.workspace-topbar`, `.workspace-menu-button`, menu panel                                  | A stable context bar with an aqua/lime signal seam, clear account trigger state, origin-aware menu entrance, and distinct action rows.                             | Authority-gated persona/customer entries, Escape and outside-click behavior. |
| Mobile sheet and dock                       | `.workspace-mobile-navigation`, `.workspace-mobile-dock`                                   | A grounded sheet with visible close affordance and a compact dock that reads like a focused work switcher, not a mini sidebar.                                     | Focus trap, focus restoration, no unresolved navigation.                     |
| Buttons and segmented controls              | `.workspace-button`, `.workspace-view-switcher`, `.workspace-filter-chip`                  | A three-level hierarchy: committed lime action, mineral secondary action, and concise active/inactive choice controls. Press and focus feedback stay under 200 ms. | Disabled and aria-pressed states.                                            |
| Inputs, search, and selects                 | `.workspace-booking-search`, `.workspace-runway__field`, status selects                    | Clear label-to-control relationship, useful focus ring, constrained inset depth, and readable placeholder/state contrast.                                          | Native semantics, input labels, live slug-status messaging.                  |
| Tables and schedule lists                   | booking table, `.workspace-day-group`, `.workspace-day-booking`                            | Dense but scan-friendly rows, sticky visual hierarchy, a mono time rail, responsive horizontal containment, and status controls that remain legible.               | Existing mutations and no data changes during visual validation.             |
| Panels, empty, loading, and recovery states | `.workspace-panel`, `.workspace-empty-state`, `.workspace-recovery`, `.workspace-skeleton` | Mineral layers, signal seams, one decisive recovery action, and motion only for nonessential feedback.                                                             | Partial-data truthfulness and recovery semantics.                            |

## Expanded contract

The reference review remains principle-level: shadcn/ui supplies clear hierarchy and grouped state controls; daisyUI supplies semantic roles and consistent state variants; Uiverse supplies disciplined material and interaction feedback; Magic UI and Float UI inform restrained spatial reveal and responsive composition where observable. No external code, imagery, or branded assets will be copied.

Every reusable authenticated component should therefore use an explicit visual role, one visible priority per region, 0.97 active-scale confirmation, a consistent aqua focus/orientation channel, and electric lime only for a commit or selected state. Surfaces will use mineral depth rather than glass-heavy cards. Motion will be transform/opacity only, under 220 ms for controls, and suppressed for users who request reduced motion.

## Implementation boundary

This pass will use the current `workspace-*` class system and the existing `data-prism-*` contract to reach high-frequency routes without changing server functions, route authorization, role gating, booking mutations, tenant isolation, canonical profile routing, or public data. The completed home/Decision Deck polish remains a baseline rather than being replaced.

## Implementation completed

The shared layer now extends the existing `workspace-*` system rather than creating a second dashboard design language. The desktop rail, topbar, account menu, mobile sheet, and mobile dock have explicit navigation-zone hooks. The rail’s active signal, the topbar seam, the account-menu origin treatment, and the dock’s selected marker use the same lime/aqua orientation system while the existing verified-access conditions continue to decide whether those controls render.

The high-frequency bookings screen now routes status select visuals through semantic status selectors instead of per-route utility color strings. Its segmented view selector, search/filter control bar, table, and day timeline expose shared hooks for material depth, readable rows, keyboard focus, and mobile containment. The owner-first runway participates in the same semantic form, input, radio-card, and selected-state system without changing canonical-slug validation or creation behavior.

## Validation — 2026-08-22

The focused component contract test, workspace-access contract, and booking execution routes passed **65 assertions**. The guarded production build passed with non-routable placeholder public values and completed SSR verification. The unauthenticated boundary browser suite passed at 375, 768, 1280, and 1536 pixel widths, confirming that daily workspace navigation is not exposed before the access path resolves and that the boundary does not horizontally overflow.

The established authenticated `dashboard-responsive` Playwright suite passed all **5 of 5** cases after a clean local server boot. This verifies the responsive owner fixture, including the shell and its mobile/desktop conditions, without creating a tenant, submitting onboarding, or mutating booking data. Existing route-tree and Vite configuration warnings remained unchanged and are outside this visual-pass scope.

The workspace contrast audit was rerun after these component styles and inspected **44** text/background pairs with **zero** failing normal-text pairs. This confirms the lime commitment states keep dark ink and the mineral/aqua navigation, form, table, and status states retain their established readable text pairings.
