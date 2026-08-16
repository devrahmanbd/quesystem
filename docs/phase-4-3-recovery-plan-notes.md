# Phase 4.3 Recovery Plan Notes

Source: `QUE_—_Product_Experience_Recovery_Plan.pdf`, pages 11–13.

## Scope

Phase 4.3 is the staff home: **Flow View**. It belongs to the operational-home section and must answer “What do I do next?” rather than display owner or management metrics.

## Staff Flow View checklist

- Lead with the staff member’s next appointment and its preparation/handoff state.
- Show the personal queue, availability status, permitted inbox/bookings work, and one next action in stable priority order.
- Remove owner financial, growth, billing, quota, and configuration residue instead of merely styling it differently.
- Make an unlinked-staff state explain the problem and provide one authorized support/next step.

## Persona boundary table

| Home state | Primary question | First visual surface | Must not show |
|---|---|---|---|
| Staff: Flow View | “What do I do next?” | Next appointment and personal queue | Revenue, billing, owner growth tools, unassigned management burden |

## Interaction contract

- Press/tap acknowledgement: 80–100ms; use transform/opacity response and do not delay acknowledgement on a network round trip.
- Button, filter, and chip selection: 140–160ms; provide clear state change, visible focus, and semantic color.
- Route/panel transition: 180–220ms; preserve orientation and announce destination for assistive technology.
- Queue/status settlement: 240–320ms; show an object moving to its new state only after mutation success or an explicit optimistic policy.
- First Workline orientation: 300–420ms, once; establish hierarchy and remove underused motion.
- Centralize timing/easing tokens. Use transform and opacity rather than continuous top/left/width/height/blur animation.
- Do not use animation to conceal authorization, data refresh, destructive actions, or error-state changes.
- Respect reduced motion, contrast preferences, and touch environments; hover effects must not be the only state cue.

## Phase acceptance

At 1440px, 768px, and 375px, a staff user can identify the next appointment, personal queue, and one permitted next action without owner-only residue. Loading, empty, unlinked, partial, permission, and retryable error states remain deliberate, truthful, and accessible. The implementation must preserve privacy-safe telemetry and persona-scoped authorization boundaries.

## Source

Recovery-plan PDF supplied by the user: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`.
