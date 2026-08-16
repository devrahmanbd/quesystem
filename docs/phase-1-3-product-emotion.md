# Phase 1.3 — Product emotion map

## Purpose

The product emotion map turns QUE's intended product feeling into an enforceable interface contract. It is deliberately narrower than a visual design guide: a moment has one intended feeling, a small set of permitted signals, visible meaning, and one clear next action. The contract prevents local components from creating their own emotional language through pulses, celebration effects, ambiguous role labels, decorative metrics, or unsupported proof.

The source of truth is `src/lib/product-emotion.ts` (`PRODUCT_EMOTION_CONTRACT_VERSION 1.3.0`). The contract composes with `prism-control.ts` for semantic color meaning and `evidence-attention.ts` for scarce salience, grouping zones, calm feedback, and degraded states.

## Closed product moments

| Moment | Intended feeling | Interface obligation |
|---|---|---|
| `dashboard-open` | Operational clarity | Establish the Workline and dominant action before secondary information. |
| `action-complete` | Settled control | Show a calm completion, update the relevant timeline, and stop. |
| `exception-seen` | Diagnosable resolution | Name the exception, identify the affected object, and expose one recovery path. |
| `context-switch` | Role confidence | Keep the active role and identity visible during transitions. |
| `public-visit` | Friction relief | Use real workflow language, approved evidence, and one primary CTA. |

These are not interchangeable labels. For example, a `risk` signal can support an exception, but it cannot be used as a generic attention decoration on the dashboard. `live` communicates synchronization or capacity and is never a button color.

## Runtime integration

`ProductMomentFrame` in `src/components/product-moment.tsx` applies stable `data-product-moment`, `data-intended-feeling`, and `data-emotion-contract` attributes. It validates the expression without blocking content. Invalid expressions are visible to development diagnostics through `onPolicyViolation` and a development warning, while the user still receives the underlying content. This avoids turning a visual governance defect into an outage.

The component adapters are intentionally small but not passive. `CalmCompletion` provides a settled, non-celebratory completion cue. `ExceptionResolution` requires copy that states what happened, what is affected, and one action owned by the caller. `RoleIdentityCue` keeps role and identity distinct so context transitions do not create authority ambiguity.

## Failure and degraded-state behavior

The emotion contract does not invent data or retry network operations. Owners of the affected workflow remain responsible for loading, timeout, retry, idempotency, and structured error handling through the existing workspace functions and degraded-state policy. An exception expression must remain useful when its recovery request fails: preserve the affected-object label, expose the failure text, keep the same action target available when retry is safe, and never replace a failure with a completion cue.

Public proof must use `live-data` or an explicitly approved fixture. `conceptual-copy` is rejected for the `public-visit` moment because an aspirational statement cannot be presented as product evidence. This is a contract-level protection against fabricated trust signals.

## Accessibility and motion boundaries

Every moment requires visible or equivalent accessible meaning and a non-color cue. The CSS layer includes focus-visible treatment, mobile wrapping for exception actions, forced-colors fallbacks, and reduced-motion/reduced-transparency behavior. Completion uses one short settle motion only when motion is permitted. Confetti, repeated pulse, autoplay loops, fake urgency, and multiple primary actions remain forbidden.

## Testing

`tests/unit/product-emotion.test.ts` covers the closed registry, signal compatibility, dashboard grouping, calm completion, exception requirements, role identity, public proof integrity, primary-action budgets, collection auditing, stable attributes, and forbidden-cue uniqueness. Future moment work must add a contract case before adding a new surface or signal.
