# Phase 4.2 Recovery Plan Notes

## Source audit

### PDF: `QUE_—_Product_Experience_Recovery_Plan.pdf`

### Pages reviewed: 10–14

The authoritative Phase 4.2 scope appears on pages 10–11, with adjacent acceptance context on pages 12–14.

## Exact Phase 4.2 checklist recovered from the PDF

### Section 4.2 — Make the Workline the signature

The recovery plan requires the subscriber shell to make the Workline a compact, truthful, operational strip rather than decorative chrome.

| Requirement | Exact implementation meaning for QUE |
|---|---|
| Keep a compact Workline directly under the shell header, driven only by authorized real data. | The strip must live immediately below the TeamShell header and may only render server-authorized operational facts. No guessed or role-leaked content is allowed. |
| Render exactly **Now**, **Next**, and **At risk**. Omit unknown data rather than inventing a metric or leaving empty decorative chrome. | The Workline must preserve a closed three-signal model. Unknown or unavailable values should be omitted or shown as explicitly unknown/partial, never backfilled with fabricated counts or placeholders that imply truth. |
| Use text, time, icon, and color together. **Coral = human review; aqua = current/live; amber = time risk; blue = deliberate navigation/action.** | Semantic meaning must never depend on hue alone. Each signal requires textual labeling, time context where relevant, icon reinforcement, and fixed color meaning aligned to the governed palette. |
| Allow a selected Workline item to reveal a compact detail/action panel with an interruptible, keyboard-safe transition. | Selection must open a bounded detail panel that preserves focus control, supports keyboard navigation and dismissal, and uses interruptible transform/opacity motion only. |
| Refresh on a bounded interval with stale-data indicators; never animate full tables or reorder large lists on every refresh. | Refresh cadence must be explicit and rate-limited. Freshness/staleness must be communicated honestly, and refresh behavior must avoid noisy list churn or misleading motion. |
| Instrument performance safely: measure load/refresh latency and failure categories without sending personal booking content. | Telemetry may include operational timings and failure classes, but must exclude customer names, notes, contact details, booking content, and other personal payloads. |

## Neighboring shell and persona constraints that still govern Phase 4.2

### Section 4.1 — Build the Prism Control shell

Phase 4.2 inherits the shell rules because the Workline is part of the shell contract:

- The Workline sits directly below the dedicated `TeamShell` header.
- The shell keeps company identity, active role, account/profile control, and contextual live signal in a purposeful header cluster.
- Mobile navigation remains focus-trapped with trigger focus return, route announcements, and body-scroll prevention without layout shift.
- Navigation order remains governed around daily work: **Today, Calendar, Bookings, Inbox, Meetings**, then business/growth/system groups.

### Section 4.3 — Dual-persona context without authority confusion

The Workline must also preserve persona boundaries:

- The named context switcher remains **Manage [company]** and **My appointments**.
- The switcher appears only after the deferred, authorized customer-context check completes.
- Query caches, authorization checks, private metadata, and shell state remain isolated after switching.
- Sign-out remains separate and failure-safe.

## Acceptance for Phase 4 / subscriber operating shell

> At 1440px, 768px, and 375px the user can answer now/next/at-risk and reach the relevant route with one deliberate action. The shell feels energetic and technical, but no feature competes with the actual work.

## Adjacent operational-home context from pages 12–14

These pages do not redefine Phase 4.2, but they clarify the downstream consumers that the Workline must support.

| Context | Implication for Phase 4.2 |
|---|---|
| Owner Decision Deck prioritizes a real at-risk/next-work cluster and a chronological run sheet. | The Workline must be truthful enough to serve as top-level orientation for owner decisions without inventing momentum or vanity metrics. |
| Staff Flow View leads with next appointment, preparation/handoff state, and one next action. | The Workline must remain compact and role-safe so staff see only actionable orientation, not owner growth or billing residue. |
| Interaction contract centralizes timing/easing and limits motion to transform/opacity. | Workline panel/selection motion must stay within the sanctioned motion vocabulary and disable nonessential orientation animation under reduced motion. |
| P0 execution-route table lists `TeamShell`, `Workline`, and `context switcher` together. | Phase 4.2 remains a P0 operating-shell requirement whose advantage to prove is that the user knows where they are and what matters instantly. |

## Working implementation criteria for QUE

Phase 4.2 is satisfied only if QUE provides a production-safe Workline that:

1. Lives directly under the TeamShell header and remains compact across desktop, tablet, and mobile viewports.
2. Uses only authorized real data to derive **Now**, **Next**, and **At risk**.
3. Omits or explicitly marks unknown/partial data instead of inventing metrics or decorative filler.
4. Uses closed semantic signal meanings with redundant text/time/icon/color cues.
5. Supports a keyboard-safe, interruptible detail/action panel for selected items.
6. Uses bounded refresh with stale indicators and without disruptive list/table motion.
7. Emits privacy-safe telemetry limited to latency and failure categories.
8. Preserves role boundaries, reduced-capability behavior, and one deliberate route action from each signal.
