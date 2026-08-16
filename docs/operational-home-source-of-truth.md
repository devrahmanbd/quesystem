# QUE Operational Home Source of Truth

**Recovery phase:** 3.1
**Contract scope:** Owner Decision Deck, Staff Flow View, dashboard role routing, and route-level degraded states.

## Product question

The operational home is not a metrics dashboard. It answers one immediate question for the active persona:

- **Owner:** “What business decision needs me now?”
- **Staff:** “What do I do next?”

The first visual surface must therefore be a verified decision or next-action composition. Secondary counts are evidence, not decoration, and appear only after the primary work surface.

## Owner: Decision Deck

`DecisionDeck` owns the owner-specific operational composition. Its server contract resolves the lead priority from verified workspace data and returns a bounded chronological run sheet. The client does not invent priorities, customer identities, vanity metrics, revenue claims, growth claims, ratings, or performance claims.

The order is deliberately stable:

1. The Workline provides operational context.
2. One governed decision lead provides the first safe action.
3. Compact source-backed momentum signals follow the decision.
4. The chronological run sheet provides time, service, staff, state, and the next safe action.

The deck fails closed. Loading, connection failure, partial data, empty schedule, and calm/clear states all have explicit rendering paths. A missing or malformed decision kind falls back to a manual bookings review route rather than presenting invented confidence.

## Staff: Flow View

`StaffFlowView` is structurally distinct from the owner home. It leads with the next appointment and preparation/handoff posture, then presents personal queue, availability, permitted inbox/bookings work, and one sanctioned next action. Owner financial, growth, billing, quota, and configuration concerns are absent from the source and enforced by static tests.

An unlinked staff account receives an explanatory state with one authorized support action. A partial response states that only verified data is shown. A failed request renders a retryable error surface instead of a blank route.

## Route-level failure boundary

The authenticated dashboard route has a separate owner identity/pulse dependency used to name the workspace. This dependency is not allowed to turn an operational outage into a thrown blank page. `OwnerPulseError` renders a deliberate alert with:

- a truthful statement that the workspace overview could not load;
- an explicit guarantee that unverified workspace data is not shown;
- one local retry action;
- no animation-dependent authorization or freshness cue.

Once the identity query succeeds, `DecisionDeck` owns its own query, partial-data state, retry behavior, and health telemetry. The two queries remain separate because they have different data authority and cache responsibilities.

## Interaction contract

The operational home uses the shared Prism motion vocabulary: immediate press acknowledgement, clear filter/focus changes, orientation-preserving route/panel transitions, and post-success queue settlement. Async mutation success is never implied by an animation. `prefers-reduced-motion`, contrast preferences, keyboard focus, and touch environments remain first-class state requirements.

## Acceptance evidence

The focused Phase 3.1 contract suite passes **179 tests** across the execution-route, Decision Deck, and Flow View contracts. The suite verifies persona routing, decision and flow contract versions, forbidden vanity metrics, source-backed run sheets, staff residue exclusion, degraded states, retry behavior, health wiring, sanctioned routes, and the new owner route-level retry boundary.

## Governing files

| Responsibility | Source of truth |
|---|---|
| Owner decision and run sheet | `src/components/decision-deck.tsx`, `src/lib/decision-deck.ts`, `src/lib/decision-deck.functions.ts` |
| Staff next-action surface | `src/components/staff-flow-view.tsx`, `src/lib/flow-view.ts`, `src/lib/flow-view.functions.ts` |
| Persona route split | `src/routes/_authenticated/dashboard.index.tsx` |
| Shared health telemetry | `src/components/workspace-health.tsx` |
| Evidence tests | `tests/unit/decision-deck.test.ts`, `tests/unit/flow-view.test.ts`, `tests/unit/execution-routes.test.ts` |
