# QUE Decision Deck — Source of Truth

**Release phase:** Recovery Plan Phase 5.1  
**Contract:** `DECISION_DECK_CONTRACT_VERSION = "6.1.0"`  
**Primary sources:** `src/lib/decision-deck.ts`, `src/lib/decision-deck.functions.ts`, `src/components/decision-deck.tsx`, `src/routes/_authenticated/dashboard.index.tsx`, `src/lib/workspace-buckets.server.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`, `src/styles.css`, and `tests/unit/decision-deck.test.ts`.

## Product question and persona boundary

The Decision Deck is the owner’s home surface. Its question is: **“What is happening today, what needs attention, and what should I do next?”** It is not a reporting dashboard, a revenue forecast, a growth scorecard, or a staff queue. The owner route leads with a run sheet + attention queue: the schedule is the primary surface, beside a short queue of operational work ordered by urgency, under one compact line of real day-scoped counts.

The staff persona does not receive owner decision data through this surface. Staff use the separate Flow View contract. Customer records remain in the customer context. The owner deck’s server function resolves the authorized owner company before reading booking evidence and returns a name-carrying operational wire: the run-sheet rows carry the booking's real customer name and booking id, and nothing else customer-identifying.

## Priority and attention contract

The priority vocabulary is closed to three values: `capacity-conflict`, `awaiting-confirmation`, and `calm`. Conflict has precedence because overlapping confirmed work is a scheduling failure that a simple confirmation cannot resolve. Pending work is derived from the exact pending booking count and is evaluated only when the schedule is not genuinely empty. Calm is a governed residual state, not a decorative default. The priority still shapes the deck payload (the `priority` field), but the screen no longer picks one lead decision: the Needs attention queue carries the operational work in urgency order.

Two possible priorities remain intentionally unclaimed: unanswered customer inquiries and payment exceptions. The current owner-level sources do not verify either claim. Adding either priority requires a new authorized backend source, an updated typed contract, copy, component behavior, and release audit; it must not be inferred from a generic inbox or from absent payment data. In particular, no payment-exception attention item exists: bookings carries no payment status, so there is no verified source to build one from.

| Attention kind | Verified source | Governed destination |
|---|---|---|
| `capacity-conflict` | Genuine overlap of confirmed bookings in the viewed company day: same staff, intersecting [start, start+duration) windows, more than one booking involved | `/dashboard/calendar` |
| `awaiting-confirmation` | Exact pending booking count for the viewed company day, plus the oldest pending booking's waiting time | `/dashboard/bookings` |
| `released-slots` | Cancelled bookings on the viewed company day (open opportunities) | `/dashboard/bookings` |
| `waitlist-recovery` | Waitlist rows in status `waiting` whose preferred window touches the viewed company day | `/dashboard/bookings` |

Freed slots are offered to the waitlist automatically by the confirmation-release sweep and held for 15 minutes; there is no owner "Offer to waitlist" button because no such owner action exists in the product. The attention detail states this so the owner is never left wondering whether an offer went out.

The deck does not expose revenue, growth, ratings, income, profit, conversion, or other vanity metrics. Momentum is limited to source-backed operational counts such as the next confirmed time and the number of upcoming bookings. Saturated color is reserved for the decision signal; the Workline is contextual and is not rendered as a second metric grid.

## Day navigation, summary line, and run sheet

The viewed day is a parameter, resolved server-side in the company timezone (`companyDayBoundsForDate`): the header shows the viewed day and business context, the date navigation steps whole company days, and a "Today" button returns from any other day. The KPI strip is gone — its place is one compact day-summary line of real, day-scoped counts (appointments · awaiting confirmation · open opportunities), built by `buildDaySummary` from the same verified counts the schedule shows, with every segment linking to the bookings page. There is no Tomorrow tile: tomorrow is reached through date navigation, like any other day.

The server payload is bounded to decision priority, verified counts, conflict state, timestamps, partial-data state, and a name-carrying run sheet. Run-sheet rows are capped at `RUN_SHEET_MAX_ROWS`, sorted chronologically, and carry the booking's real customer name (null when the booking has none — the component falls back to the literal `Customer booking` label, never a fabricated name), the booking id (the short reference is the first 6, the same form the bookings page shows), service name, duration, staff display name, schedule, sanctioned status, and the booking's operation version (so the detail drawer can offer only version-checked actions). The run sheet and the summary counts are scoped to the viewed company day, and the heading date renders in the company timezone, so the schedule and the counts can never disagree about which day is on screen. The cancelled rows for the viewed day ride the wire as `cancelledRows` (the released-slots source) and the waiting waitlist rows as `waitingRows`. The Next confirmed time renders in the viewer's local timezone — the established display rule shared with the run-sheet rows and the calendar agenda — so the empty-day line's time always matches the calendar's time for the same booking; the next-confirmed shortcut applies to today only, so other days query from now. The company timezone governs day bounds, counts, and the heading date, never a displayed time. Email addresses, phone numbers, notes, question answers, and similar contact fields are prohibited from both the server select and component render path.

A pending row receives the safe action **Review booking** as a real button. A confirmed row receives no action label — restating the Confirmed status added noise. Selecting a run sheet row — anywhere on it, or its **Review booking** action — opens the appointment detail in a drawer over the schedule (plan §4): the drawer shows the real booking state and offers only the governed operator actions (the confirm / complete / no-show transitions and the reason-required cancel, gated on `bookings.cancel`), and a successful action refreshes the schedule behind it. Other statuses receive **No action**. A confirmed or completed row whose time has passed renders dimmed with no action control instead of vanishing from the day (done is a state, not a button); a pending row in the past still reads **Review booking**. The conflict banner names the overlapping bookings (staff, service, times), and the involved run-sheet rows carry an **Overlap** flag. No row creates a contact workflow or invents an operation that the backend does not authorize.

The header carries exactly one primary action, **New booking**, linking to the company's public book page; it renders only once the company slug is known, never as a dead link. The shell topbar carries no primary action. Today exposes no content-operations surface: the CMS footer sentence is removed, and the wire carries no content field to render.

## Resilience, rate limits, and diagnostics

The `getOwnerDecisionDeck` server function is protected by Supabase authentication and the shared `workspace.decision` rate-limit bucket. The bucket is fail-closed and allows a bounded burst of ten requests per sixty seconds. Primary and secondary reads use `resilientWorkspaceCall` with bounded retries. Failures are classified through the shared workspace error taxonomy, logged through `logWorkspaceFailure`, and surfaced through the workspace-health contract rather than being swallowed or represented as fresh data.

The client uses the governed thirty-to-ninety-second refresh band. Loading, partial recovery, empty onboarding, empty day, calm with work, permission, quota, and retryable endpoint failure are distinct states. A failure has one retry path and accessible status/alert semantics. Diagnostics contain endpoint, classification, bounded latency, and source identifiers only; customer content and credentials are excluded.

## Interaction and accessibility contract

The owner must be able to identify the day's schedule, the attention queue, the single next action per item, and the day-summary counts at desktop, tablet, and narrow mobile widths. The component uses semantic headings, labelled regions, visible focus, keyboard-reachable actions, touch-safe controls (44px date-navigation and attention targets), and reduced-motion behavior. Workline context remains visually subordinate to the schedule. Motion is limited to acknowledgement and state transitions and is disabled or reduced when the user requests reduced motion.

## Acceptance evidence

Phase 5.1 is accepted when the typed contract remains versioned at `6.1.0`; the dashboard home leads with `DecisionDeck` for owners; the owner endpoint is authenticated, rate-limited, retried, classified, and logged; the wire is privacy-safe and bounded; the decision priorities and route destinations remain closed; vanity metrics cannot enter the deck; the run sheet is chronological and capped; refresh remains within the governed band; the Workline is context rather than a pulse-card grid; and the primary surfaces are deliberate: loading, partial/error, empty onboarding, empty day, calm with work, and actionable attention states.

`tests/unit/decision-deck.test.ts` is the release gate. It audits the contract, attention model, route closure, vanity-metric exclusion, privacy fields, run-sheet rules, momentum derivation, refresh policy, server resilience wiring, rate-limit registration, health diagnostics, component wiring, stylesheet surface, day navigation, summary-line computation, contract-token migration, mono rendering, and TODO attribution.

This document is descriptive rather than a second implementation authority. Contract changes must be made first in the typed Decision Deck source and its tests, with this document updated in the same release phase.

## Recovery-plan mapping

Phase 5.1 closes the owner-home recovery item by replacing equal-weight pulse cards with a run sheet beside an attention queue. It preserves truthful server derivation, avoids fabricated business metrics, keeps staff and customer authority boundaries intact, and makes degraded data visible so the owner can act without guessing.

**Repository TODO:** `TODO.md`, section `5.1 Owner home: Decision Deck`  
**Source PDF:** `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
