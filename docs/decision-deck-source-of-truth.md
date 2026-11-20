# QUE Decision Deck — Source of Truth

**Release phase:** Recovery Plan Phase 5.1  
**Contract:** `DECISION_DECK_CONTRACT_VERSION = "5.5.0"`  
**Primary sources:** `src/lib/decision-deck.ts`, `src/lib/decision-deck.functions.ts`, `src/components/decision-deck.tsx`, `src/routes/_authenticated/dashboard.index.tsx`, `src/lib/workspace-buckets.server.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`, `src/styles.css`, and `tests/unit/decision-deck.test.ts`.

## Product question and persona boundary

The Decision Deck is the owner’s home surface. Its question is: **“What is the one operational decision that matters first?”** It is not a reporting dashboard, a revenue forecast, a growth scorecard, or a staff queue. The owner route leads with one real priority and then provides the minimum chronological run sheet needed to execute the day.

The staff persona does not receive owner decision data through this surface. Staff use the separate Flow View contract. Customer records remain in the customer context. The owner deck’s server function resolves the authorized owner company before reading booking evidence and returns a name-carrying operational wire: the run-sheet rows carry the booking's real customer name and booking id, and nothing else customer-identifying.

## Decision derivation contract

The priority vocabulary is closed to three values: `capacity-conflict`, `awaiting-confirmation`, and `calm`. Conflict has precedence because overlapping confirmed work is a scheduling failure that a simple confirmation cannot resolve. Pending work is derived from the exact pending booking count and is evaluated only when the schedule is not genuinely empty. Calm is a governed residual state, not a decorative default.

Two possible priorities remain intentionally unclaimed: unanswered customer inquiries and payment exceptions. The current owner-level sources do not verify either claim. Adding either priority requires a new authorized backend source, an updated typed contract, copy, component behavior, and release audit; it must not be inferred from a generic inbox or from absent payment data.

| Priority | Verified source | Tone | Governed destination |
|---|---|---|---|
| `capacity-conflict` | Genuine overlap of confirmed bookings in today's company day: same staff, intersecting [start, start+duration) windows, more than one booking involved | Coral | `/dashboard/calendar` |
| `awaiting-confirmation` | Exact pending booking count, including the shared `PENDING_AT_RISK_MS` window for risk context | Amber | `/dashboard/bookings` |
| `calm` | Both decision signals clear; empty and with-work surfaces are distinguished | Aqua or blue | `/dashboard/calendar` or `/dashboard/services` |

The deck does not expose revenue, growth, ratings, income, profit, conversion, or other vanity metrics. Momentum is limited to source-backed operational counts such as the next confirmed time and the number of upcoming bookings. Saturated color is reserved for the decision signal; the Workline is contextual and is not rendered as a second metric grid.

## Privacy-safe wire and run sheet

The server payload is bounded to decision priority and kind, verified counts, conflict state, timestamps, partial-data state, and a name-carrying run sheet. Run-sheet rows are capped at `RUN_SHEET_MAX_ROWS`, sorted chronologically, and carry the booking's real customer name (null when the booking has none — the component falls back to the literal `Customer booking` label, never a fabricated name), the booking id (the short reference is the first 8, the same form the bookings page shows), service name, duration, staff display name, schedule, and sanctioned status. The run sheet and the upcoming count are scoped to the company calendar day, and the heading date renders in the company timezone, so the schedule and the counts can never disagree about which day "today" is. The tomorrow count is scoped to the next company calendar day (companyTomorrowBounds), so the Tomorrow tile counts the company's tomorrow, never the viewer's local tomorrow. The deck also carries tomorrowRows — tomorrow's active bookings in the run-sheet row shape, bounded and chronological — so the Tomorrow preview below the schedule and the Tomorrow tile count the same bookings. The Next confirmed time renders in the viewer's local timezone — the established display rule shared with the run-sheet rows and the calendar agenda — so the tile's time always matches the calendar's time for the same booking. The company timezone governs day bounds, counts, and the heading date, never a displayed time. Email addresses, phone numbers, notes, question answers, and similar contact fields are prohibited from both the server select and component render path.

A pending row receives the safe action **Review booking**. A confirmed row receives **On track**. Other statuses receive **No action**. A confirmed or completed row whose time has passed renders dimmed with no action control instead of vanishing from the day (done is a state, not a button); a pending row in the past still reads **Review booking**. The conflict banner names the overlapping bookings (staff, service, times), and the involved run-sheet rows carry an **Overlap** flag. No row creates a contact workflow or invents an operation that the backend does not authorize.

## Resilience, rate limits, and diagnostics

The `getOwnerDecisionDeck` server function is protected by Supabase authentication and the shared `workspace.decision` rate-limit bucket. The bucket is fail-closed and allows a bounded burst of ten requests per sixty seconds. Primary and secondary reads use `resilientWorkspaceCall` with bounded retries. Failures are classified through the shared workspace error taxonomy, logged through `logWorkspaceFailure`, and surfaced through the workspace-health contract rather than being swallowed or represented as fresh data.

The client uses the governed thirty-to-ninety-second refresh band. Loading, partial recovery, empty onboarding, calm-with-work, permission, quota, and retryable endpoint failure are distinct states. A failure has one retry path and accessible status/alert semantics. Diagnostics contain endpoint, classification, bounded latency, and source identifiers only; customer content and credentials are excluded.

## Interaction and accessibility contract

The owner must be able to identify the lead decision, why it matters, the single next action, and the immediate run sheet at desktop, tablet, and narrow mobile widths. The component uses semantic headings, labelled regions, visible focus, keyboard-reachable actions, touch-safe controls, and reduced-motion behavior. Workline context remains visually subordinate to the lead decision. Motion is limited to acknowledgement and state transitions and is disabled or reduced when the user requests reduced motion.

## Acceptance evidence

Phase 5.1 is accepted when the typed contract remains versioned at `5.5.0`; the dashboard home leads with `DecisionDeck` for owners; the owner endpoint is authenticated, rate-limited, retried, classified, and logged; the wire is privacy-safe and bounded; the decision priorities and route destinations remain closed; vanity metrics cannot enter the deck; the run sheet is chronological and capped; refresh remains within the governed band; the Workline is context rather than a pulse-card grid; and the five primary surfaces are deliberate: loading, partial/error, empty onboarding, calm with work, and actionable decision states.

`tests/unit/decision-deck.test.ts` is the release gate. It audits the contract, copy, tone vocabulary, route closure, vanity-metric exclusion, privacy fields, run-sheet rules, momentum derivation, refresh policy, server resilience wiring, rate-limit registration, health diagnostics, component wiring, stylesheet surface, and TODO attribution.

This document is descriptive rather than a second implementation authority. Contract changes must be made first in the typed Decision Deck source and its tests, with this document updated in the same release phase.

## Recovery-plan mapping

Phase 5.1 closes the owner-home recovery item by replacing equal-weight pulse cards with one decision followed by the run sheet. It preserves truthful server derivation, avoids fabricated business metrics, keeps staff and customer authority boundaries intact, and makes degraded data visible so the owner can act without guessing.

**Repository TODO:** `TODO.md`, section `5.1 Owner home: Decision Deck`  
**Source PDF:** `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
