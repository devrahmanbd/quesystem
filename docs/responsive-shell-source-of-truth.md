# QUE Responsive Shell Source of Truth

**Phase:** Recovery Plan 3.3  
**Status:** Implemented and test-gated  
**Scope:** Prism Control subscriber shell, Workline orientation, mobile navigation, capability fallbacks, and focus/scroll integrity.

## Purpose

Phase 3.3 hardens the shell rather than adding surface area. The shell must preserve the operator's orientation—where they are, what matters now, and how to move to the next task—across compact desktop rails, touch layouts, mobile navigation sheets, route transitions, reduced-motion preferences, reduced-transparency preferences, and forced-colors environments.

> Motion may acknowledge interaction and establish orientation, but it must never stand in for authorization, refresh completion, mutation success, or error resolution.

## Runtime ownership

`TeamShell` is the single runtime owner of live workspace capability attributes through `useWorkspaceMotion(workspaceRootRef)`. `WorkspaceFoundation` remains mounted as a diagnostic-only observer. It records preference synchronization and persistence failures through the existing bounded analytics diagnostic path, but it does not write or clear `data-motion`, `data-contrast`, or `data-transparency`. This prevents competing effects from racing when operating-system preferences change while the shell is open.

The ownership boundary is intentionally conservative:

| Concern | Owner | Failure behavior |
|---|---|---|
| Live motion/transparency/contrast attributes | `TeamShell` guarded hook | Conservative reduced-capability fallback |
| Preference observation and telemetry | `WorkspaceFoundation` | Bounded, non-blocking diagnostics |
| Mobile dialog focus trap | `TeamShell` effect | Focusable controls only; no network dependency |
| Focus restoration | `TeamShell` effect | Returns to the opening control without scroll movement unless the user is actively typing |
| Route orientation | `WorkspaceRouteAnnouncer` and route content key | Explicit announcement and bounded transform/opacity entrance |
| Workline states | `LiveWorkline` and governed signal contracts | Loading, partial, stale, error, and retry remain explicit |

## Responsive behavior

The compact Workline preserves its primary orientation content instead of allowing the strip to collapse or force page-wide overflow. On screens below 640px it uses bounded inline scrolling with `overscroll-behavior-inline: contain`; the primary segment can shrink safely, while actionable refresh and segment controls retain a minimum 44px touch target. The visual signal column may collapse on narrow screens only when the primary label and value remain available.

The mobile navigation is a true modal surface with `role="dialog"`, `aria-modal="true"`, a named navigation region, an explicit close action, and a real home link. The `workspace-mobile-navigation` hook is shared by focus, transparency, and static audit rules. The sheet locks body overflow while open and restores the prior value on cleanup.

## Focus and scroll integrity

Opening the mobile sheet schedules focus to the first focusable control and records the prior active element. The scheduled frame is cancelled during cleanup to avoid focusing an unmounted node. Closing the sheet restores the opening control with `{ preventScroll: true }`. If the active element is an input, textarea, or contenteditable region, restoration is skipped so a route transition or unmount cannot steal focus from an operator who is typing.

Tab navigation is trapped within the open sheet. Escape and backdrop interactions close it through the existing controlled state path. The shell does not depend on a successful API request to establish or restore focus.

## Motion and transparency

Route entry remains a bounded 180ms transform/opacity transition and is removed under `prefers-reduced-motion`. The Phase 3.3 CSS guard also disables Workline transition and transform effects under reduced motion. Reduced transparency and forced-colors contexts receive opaque `--ws-surface` backgrounds and no backdrop filter for the Workline, contextual menus, and mobile navigation. Focus remains visible through the semantic `--ws-focus` ring and is never supplied only by hover.

## Acceptance evidence

The implementation is covered by:

- `tests/unit/interaction-contract.test.ts`: capability ownership, focus cleanup, compact Workline overflow, touch sizing, and reduced-capability CSS guards.
- `tests/unit/accessibility-trust.test.ts`: preference and accessibility invariants.
- `tests/unit/prism-shell.test.ts`: mobile sheet semantics, focus return, rail behavior, navigation order, and shell ownership.
- `src/lib/interaction-contract.ts` and `src/lib/motion-policy.ts`: centralized timing, easing, animation, and reduced-motion policy.

The focused Phase 3.3 verification passed all **151 tests**. Full-suite, strict TypeScript, production build, and whitespace diff gates remain required before the phase commit.

## Non-goals

This phase does not introduce a new navigation architecture, a second capability writer, speculative animation, cloud-specific runtime dependencies, or a new data source. It preserves the existing authorized persona envelope, Workline query boundaries, route error handling, and self-hosted deployment posture.
