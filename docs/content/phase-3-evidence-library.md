# QUE Phase 3 Product Evidence Library

**Phase:** 3 — Product evidence library, imagery system, diagrams, and contrast upgrade
**Status:** Baseline contract for Phase 4 page production

## Purpose

Long-form marketing content is not approved by word count alone. A product claim becomes publishable when the team can show what the reader would see, explain the operating state, and identify the source and date of the proof. This library defines the evidence vocabulary for QUE’s eleven public pages.

The library separates **live product evidence**, **approved fixture evidence**, **architecture evidence**, **workflow evidence**, **documentation evidence**, and **conceptual explanation**. Conceptual explanation may teach an operating idea, but it cannot be presented as a screenshot or as proof that a current feature exists.

## Evidence classes

| Class | Meaning | Allowed public use | Required provenance |
|---|---|---|---|
| Live product capture | A seeded or approved environment capture of the current product. | Product screenshots, interaction sequences, UI state explanations. | Environment, route, role, fixture version, capture date, reviewer. |
| Approved fixture capture | A deterministic fixture rendered for a known state where live data is unsafe or unavailable. | Empty, loading, error, permission, and safe demo states. | Fixture ID, schema/version, state, renderer version, reviewer. |
| Workflow evidence | A diagram or annotated sequence showing a supported process. | Explain ownership, transitions, booking flow, and recovery. | Source capabilities, version, diagram owner, review date. |
| Architecture evidence | A deployment or integration diagram based on actual system boundaries. | Explain self-hosting, Supabase, Redis, observability, and integrations. | System source, environment assumption, security reviewer. |
| Documentation evidence | A current runbook, API contract, test, or configuration reference. | Support technical and operational claims. | Document path, version, test/verification date, owner. |
| Conceptual illustration | An abstract visual that explains a problem or mental model. | Editorial context and visual transitions. | Marked as conceptual; cannot imply a live UI state. |

## Required state coverage

Any product surface used as evidence must be captured in the state that a reasonable reader needs to understand. The minimum state set is **ready**, **loading**, **empty**, **partial**, **stale**, **unavailable**, **error**, and **permission-limited** where the surface supports those conditions. A polished ready state without its failure behavior is incomplete evidence for a serious operations product.

The capture should preserve the meaningful layout while replacing personal data with seeded or synthetic values. It should show the role or permission context when visibility changes by role. It should not expose secrets, access tokens, private tenant identifiers, unredacted email addresses, real customer records, or provider credentials.

## Evidence record fields

Every record uses the following fields: `evidenceId`, `claimIds`, `pageIds`, `class`, `surface`, `state`, `audience`, `sourcePath`, `fixtureId`, `role`, `environment`, `capturedAt`, `reviewedAt`, `owner`, `redactionStatus`, `accessibilityStatus`, and `notes`. Missing provenance is a review failure, not a reason to guess.

## Claim-to-evidence mapping

| Claim family | Minimum evidence |
|---|---|
| Booking-led workflow | Public booking capture plus operational handoff sequence. |
| Availability and rules | Configuration view plus resulting availability or documentation reference. |
| Role-aware operations | At least two role contexts or an approved role matrix with route behavior. |
| Customer follow-up | Workflow sequence with supported event/state transitions; no unverified outcome metric. |
| Calendar connectivity | Integration setup/documentation and authorization failure state. |
| Branded public experience | Public capture from the approved theme registry and responsive states. |
| Self-hosted operation | Architecture/runbook evidence showing dependencies and operator responsibilities. |
| Security and tenant boundaries | Security contract, route policy, RLS evidence, and safe architecture diagram. |
| Observability | Dashboard/metric/log routing evidence from the self-hosted stack, with no sensitive payloads. |
| Commercial terms | Approved pricing source and legal review; screenshots alone are insufficient. |

## Visual proof review

Product reviews whether the evidence demonstrates the claim. Engineering reviews whether the source is current and whether the state can be reproduced. Security reviews redaction and tenant boundaries. Design reviews legibility, contrast, responsive framing, and whether decorative effects obscure the proof. SEO reviews the visible caption, alt text, figure relationship, and page intent.

## Prohibited evidence

Do not use stock photography, third-party image CDNs, invented dashboards, fabricated testimonials, anonymous customer logos, unapproved benchmark charts, placeholder metrics, or generated UI that is presented as a live QUE surface. AI-generated visuals may establish the Signal Atlas atmosphere or illustrate an abstract concept, but they must be labeled conceptually and must not carry a current-product claim.

## Phase 3 exit rule

Phase 3 evidence is ready for page production when each Phase 4 section has a claim-to-evidence mapping, the required capture or diagram is registered, redaction and accessibility are reviewed, conceptual art is clearly separated from product proof, and every missing asset has an owner and due state rather than an invented substitute.
