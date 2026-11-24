# QUE Interaction Contract — Source of Truth

**Release phase:** Recovery Plan Phase 5.3
**Contract:** `INTERACTION_CONTRACT_VERSION = "5.3.0"`
**Primary sources:** `src/lib/interaction-contract.ts`, `src/styles.css`, `src/components/team-shell.tsx`, `src/components/workspace-status-chip.tsx`, `src/components/workspace-exception.tsx`, `src/components/workspace-acknowledgement.tsx`, and `tests/unit/interaction-contract.test.ts`.

## Product purpose

Phase 5.3 governs how Prism Control communicates interaction without making motion responsible for truth. The contract is client-side by design: it owns timing, easing, property safety, state-settlement rules, preference handling, and route announcement text. It does not make network requests, define a server function, or create a rate-limit bucket. Authorization, refresh, destructive-action, and error truth must remain visible independently of animation.

The implementation replaces scattered duration literals with one typed, versioned contract and the corresponding `--que-*` stylesheet tokens. Surfaces consume named presets rather than hand-rolled timing values. The static audit reads the real contract, stylesheet, and workspace components and fails the build when motion governance drifts.

## Timing and easing bands

The timing presets are a closed set mapped directly to the TODO.md timing table. Defaults are midpoint values inside their governed ranges, and raw durations are rejected unless they fall inside at least one sanctioned band.

| Interaction preset | Governed range | Default | CSS token |
|---|---:|---:|---|
| Press/tap acknowledgement | 80–100ms | 90ms | `--que-duration-press` |
| Button, filter, and chip selection | 140–160ms | 150ms | `--que-duration-control` |
| Route or panel transition | 180–220ms | 200ms | `--que-duration-route` |
| Queue or status settlement | 240–320ms | 280ms | `--que-duration-settlement` |
| First Workline orientation | 300–420ms, once | 360ms | `--que-duration-orientation` |

Only two easings are sanctioned: `cubic-bezier(0.16, 1, 0.3, 1)` for `out` and `cubic-bezier(0.65, 0, 0.35, 1)` for `in-out`. The stylesheet exposes them through the `--que-ease-out` and `--que-ease-in-out` tokens. It declares each duration and easing token once in the Prism workspace root rather than allowing local overrides.

## Property and layout policy

Transform and opacity are the primary composite-friendly motion properties. The allowlist also covers semantic color, background-color, border-color, box-shadow, fill, and stroke transitions where a state cue is necessary. Continuous animation of position, size, margins, padding, blur, filters, letter spacing, and font size is forbidden.

The only recorded layout exception is the real Prism Control rail expansion represented by `.workspace-shell-offset` and `.workspace-rail`. This exception documents a necessary layout change; it does not authorize new decorative geometry animation. Adding another exception requires a contract and audit change in the same release.

## Motion Must Not Conceal Truth

Four state-change kinds are forbidden from being softened, delayed, or communicated only through motion: `authorization`, `refresh`, `destructive`, and `error`. Error and fault surfaces do not animate their own entrance. A queue or status settlement appears only after the mutation promise has proven success and the settlement timestamp is inside the 240–320ms governance window; the interface never paints a successful result merely because time has elapsed.

This rule is deliberately stronger than a visual preference. An animation cannot imply authorization, freshness, mutation success, or error resolution. The audit includes positive and negative probes for both the contract predicate and the real stylesheet selectors.

## Preference and input coverage

The workspace honors reduced motion, increased contrast, reduced transparency, and touch environments. Every governed entry or keyframe class has a reduced-motion override, and the consolidated reduced-motion guard remains in addition to individual component protections. The contract inventory covers route/context entry, panel entry, exception entrance, status and stale pulses, sanctioned Workline refresh spin, shimmer, and aurora drift.

No workspace-scoped hover rule may be the only state cue. Each audited hover selector has a matching `:focus-visible` sibling so keyboard users receive the same state acknowledgement. Visible focus, semantic color, and non-hover state styling remain available when motion is disabled or pointer input is unavailable.

## Route orientation and Workline behavior

Route transitions preserve orientation and announce a concise destination through a live region. Announcement text is governed to a minimum of four characters and a maximum of 120 characters so assistive technology receives useful context without an uncontrolled prose dump. The first Workline orientation is a one-time hierarchy cue and is removed under reduced motion.

## Acceptance evidence

Phase 5.3 is accepted when the contract remains versioned at `5.3.0`; all five timing bands and two easings are closed and bounded; required CSS tokens are present; forbidden properties are rejected except for the named rail-layout exception; motion concealment kinds are closed; settlement waits for proven success; all governed entry classes have reduced-motion coverage; hover/focus parity is preserved; route announcements are bounded; and the workspace components consume the centralized tokens rather than arbitrary literals.

`tests/unit/interaction-contract.test.ts` is the release gate. It audits timing defaults and boundaries, easing closure, property allowlists and negative cases, layout exceptions, concealment semantics, settlement-window behavior, reduced-motion modes, animated-class inventory, route announcement limits, stylesheet token plumbing, component integration, CSS scope, and TODO.md attribution.

This document is descriptive rather than a second implementation authority. Contract changes must be made first in the typed interaction source and its tests, with this document updated in the same release phase.

## Recovery-plan mapping

Phase 5.3 closes the interaction recovery item by making motion evidence-led instead of decorative. Presses acknowledge immediately, controls settle clearly, routes preserve orientation, successful mutations settle only after confirmation, and preference-aware fallbacks preserve access without pretending that animation is data.

**Repository TODO:** `TODO.md`, section `5.3 Interaction contract`
**Source PDF:** `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
