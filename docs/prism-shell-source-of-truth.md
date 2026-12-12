# QUE Prism Control Shell — Source of Truth

**Contract:** `PRISM_SHELL_CONTRACT_VERSION 5.0.0`  
**Scope:** Subscriber operating shell (`TeamShell`) only  
**Recovery-plan phase:** 4.1 — Build the Prism Control shell

> Owner-directed Stitch composition (2026-12-13) supersedes the earlier
> rail lists. The owner rail is exactly Daily work — Home, Calendar,
> Bookings, Recovery — then Catalog & people — Services, Customers, Team,
> Availability — with Workspace settings as the footer utility. Locations
> and Reports left primary navigation in that round; staged capabilities
> (Communications, QUE Agent, MCP) are command-palette discoverable only.
> Inbox, Meetings, Locations, Reports, Leads, Content/Pages/Forms/
> Newsletter, Booking embed, Billing, and Integrations remain live,
> guard-registered routes, reachable by direct URL and from the surfaces
> that own them — they are no longer primary navigation.

## Authority boundary

`TeamShell` is the only shell for authenticated subscriber workspace routes. It must not import `RootShell`, marketing navigation, or root-level visual tokens. `RootShell` remains the authority for public marketing and control-room surfaces. This separation protects route-specific information architecture and prevents public/editorial composition from leaking into operational work.

The shell's content is deliberately not a glass container. The rail and top bar are material separators; workspace content uses mineral-panel surfaces with opaque fallbacks, hairline rules, and readable ink. Heavy backdrop blur is prohibited inside content regions.

## Rail behavior

The workspace rail is compact by default and expands through exactly three sanctioned mechanisms: a persisted explicit preference, keyboard focus, or the mobile-sheet interaction. Hover is not a behavior contract. The persisted preference is read and written through the typed workspace-foundation helpers using `que-workspace-rail`; the focus listener expands the rail for keyboard users; and the mobile sheet is opened only through the explicit menu control.

The rail exposes the modes through `data-expand-modes="preference,focus,mobile-sheet"`. Any future expansion mechanism requires a contract revision and an accessibility review.

## Header cluster

The top bar contains four governed responsibilities:

| Member | Authority | User-facing purpose |
|---|---|---|
| `company-identity` | Authorized persona envelope | Shows the verified workspace name, or `QUE workspace` while authority is pending. |
| `active-role` | Role resolution | Distinguishes `Manage workspace` from `My operations`. |
| `account-profile-control` | Account menu | Owns account actions and keeps sign-out separate from persona switching. |
| `contextual-live-signal` | `WorkspaceStatusChip` | Surfaces workspace health without implying data that is not verified. |

The company label cannot be invented from a persisted persona preference. Customer-context checks are deferred and fail closed until authorized data resolves.

## Navigation and preload policy

Daily work leads in the fixed order **Home, Calendar, Bookings, Recovery**. Catalog & people follows: Services, Customers, Team, Availability. `DAILY_NAV_ORDER`, `orderNavLinks()`, and `validateNavOrder()` are the shared contract used by the component and static tests. Role filtering is applied after the canonical ordering, and owner-only routes remain absent from staff navigation.

Workspace links use `preload="intent"` so route preparation occurs on deliberate intent without turning the shell into a background request storm. The customer appointment entry in the account menu follows the same policy.

## Mobile sheet and focus integrity

The mobile navigation is a modal dialog with a labelled close control and an accessible home link. It traps Tab and Shift+Tab within the sheet, returns focus to the originating trigger on close, announces route changes through the workspace live region, and locks body scroll by changing only `document.body.style.overflow`. The previous overflow value is restored on cleanup; no scrollbar-gutter or class swap is permitted because it can move the layout.

Focus restoration is cancellation-safe and uses `preventScroll: true`. The cleanup does not steal focus from an operator actively typing in an input, textarea, or contenteditable region. This protects mobile form work during route transitions and asynchronous unmounts.

## Spacing and responsive behavior

Workspace layout consumes the explicit `SPACING_GRID` contract. Desktop main padding is 2rem, mobile main padding is 1rem, and panel padding collapses from 1.5rem to 1rem. Arbitrary numeric width, padding, and shadow values are prohibited in the authenticated shell and route tree unless they are governed token references or fluid `min()`/`calc()` expressions.

The shell must remain useful at 1440px, 768px, and 375px. The compact rail becomes a mobile sheet at small widths; the Workline remains directly below the header; and content panels remain legible mineral surfaces rather than decorative glass.

## Acceptance evidence

The Phase 4.1 contract is covered by `tests/unit/prism-shell.test.ts`, which verifies shell separation, sanctioned rail modes, no hover-only expansion, authorized company identity, role separation, daily navigation order, intent preloading, mineral-panel boundaries, mobile focus/scroll invariants, route announcements, and spacing-grid enforcement. The full suite and production build are the release gates; any contract drift must update both the implementation and this document in the same change.

## Maintenance rule

A change to shell identity, rail expansion, navigation order, header membership, mobile focus behavior, or spacing authority is a contract change, not a local styling tweak. Update `src/lib/prism-shell.ts`, the affected shell implementation, the static audit, `TODO.md`, and this document together, then run the complete verification gates before release.
