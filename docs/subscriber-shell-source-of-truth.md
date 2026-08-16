# QUE Subscriber Shell Source of Truth

**Recovery Plan:** Phase 3.2 — Subscriber shell / Prism Control shell

**Status:** Implemented and verified

## Purpose

The subscriber shell is QUE’s operating surface for owners and staff. It must make daily work faster without turning the frame into a dashboard collage. The shell therefore owns navigation, company identity, active role, account/profile control, contextual health, and the live Workline. Page routes own page-specific evidence; they do not recreate shell chrome or cross-persona authority.

## Identity and role hierarchy

The header cluster has four governed responsibilities: company identity, active role, account/profile control, and contextual live signal. The company name is read only from the server-authorized persona envelope. During deferred authority resolution, the shell uses the opaque `QUE workspace` fallback rather than displaying a persisted or client-invented identity. The active role remains explicit as `Manage workspace` for owners/super administrators and `My operations` for staff.

The company identity and role are deliberately separate elements. This prevents a role label from masquerading as a tenant name and keeps context switching from silently changing the workspace identity. The shell retains a real `/dashboard` home link in the mobile sheet, with an accessible name owned by the link and a canonical `QueLogo` mark.

## Navigation contract

Daily work is ordered before business, growth, and system administration:

1. Today
2. Calendar
3. Bookings
4. Inbox
5. Meetings

The order is declared in `DAILY_NAV_ORDER`, applied by `orderNavLinks`, and now also reflected in the source declaration of `teamLinks`. Owner-only links are filtered by role. Navigation links retain `preload="intent"`; no shell route is invented by the persona switcher.

## Workline placement

`LiveWorkline` is rendered directly below the top bar and above route content. Its canonical segments are **Now**, **Next**, and **At risk**. Workline data is persona-scoped, stale or partial states remain explicit, and its telemetry is content-free. The shell does not use animation to imply authorization, successful mutation, freshness, or error recovery.

## Persona context switching

The customer persona is not exposed from a persisted preference alone. `usePersonaScope` waits for the deferred, server-checked authority envelope and fails closed. Authorized scope changes invalidate the opposite persona’s cache prefix. `PersonaSwitcher` remains invisible before authority resolves and on clean denial; partial authority is represented by the governed health layer rather than a disabled teaser. Named labels are used for the two jobs: `Manage {company}` and `My appointments`.

Account/profile controls remain separate from persona switching. Sign-out is owned by the account menu and is never rendered inside the persona switcher. Cross-persona routes are resolved through `routeForPersona`; unknown routes fall back to the persona home instead of inventing a path.

## Mobile and keyboard behavior

The mobile navigation is a modal sheet with a focus trap, Escape handling, focus return to its trigger, route-change announcement, and body-scroll locking without scrollbar-gutter or layout-shift swaps. Rail expansion is explicit through preference, keyboard focus, or mobile sheet; hover is never the only reveal mechanism. Reduced motion, reduced transparency, and high-contrast behavior remain governed by the workspace foundation and CSS state contracts.

## Acceptance evidence

Focused Phase 3.2 verification passed:

- `tests/unit/prism-shell.test.ts`
- `tests/unit/persona-context.test.ts`
- `tests/unit/workline-signature.test.ts`
- `tests/unit/execution-routes.test.ts`
- 4 test files and 222 tests passed

The full suite, strict TypeScript check, production build, and `git diff --check` are required before the phase commit. Existing TanStack route-generation warnings for helper files and dotted route parameters are known repository baseline warnings and do not change the shell contract.

## Ownership rule

When changing subscriber shell behavior, update `src/lib/prism-shell.ts`, `src/lib/persona-context.ts`, or `src/lib/workline-signature.ts` first when the change affects a contract. Update `TeamShell` only as the rendering implementation, then extend the corresponding static or pure contract test and this document. Avoid adding page-level navigation, tenant identity, or persona authority logic outside the shell contracts.

## Changed implementation in Phase 3.2

- Reordered the `teamLinks` source declaration to match the governed daily sequence: Inbox precedes Meetings.
- Bound the header company identity to `envelope?.companyName?.trim()` with a truthful opaque fallback.
- Added explicit `data-cluster-member` markers for company identity and active role.
- Added static acceptance tests for authorized identity binding and source-level daily ordering.
- Preserved existing fail-closed persona authority, Workline isolation, mobile sheet, and keyboard guarantees.

## Versioning

This document records the Phase 3.2 implementation on top of Prism Control shell contract `4.1.0`, persona context contract `4.3.0`, and Workline contract `4.1.0`. The phase is complete only when the implementation, tests, documentation, and Git history move together.

> Trust rule: if the shell cannot prove a company identity, persona authority, or Workline state, it must say less—not invent more.

© QUE internal engineering documentation.

Last updated: 2026-08-16

---

## Phase 3.2 recovery-plan notes

The attached recovery plan defines Phase 3.2 around a subscriber shell / Prism Control frame, daily Workline, dual-persona context switching, and a compact responsive rail/sheet. The implementation honors those boundaries without pulling future calling, chat, or conference integrations into the current phase.

The phase intentionally keeps future communication surfaces out of the shell. Existing internal calling and collaboration plans remain future-ready but are not represented as active navigation or fabricated controls.
