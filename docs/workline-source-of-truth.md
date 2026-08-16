# QUE Workline Source of Truth

**Recovery Plan:** Phase 4.2
**Contract:** `WORKLINE_SIGNATURE_CONTRACT_VERSION = 4.2.0`  
**Implementation:** `src/lib/workline-signature.ts`, `src/components/live-workline.tsx`, and `src/lib/workspace-pulse.functions.ts`

## Purpose

The Workline is the operational status line beneath the subscriber shell. It is not decorative chrome and it is not a booking list. It compresses only verified, authorized signals into three semantic segments: **Now**, **Next**, and **At risk**.

> Unknown data is omitted. A partial response is disclosed. A failed response is retryable. No status signal may imply a successful mutation, authorization, or freshness that the server has not established.

## Segment semantics

| Segment | Meaning | Tone | Authorized source |
|---|---|---|---|
| Now | A nearest active booking inside the live window | Aqua | Owner company membership or linked staff membership |
| Next | The nearest active booking beyond the live window | Blue | Owner company membership or linked staff membership |
| At risk | Pending-overdue review work or an authorized capacity conflict | Coral/amber semantics | Owner risk queries or staff queue pressure |

The live window is fifteen minutes. The component derives the displayed time window from scheduled timestamps and service duration; it never renders customer names, notes, contact information, or free text.

## Server derivation

The server projects the nearest authorized active booking once and passes that record into both the `nowItem` and `nextItem` inputs of `deriveWorklineSignature()`. The pure derivation places it in **Now** when it falls inside the live window and in **Next** when it is farther away. This prevents future bookings from disappearing merely because the UI query returns the same nearest row used for the live-window check.

Owner risk queries are independently tracked. If the pending-overdue or capacity-conflict query fails while the nearest booking and queue query succeed, the response remains usable but is marked `partial: true`. The client must not present the resulting at-risk state as complete certainty. If all required subqueries fail after bounded retries, the server raises a retryable transient workspace error instead of returning stale zeroes.

## Freshness and omission

Automatic refresh is bounded to a minimum of 30 seconds and a maximum of 90 seconds. A response becomes stale after 45 seconds and segments older than five minutes are omitted. First load is `unknown`, not empty and not zero. Zero counts, null values, whitespace-only values, unauthorized values, invalid timestamps, and stale-beyond-recovery values do not receive placeholder chrome.

## Interaction contract

Detail panels are compact and bounded to five rows. They are interruptible, keyboard-safe, and return focus to the originating trigger on Escape or close. Tab cycles within the open panel. Sanctioned actions navigate only to `/dashboard/bookings`, `/dashboard/calendar`, and `/dashboard/staff`.

## Telemetry and privacy

Workline telemetry is restricted to endpoint, classified failure category, and rounded latency. Customer names, email addresses, phone numbers, notes, booking payloads, and other personal content are blocked by the contract and never logged as diagnostic context.

## Acceptance evidence

The Phase 4.2 contract suite verifies segment ordering, semantic tones, omission rules, stale/fresh classification, refresh floors and ceilings, panel focus behavior, sanctioned routes, telemetry blocklists, pure Now/Next/risk derivation, server wiring, and partial-state propagation. Focused verification passed **118 tests** across Workline, workspace health, and interaction contracts. The earlier Phase 3.4 shell integration is retained as the responsive consumer boundary; this document is the Phase 4.2 signature release artifact.

Full repository verification remains the release gate: the complete unit suite, strict TypeScript compilation, production build, and `git diff --check` must all pass before the phase commit is created.
