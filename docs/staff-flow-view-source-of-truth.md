# QUE Staff Flow View Source of Truth

**Release phase:** Recovery Plan Phase 5.2
**Contract:** `FLOW_VIEW_CONTRACT_VERSION = 5.4.0`  
**Primary sources:** `src/lib/flow-view.ts`, `src/lib/flow-view.functions.ts`, `src/components/staff-flow-view.tsx`, `src/routes/_authenticated/dashboard.index.tsx`, and `tests/unit/flow-view.test.ts`

## Product question and persona boundary

The Staff Flow View is the staff member’s operational home. Its single question is: **“What do I do next?”** It is not an owner dashboard, financial report, management console, or company-wide workload board. The route is mounted only for the staff persona by the authenticated dashboard switcher, and every server query is scoped to the authorized staff membership.

The visible hierarchy is deliberately stable: the next confirmed appointment and its preparation or handoff posture lead the page; the personal chronological queue follows; availability and handoff signals provide context; and one sanctioned next action closes the surface. The Workline is rendered as operational context rather than as an additional metric-card grid.

## Evidence and derivation contract

The server derives the Flow View from authorized staff-scoped data. A closed lead set contains `next-appointment`, `queue-wait`, and `calm`. The lead is based on confirmed upcoming work, pending personal work, and a genuinely empty schedule; it never uses company-wide owner counts. Preparation state is pure time math over the scheduled instant, governed service duration, and the declared preparation and handoff windows.

The personal queue is chronological, own-customers-only (D7), and bounded by `FLOW_QUEUE_MAX_ROWS`: the queue holds only the viewer's own appointments, so each row carries that customer's real name as its label, falling back to "Customer booking" when the name is absent. Wire payloads carry the customer's name only for the viewer's own appointments; they never contain email addresses, phone numbers, notes, or question answers. Each row exposes only the sanctioned customer label, schedule, status, service label, and duration needed for staff execution, plus its operation version so the detail drawer can offer only version-checked actions. Selecting a queue row — or the next-appointment card — opens the appointment detail in the shared `AppointmentDetailDrawer` over the schedule, never by navigating away; the drawer offers only the actions `drawerActionsFor` derives for the staff role (the operator transitions, plus the reason-required cancel gated on `bookings.cancel`, which staff do not hold by default). Actions resolve only to the closed route set in `FLOW_VIEW_ACTION_PATHS`.

Availability is derived from governed `staff_availability` rows using weekday and time intersection. Malformed or absent rows produce the closed `not-scheduled` state; the UI never invents availability. The unlinked state is explicit and gives exactly one authorized support or next step rather than silently failing or presenting company data.

## State and failure behavior

Loading is represented by a deliberate skeleton. An authorization or endpoint failure is rendered as a retryable, accessible error surface. Partial reads disclose that some operational context is unavailable and do not present incomplete data as complete. Empty schedules render a calm state, while pending work renders a queue-wait state. Unlinked staff receive a truthful linking explanation. No state uses animation to imply authorization, refresh completion, mutation success, or error resolution.

The server applies bounded retries and rate limiting through the existing workspace-health contract. Refresh remains within the governed 30–90 second interval, with stale data treated as stale rather than silently relabeled as current. Diagnostics contain endpoint, classified failure category, and bounded timing only; customer content and booking content remain excluded.

## Interaction and accessibility contract

The primary action acknowledges immediately and routes only after the user’s intentional interaction. Buttons, queue rows, chips, and retry controls expose visible focus and semantic state without depending on hover. Detail and route transitions preserve orientation, announce destination changes where applicable, and retain reduced-motion and reduced-transparency behavior. Touch targets remain usable on compact screens, while keyboard users can operate the complete flow without focus loss or scroll jumps.

## Acceptance evidence

At **1440px, 768px, and 375px**, a staff user can identify the next appointment, personal queue, and one permitted next action without owner-only residue. The component and server contracts cover loading, empty, unlinked, partial, permission, retryable error, privacy-safe payload, refresh-band, rate-limit, and persona-isolation behavior. `tests/unit/flow-view.test.ts` is the release gate for the closed vocabulary, route set, source wiring, CSS surface, and TODO completion.

This document is intentionally descriptive rather than a second implementation authority. Changes to the Flow View must update the typed contract and its tests first, then update this source-of-truth document in the same phase.

## Recovery-plan mapping

Phase 5.2 closes the staff execution-flow recovery item by preserving a personal, evidence-led home instead of rebuilding the owner dashboard for staff. The implementation removes owner residue at the source, keeps the wire privacy-safe, and makes degraded states explicit so a busy staff member can trust the next action presented.

**Source PDF:** `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`

**Repository TODO:** `TODO.md`, section `5.2 Staff home: Flow View`

