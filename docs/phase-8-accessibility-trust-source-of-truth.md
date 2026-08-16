# Phase 8 — Accessibility and Trust Quality Gates

**Contract:** `src/lib/accessibility-trust.ts`  
**Contract version:** `8.0.0`  
**Scope:** TODO.md §8, Accessibility and Trust Quality Gates  
**Status:** Release evidence for the complete Phase 8 surface

## Purpose

Phase 8 makes accessibility and trust properties build-verifiable rather than dependent on visual review alone. The contract closes the keyboard surface inventory, focus-return policy, semantic-state redundancy, contrast contexts and floors, reduced-motion and reduced-transparency behavior, form integrity, live announcements, and customer-data safety. The static audit fails when a surface, token, context, or recovery guarantee is invented, omitted, or weakened.

> A trustworthy workspace does not ask a person to infer state from color, motion, or silence. It makes the next action reachable, the result understandable, and customer data absent from public evidence by construction.

## Contract map

| Area | Closed guarantee | Proof surface |
|---|---|---|
| Keyboard | Exactly nine surfaces are governed: rail, mobile sheet, menu, context switcher, filters, date controls, inbox actions, deletion confirmation, and route recovery. Invented surfaces are rejected. | `KEYBOARD_SURFACES`, `KEYBOARD_SURFACE_LABELS`, `isKeyboardSurface`, `tests/unit/accessibility-trust.test.ts` |
| Focus | `FocusGuard` records the opening trigger, returns focus after dismissal in a requestAnimationFrame, uses `preventScroll`, falls back to `#workspace-main` when the trigger is disconnected, and refuses to steal focus from an active descendant while typing. | `FOCUS_GUARD_POLICY`, `src/components/accessibility-layer.tsx` |
| State redundancy | Every semantic state carries at least two channels from the closed set of text, icon, and shape. Color alone is invalid. | `STATE_REDUNDANCY_POLICY`, `validateRedundancy` |
| Contrast | WCAG AA floors are computed using the sRGB relative-luminance formula across the closed contexts `light`, `dark`, `selected`, `disabled`, and `highContrast`. The table fails on an unapproved context or a measured ratio below the applicable floor. | `CONTRAST_FLOOR_AA`, `CONTRAST_CONTEXTS`, `contrastRatio`, `validateContrastTable` |
| Motion | Ten decorative tokens are closed and disabled under reduced motion; the two information-bearing spins remain allowed. Reduced-motion media and data attributes are both audited, and reduced transparency removes the aurora layer. | `REDUCED_MOTION_TOKENS`, `KEPT_UNDER_REDUCED_MOTION`, `MotionOptional`, `src/styles.css` |
| Forms | Visible labels, inline validation, input help, destructive confirmation, busy state, and safe recovery are all required tokens. Busy regions expose a live result and remain cancellable where the operation permits it. | `FORM_INTEGRITY_TOKENS`, `BUSY_STATE_CONTRACT` |
| Screen readers | `LiveAnnouncer` is the single workspace status region. Messages route through `que:announce`, duplicate messages coalesce within `LIVE_ANNOUNCER_COALESCE_MS`, and the queue is bounded to the last two entries. | `src/components/accessibility-layer.tsx`, `LIVE_ANNOUNCER_COALESCE_MS` |
| Data safety | Customer identity and credential keys are forbidden from public screenshots, telemetry, query keys, errors, analytics, and visual fixtures. Fixtures require a closed non-production marker allowlist, and live values are replaced with obvious redaction placeholders. | `DATA_SAFETY_CONTRACT`, `DATA_SAFETY_POLICY`, `redactCustomerValue` |

## Trust and recovery guarantees

The contract requires state communication to remain meaningful when color, animation, transparency, or pointer input is unavailable. Route recovery, deletion confirmation, inbox actions, filters, date controls, mobile sheets, and context switching must remain reachable by keyboard. Focus is returned to a valid trigger or the workspace main landmark without interrupting an active text-entry target.

The data-safety boundary is explicit. The forbidden key set includes `email`, `name`, `phone`, `address`, `bookingCustomerIdentity`, `authToken`, `supabaseKey`, and `serviceRoleKey`. Non-production evidence may use only `nonProduction`, `synthetic`, `seedFixture`, and `visualTestEnvironment` markers. Any non-empty customer value is converted to an obvious `[<label>-redacted]` placeholder.

## Release acceptance

Phase 8 is accepted only when:

1. All nine keyboard surfaces remain present and closed to invention.
2. Focus return, typing protection, fallback focus, and deletion confirmation are structurally proven.
3. State redundancy remains at least two channels and all five contrast contexts meet their computed AA floor.
4. All ten nonessential motion tokens are disabled under reduced motion, while the two information-bearing spins remain understandable; reduced transparency hides the aurora.
5. Form labels, validation, help, destructive confirmation, busy state, and safe recovery remain present.
6. Live announcements are unique, meaningful, bounded, and mounted once.
7. Customer and credential data remain forbidden outside explicitly marked synthetic fixtures.
8. The focused accessibility audit, repository-supported unit suite, strict TypeScript compilation, production build, and whitespace validation pass.

## Evidence ownership

The authoritative contract is `src/lib/accessibility-trust.ts`. The implementation layer is `src/components/accessibility-layer.tsx` plus the Prism Control stylesheet and affected route components. The build-failing audit is `tests/unit/accessibility-trust.test.ts`. This document records the release guarantees; any exception must update the typed contract, implementation, audit, and TODO attribution together.
