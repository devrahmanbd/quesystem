# QUE Phase 6 — Execution Routes Source of Truth

**Release phase:** TODO.md §6, *Execution Routes: Make Daily Work Faster Than Open-Source Alternatives*
**Scope:** Complete Phase 6 release, including §6.1 backend/state integrity and §6.2 execution-route evidence.
**Primary contracts:** `STATE_INTEGRITY_CONTRACT_VERSION = "6.1.0"` and `EXECUTION_ROUTES_CONTRACT_VERSION = "6.2.0"`.

## Product promise

Execution Routes are not a decoration layer. Each route must answer a real job quickly by reducing scans, clicks, uncertainty, and recovery time. Phase 6 closes that promise with two linked contracts: **state integrity** makes every visual surface truthful and bounded, while **execution-route evidence** maps every TODO.md surface to concrete source artifacts and prevents the map from drifting away from the implementation.

The complete table remains closed to the priorities `P0`, `P1`, and `P2`. Its rows are pinned in `src/lib/execution-routes.ts` and audited against the repository source.

| Priority | Surface | Product advantage |
|---|---|---|
| P0 | TeamShell, Workline, context switcher | The user knows where they are and what matters instantly. |
| P0 | `/dashboard` owner/staff homes | Owner and staff each receive a useful first screen rather than a generic dashboard. |
| P0 | Bookings and calendar | Fast time-slot decisions with low search cost. |
| P0 | Inbox and meetings | Customer follow-up never becomes a buried form table. |
| P1 | Services, availability, staff, staff self-service | Complex setup remains understandable and reversible. |
| P1 | Locations, profile, forms, leads, newsletter, integrations, billing | Configuration stays calm and fast. |
| P1 | Customer account handoff | One identity can hold two contexts without privilege confusion. |
| P2 | Root platform console | Platform safety remains intact. |

The contract surface label is pinned as `/dashboard owner/staff homes` (without Markdown code-span punctuation) so the release evidence remains directly comparable with `EXECUTION_ROUTES`.

## §6.1 State integrity

Every list, metric, status, filter count, and detail panel declares a recognized surface datum kind and remains within its payload bound. Lists are capped at 100 rows, metric/status labels at 40 characters, and detail panels at 24 fields. The Decision Deck run sheet, Staff Flow View queue, and inbox triage each render through these limits; the run sheet is a schedule and never a contact list.

Mutations use a closed lifecycle: `idle`, `busy`, `success-settled`, `failed`, and `retrying`. Only `success-settled` counts as success. Failed and retrying states expose recovery, while safe generic messages are selected by classified error class. Raw database codes, stack traces, HTTP status numbers, and internal credentials do not reach the user.

No color, animation, or optimistic state may imply success before backend policy permits it. The contract therefore forbids success markers on idle, busy, failed, and retrying states, preserves the Phase 5.3 proven-success settlement window, and does not introduce an optimistic success kind.

Tenant resolution stays centralized through `requireCompanyAccess`, `resolveCallerCompanyId`, and `isCompanyMember`. Route and component code must not hand-roll company or membership lookup chains. The Phase 1.x integrity anchors remain present: serialized public-booking admission, webhook idempotency, CSRF/origin protection, authorization, rate buckets, CI, and operational verification.

Authenticated pages remain private through the exact `noindex`, `nofollow`, and `noarchive` directive set, and the authenticated layout retains its route error boundary. These controls ensure that a visual rebuild does not weaken tenancy, indexing privacy, failure recovery, or operational safety.

## §6.2 Evidence map

The evidence map pairs each table row with source files that must prove its recovery work. The closed recovery vocabulary rejects invented tokens. Every artifact has a route key, a priority, a non-empty file set, required source markers, and forbidden markers where decorative motion or cross-shell coupling would be unsafe. The vocabulary is: `prism-control-tokens`, `canonical-assets`, `svg-icons`, `navigation-hierarchy`, `mobile-sheet`, `real-operational-orientation`, `decision-deck-authorized-pulse`, `flow-view-authorized-pulse`, `chronological-handling`, `day-timeline-list-views`, `stable-filters`, `sticky-actions`, `clear-state-transitions`, `conflict-retry-states`, `conversation-triage-flow`, `persistent-message-context`, `next-action`, `reply-state`, `scheduling-handoff`, `inline-failure-recovery`, `progressive-disclosure`, `validated-ranges`, `scheduling-questions`, `role-safe-changes`, `availability-ownership`, `shared-primitives`, `form-setting-layout`, `no-aurora-in-config`, `distinct-appointments-receipts-reviews-history`, `two-contexts-no-privilege-confusion`, `audit-separately`, and `no-shared-component-isolation`.

| Route group | Proof boundary |
|---|---|
| TeamShell / Workline | `team-shell.tsx`, `live-workline.tsx`, and `prism-shell.ts` prove canonical tokens, assets, icons, hierarchy, mobile behavior, and operational orientation. |
| Owner/staff homes | Decision Deck and Staff Flow View components, server functions, and contracts prove authorized pulse data and role-specific first screens. |
| Bookings/calendar | Booking and calendar routes/functions prove chronological handling, views, stable filters, sticky actions, transitions, and conflict/retry states. |
| Inbox/meetings | Inbox and meetings sources prove triage, persistent context, next action, reply state, scheduling handoff, and inline recovery. |
| Setup | Services and staff sources prove progressive disclosure, validation, scheduling questions, role-safe changes, and availability ownership. |
| Configuration | Locations, profile, forms, leads, newsletter, integrations, and billing prove shared primitives and calm form/setting layouts. |
| Customer account | `CustomerShell` and account booking/review routes preserve the management/customer boundary and distinct history surfaces. |
| Root console | Admin routes are audited separately and may not import or render subscriber workspace components. |

Dense operational and configuration surfaces do not carry the decorative `workspace-aurora` halo or `workspace-route-enter` transition. The platform console is closed against `customer-shell`, `decision-deck`, `staff-flow-view`, and `team-shell`, preserving root-platform isolation from the subscriber Prism Control system.

## Runtime and recovery guarantees

The route map is evidence-led, but it does not replace runtime authorization or server policy. Authorized server functions remain responsible for company scoping, bounded reads, rate limits, structured logs, classified failures, and cache invalidation. The UI must show busy, success-settled, failed, and retrying states at row level where a mutation exists; an error must never leave an indefinite skeleton or silently disable a control.

The execution advantage is therefore measurable in behavior: chronological booking decisions reduce search cost; owner and staff homes lead with the correct authorized pulse; inbox work keeps context and next action together; setup remains reversible; configuration stays calm; customer and management identities remain distinct; and the platform console remains isolated.

## Release evidence

`tests/unit/state-integrity.test.ts` audits bounds, lifecycle closure, safe failure messages, no-implied-success markers, tenant lookup discipline, preserved integrity anchors, authenticated privacy directives, and route error boundaries. `tests/unit/execution-routes.test.ts` audits the closed priorities, all pinned table rows, recovery-token vocabulary, source proof artifacts, forbidden motion, console isolation, TODO.md attribution, and delivery-table ordering.

This document is a release artifact, not a second source of implementation truth. Contract changes must be made in the typed contracts and their tests first, with this document updated in the same complete Phase 6 release.

**Repository TODO:** `TODO.md`, section `6. Execution Routes: Make Daily Work Faster Than Open-Source Alternatives`
**Contract sources:** `src/lib/state-integrity.ts`, `src/lib/execution-routes.ts`
