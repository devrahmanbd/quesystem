# Phase 3.1 Recovery Plan Notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`

## Relevant sections recovered

### 5.1 Owner home: Decision Deck

The owner home must be rebuilt around **decisions, not vanity metrics**.

Observed checklist items from the PDF pages inspected:

- Replace the equal pulse-card pattern with **one owner-specific, source-backed decision composition**.
- Lead with **one Decision Deck** based on the highest real operational priority, such as bookings awaiting confirmation, capacity conflict, unanswered customer inquiry, payment exception, or a calm/clear state.
- Present a **chronological run sheet** as the main work surface, including time, customer, service, staff, state, and the next safe action.
- Place **compact, source-backed momentum signals after the decision surface**.
- Do **not** display revenue, growth, ratings, or performance numbers that do not change today’s decision or lack a verified source.
- Use the **Workline expansion** as at-a-glance operational context, not as a fourth dashboard widget.
- Make **onboarding, empty, loading, error, and partial-data states** as deliberate as the populated state.

### 5.2 Staff home: Flow View

The staff home must answer the question **“What do I do next?”**.

Observed checklist items from the PDF pages inspected:

- Lead with the staff member’s **next appointment** and its **preparation/handoff state**.
- Show the **personal queue**, **availability status**, **permitted inbox/bookings work**, and **one next action** in a stable priority order.
- Remove owner financial, growth, billing, quota, and configuration residue rather than merely disabling it.
- Make an **unlinked-staff state** explain the problem and provide **one authorized support/next step**.

### Home-state comparison table

Observed comparison table content:

| Home state | Primary question | First visual surface | Must not show |
|---|---|---|---|
| Owner: Decision Deck | “What business decision needs me now?” | Real at-risk/next-work cluster and run sheet | Customer account context, root controls, invented vanity metrics |
| Staff: Flow View | “What do I do next?” | Next appointment and personal queue | Revenue, billing, owner growth tools, unassigned management burden |

### 5.3 Interaction contract

Observed timing and behavior requirements:

| Interaction | Duration | Required behavior |
|---|---:|---|
| Press/tap acknowledgement | 80–100ms | Transform/opacity response, never delayed by a network round trip |
| Button, filter, and chip selection | 140–160ms | Clear state change with visible focus and semantic color |
| Route/panel transition | 180–220ms | Preserve orientation; announce destination for assistive technology |
| Queue/status settlement | 240–320ms | Show an object moving to its new state only after mutation success or explicit optimistic policy |
| First Workline orientation | 300–420ms, once | Establish hierarchy; remove under reduced motion |

Additional interaction rules observed:

- Centralize timing and easing tokens.
- Use **transform** and **opacity**, not continuous top/left/width/height/blur animation.
- Do not use animation to conceal authorization, data refresh, destructive actions, or error-state changes.
- Respect **prefers-reduced-motion**, contrast preferences, and touch environments.
- No hover effect may be the only state cue.

## Acceptance cues carried forward

### Acceptance for Phase 4 (upstream shell dependency visible in the same section)

At 1440px, 768px, and 375px the user can answer now/next/at-risk and reach the relevant route with one deliberate action. The shell should feel energetic and technical, but no feature should compete with the actual work.

### Execution-routes table clue relevant to future routing

The next section begins: **“Execution Routes: Make Daily Work Faster Than Open-Source Alternatives.”** The visible P0 row names **TeamShell, Workline, context switcher** and says required recovery work includes Prism Control tokens, canonical assets, SVG icons, navigation hierarchy, mobile sheet, and real operational orientation. The product advantage to prove is that the user knows where they are and what matters instantly.

## Phase 3.1 implementation implications

Phase 3.1 should focus on the operational home surfaces themselves rather than generic dashboard widgets:

1. The owner landing surface should privilege one verified decision cluster and a chronological run sheet.
2. Secondary evidence must remain compact and source-backed.
3. The staff landing surface should privilege next appointment, queue, status, and one safe next action.
4. Shared interaction timing must feel immediate but must not misrepresent async state.
5. All degraded states—loading, empty, partial data, authorization mismatch, and error—need first-class design and test coverage.
6. Product surfaces must avoid cross-persona contamination: owner metrics in staff home, customer context in owner home, or unrelated system controls in daily work surfaces.
