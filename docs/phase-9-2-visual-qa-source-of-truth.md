# Phase 9.2 — Visual QA Workflow Source of Truth

> Phase 9.2 turns screenshots into traceable release evidence. A frame is not proof merely because it looks polished: it must come from the seeded non-production tenant, the real application route, the declared persona, the closed TODO viewport set, and a capture run that preserves provenance, review status, and failure truth.

## Contract identity and scope

The governing contract is `CAPTURE_MATRIX_CONTRACT_VERSION = 9.2.0` in `src/lib/capture-matrix.ts`. The runtime workflow is intentionally sequential:

1. **Matrix:** validate the closed surface, route, persona, state, and viewport registry.
2. **Capture:** run the Playwright matrix against the seeded tenant and persist provenance-complete entries.
3. **Regress:** compare captures with preserved baselines using the pinned visual-diff policy.
4. **Review:** scan claims before a frame is shared; concept, static preview, generated mock, Figma concept, and old-concept claims cannot be described as the live dashboard.
5. **Register:** persist only redacted release evidence in the operational verification register.

The Phase 3.2 evidence manifest remains the route/persona inventory and approval gate. Phase 9.2 owns the required state × viewport matrix and its capture, regression, review, and register machinery.

## Closed capture matrix

The only Phase 9.2 viewport tokens are `desktop-1440` (1440×900), `tablet-768` (768×1024), and `mobile-375` (375×812). Operational surfaces use the complete viewport trio. The closed state registry covers the Owner Decision Deck, Staff Flow View, Workline and Workline variants, booking timeline, inbox triage, service setup, availability exception, context switcher, loading, empty, error, and reduced-motion rendering.

| Surface | Route | Persona | Required evidence |
|---|---|---|---|
| Decision Deck | `/dashboard` | Owner | One real seeded decision and its operational signals. |
| Flow View | `/dashboard` | Staff | The next appointment and seeded preparation posture. |
| Workline | `/dashboard` | Owner | Live Now/Next/At-risk seeded pulse data. |
| Workline states | `/dashboard` | Staff | Loading, empty, and error postures as observable states. |
| Booking timeline | `/dashboard/bookings` | Owner | Chronological seeded records across states. |
| Inbox triage | `/dashboard/inbox` | Owner | Seeded submissions and triage actions. |
| Service setup | `/dashboard/services` | Owner | Seeded service catalog configuration. |
| Availability exception | `/dashboard/staff-overrides` | Owner | One-off closure or exception form over seeded availability. |
| Context switcher | `/dashboard` | Owner | Persona context switching in the real shell. |
| Loading / empty / error / reduced motion | Contract routes | Contract persona | Honest state evidence, never a simulated settled success. |

The matrix rejects invented surfaces, states, viewports, and malformed rows at build time. Every operational action is captured at the TODO-mandated viewport trio.

## Provenance and failure truth

Every frame entry carries its `id`, surface, route, persona, viewport, seed revision, ISO capture date, source environment, review status, and reduced-motion emulation flag. A screenshot without provenance is decoration, not release evidence. Capture failures are retained as classified records rather than converted into blank or apparently successful frames; the capture runner distinguishes `RateLimited`, `Operational`, `Auth`, and `Data` outcomes.

The runner validates the contract before starting, authenticates through the real `/auth` path, applies the declared viewport, and uses browser media emulation for reduced motion. Reduced-motion evidence is valid only when `prefers-reduced-motion: reduce` was actually emulated. Decorative motion must be disabled while the two information-bearing loading spins may remain.

Capture work is bounded by a token bucket so a visual run cannot become an uncontrolled request burst. Runtime artifacts are written under `tests/.artifacts/capture-matrix.json` and `tests/.artifacts/screenshots/capture-matrix/`; these are non-production evidence outputs and must not be treated as customer data stores.

## Claim review and privacy

Claims are scanned before sharing. The policy refuses language that presents a concept version, static HTML preview, generated mock, Figma concept, mockup, old concept, or explicit not-live frame as the live dashboard. Legitimate vocabulary includes `seeded-tenant`, `synthetic-data`, `captured-from`, `needs_review`, `approved`, and `reduced-motion`.

The verification register is redacted by construction. Its schema rejects customer-identifying keys including `email`, `name`, `phone`, `address`, `customerIdentity`, and `bookingCustomerIdentity`. Human sign-off requires both `signedBy` and `signedAt`; automated systems may produce evidence and verdicts but cannot manufacture human approval.

## Visual regression policy

The opt-in regression runner is `tests/scripts/visual-regression.ts`. It covers exactly the three Phase 9.2 viewports and uses `maxDiffRatio = 0.002`. A missing baseline has one honest outcome: `baseline-established`; it can never be reported as a silent pass. Subsequent runs produce `unchanged`, `regressed`, or `reviewed` verdicts and persist a redacted summary to `tests/.artifacts/verification-register.json`.

A permissive threshold, an invented viewport, a wrong contract version, a `missingBaselineBehavior: pass` policy, a forbidden register key, or an unmatched sign-off fails validation.

## Acceptance and release gates

Phase 9.2 is complete only when the focused capture-matrix audit proves the closed registries, matrix coverage, provenance validation, claim scanner, reduced-motion policy, regression policy, redaction register, and TODO attribution. The repository-supported unit suite, strict TypeScript compilation, production build, and whitespace validation must also pass.

The source of truth is synchronized by assertions in `tests/unit/capture-matrix.test.ts`; changing the contract, capture matrix, runtime policy, privacy boundary, or regression behavior without updating this document fails the release audit.

## References

[1]: https://github.com/devrahmanbd/quesystem2/blob/main/TODO.md "QUE TODO.md Phase 9.2 requirements"
[2]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/capture-matrix.ts "QUE Phase 9.2 capture-matrix contract"
[3]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/scripts/run-capture-matrix.ts "QUE Phase 9.2 Playwright capture runner"
[4]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/scripts/visual-regression.ts "QUE Phase 9.2 visual regression runner"
[5]: https://github.com/devrahmanbd/quesystem2/blob/main/tests/unit/capture-matrix.test.ts "QUE Phase 9.2 static audit suite"
