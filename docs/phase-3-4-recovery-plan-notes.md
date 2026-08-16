# Phase 3.4 Recovery Plan Notes

## Source audit

### PDF: `QUE_—_Product_Experience_Recovery_Plan.pdf`

### Pages reviewed: 16–19

These pages do **not** define the core implementation checklist for Phase 3.4 itself. Instead, they provide surrounding acceptance context for the later validation and release gates that Phase 3.4 must remain compatible with.

## Relevant surrounding acceptance context captured

### Section 8 — Accessibility and Trust Quality Gates

The recovery plan requires the following cross-cutting gates to hold across shell and Workline behavior:

| Area | Required verification |
|---|---|
| Keyboard | Rail, mobile sheet, menu, context switcher, filters, date controls, inbox actions, deletion confirmation, and route recovery work without a pointer. |
| Focus | Visible focus is never obscured by sticky headers, aurora, material layers, or animated panels; focus returns to triggers after close/dismiss. |
| Color | All semantic states have text/icon/shape redundancy and AA contrast in light, dark, disabled, and high-contrast contexts. |
| Motion | Reduced motion disables nonessential entrance, hover, aurora, and layout movement while keeping changes understandable. |
| Forms | Visible labels, inline validation, input help, destructive confirmation, busy states, and specific safe recovery paths. |
| Screen readers | Route announcements, status changes, live Workline updates, count changes, and error-retry feedback are meaningful and not repetitive. |
| Data safety | No customer data appears in public screenshots, telemetry, query keys, error messages, analytics, or visual fixtures without explicit non-production controls. |

## Section 9 — Authentic QA, Screenshot Policy, and Release Evidence

These pages also establish release evidence obligations that later Phase 3.4 implementation and verification must not violate:

- Use a dedicated non-production environment or isolated tenant with seeded owner, staff, and customer users.
- Seed only synthetic but persistent test data across company, memberships, services, recurring availability, bookings, customer submissions, inbox notes, meetings, and edge cases.
- Protect seed/reset scripts from production execution.
- Provide a safe test-account access workflow that does not require sharing personal credentials in chat.
- Capture authentic screenshots for owner Decision Deck, staff Flow View, Workline states, booking timeline, inbox triage, service setup, availability exception, context switcher, loading, empty, error, and reduced-motion states.
- Associate captures with persona, route, viewport, seed revision, capture date, and source environment.

## Section 10 — Phased Delivery Plan context

The phase table confirms the surrounding recovery structure:

| Recovery phase | Outcome | Primary files/surfaces | Exit criteria |
|---|---|---|---|
| R3 — Operating shell | Rebuild TeamShell and Workline with startup-grade orientation, responsive behavior, and role-safe context switching. | `team-shell.tsx`, `live-workline.tsx`, route announcer, workspace styles. | Now/next/at-risk works with real data on desktop and mobile. |
| R4 — Owner and staff homes | Replace generic KPI grids with Decision Deck and Flow View. | `workspace-operational-home.tsx`, `dashboard home` query contracts. | Owner/staff each identify the next decision in five seconds using real data. |
| R5 — Daily execution routes | Make bookings, calendar, inbox, meetings, services, staff, and availability consistently fast to scan and act on. | Priority route components and shared primitives. | Every route has one clear primary task, safe errors, busy feedback, and semantic color consistency. |

## Interim conclusion

Phase 3.4 appears to belong to the **R3 operating shell / Workline** recovery track rather than the later release-gate pages. The exact implementation checklist likely sits on earlier pages immediately before the validation sections, so those earlier pages must be inspected next.

## Exact Phase 3.4 scope recovered from earlier pages

### Section 4.2 — Live Workline behavior

The PDF pages immediately before the later validation sections show that the Workline is part of the R3 operating-shell track. The visible checklist items captured for this section are:

- Use **text, time, icon, and color together** so meaning is never carried by hue alone.
- Semantic color meanings are fixed: **coral = human review; aqua = current/live; amber = time risk; blue = deliberate navigation/action**.
- Allow a selected Workline item to reveal a **compact detail/action panel** with an interruptible, keyboard-safe transition.
- Refresh on a **bounded interval** with **stale-data indicators**; never animate full tables or reorder large lists on every refresh.
- Instrument performance safely by measuring **load/refresh latency** and **failure categories** without sending personal booking content.

### Section 4.3 — Dual-persona context without authority confusion

The neighboring shell requirements remain directly relevant because the Workline must honor persona boundaries:

- Use a named context switcher: **Manage [company]** and **My appointments**. Do not call this generic “Account” or “Switch mode”.
- Show the switcher only after the **deferred, authorized customer-context check** completes.
- Preserve isolated query caches, authorization checks, private metadata, and independent shell state after switching.
- Sign-out remains separate and failure-safe; it is never hidden inside the persona switcher.

### Acceptance for Phase 4 / R3 operating shell

The PDF states the shell acceptance as follows:

> At 1440px, 768px, and 375px the user can answer now/next/at-risk and reach the relevant route with one deliberate action. The shell feels energetic and technical, but no feature competes with the actual work.

This acceptance sentence strongly indicates that Phase 3.4 is the remaining Workline/status completion step for the R3 operating shell.

## Related operational-home context

The immediately following pages also confirm the role split that the Workline must support rather than blur:

| Home state | Primary question | First visual surface | Must not show |
|---|---|---|---|
| Owner: Decision Deck | “What business decision needs me now?” | Real at-risk/next-work cluster and run sheet. | Customer account context, root controls, invented vanity metrics. |
| Staff: Flow View | “What do I do next?” | Next appointment and personal queue. | Revenue, billing, owner growth tools, unassigned management burden. |

## Interaction contract context that constrains Phase 3.4

The same PDF section defines the timing and semantic-motion rules that Workline behavior must keep:

| Interaction | Duration | Required behavior |
|---|---|---|
| Press/tap acknowledgement | 80–100ms | Transform/opacity response, never delayed by a network round trip. |
| Button, filter, and chip selection | 140–160ms | Clear state change with visible focus and semantic color. |
| Route/panel transition | 180–220ms | Preserve orientation; announce destination for assistive technology. |
| Queue/status settlement | 240–320ms | Show an object moving to its new state only after mutation success or explicit optimistic policy. |
| First Workline orientation | 300–420ms, once | Establish hierarchy; remove under reduced motion. |

The PDF then adds three hard rules:

- Centralize timing/easing tokens. Use **transform and opacity**, not continuous top/left/width/height/blur animation.
- Do **not** use animation to conceal authorization, data refresh, destructive actions, or error-state changes.
- Respect `prefers-reduced-motion`, contrast preferences, and touch environments. No hover effect may be the only state cue.

## Execution-routes context proving Phase 3.4 priority

Under **Execution Routes: Make Daily Work Faster Than Open-Source Alternatives**, the PDF lists the top-priority shell row:

| Priority | Surface | Required recovery work | Product advantage to prove |
|---|---|---|---|
| P0 | TeamShell, Workline, context switcher | Prism Control tokens, canonical assets, SVG icons, navigation hierarchy, mobile sheet, real operational orientation. | The user knows where they are and what matters instantly. |

## Backend and state-integrity rules that must survive the implementation

The Phase 3.4 implementation must preserve the following rules from Section 6.1:

- Every list, metric, status, filter count, and detail panel has a defined **authorized query source** and **bounded payload**.
- Every mutation exposes **row-level busy state**, a safe generic failure message, retry/recovery behavior, cache invalidation, and a clear settled state.
- Never make color, animation, or optimistic UI imply success before backend policy allows it.
- Use current `requireCompanyAccess` / `resolveCallerCompanyId` patterns consistently; do not duplicate tenant lookup logic in routes.
- Keep booking admission, webhook idempotency, CSRF policy, authorization, rate-limit, CI, and operational verification remediation intact.
- Preserve private metadata (`noindex`, `nofollow`, `noarchive`) and route error boundaries on authenticated routes.

## Performance context relevant to Workline

The next section reinforces performance constraints that Phase 3.4 should preserve:

- Render the app shell and page structure before optional atmospheric effects, analytics, or noncritical media.
- Keep logo and first-screen type available early; do not block the first task on loading multiple font families or icon fonts.
- Use query stale times, compact home/Workline payloads, cancellation, and deferred search to prevent interface churn.
- Reserve image/media dimensions, avoid layout-shifting skeletons, and limit blur/filter surfaces to a few composited layers.

## Working implementation hypothesis

Phase 3.4 is the **Live Workline completion phase** for R3. The likely implementation focus is to make the Workline a truthful, compact, persona-safe operational strip that answers **Now**, **Next**, and **At risk**, reveals a keyboard-safe detail panel, handles stale/partial/error states explicitly, refreshes on a bounded interval without disruptive list movement, and respects reduced-motion / contrast / touch / accessibility rules.
