# QUE Editorial Review Log

**Program:** 12-phase content, SEO, and visual expansion
**Current phase:** Phase 0 — Product truth and SEO foundation
**Review state:** Awaiting stakeholder approval of the baseline decisions

## Review protocol

Each page brief and source document must pass product, engineering, design, SEO, security, and legal review as applicable. Reviewers must cite a ledger ID or source-of-truth file rather than approving a general impression. “Looks right” is not sufficient for a product claim, screenshot, metric, pricing statement, policy, or integration promise.

## Phase 0 decisions recorded

| Decision ID | Decision | Rationale | Status | Owner |
|---|---|---|---|---|
| D-0001 | Use the current repository and approved source-of-truth contracts as the product evidence base. | Prevents marketing copy from outrunning implementation. | Recorded | Product + Engineering |
| D-0002 | Treat calling, internal chat, and conference capabilities as future-facing, not current QUE features. | The inherited product context explicitly defers those systems. | Recorded | Product |
| D-0003 | Keep deployment-dependent integrations conditional in public copy. | Self-hosted Supabase, Redis, calendar, mail, storage, and observability require configured environments. | Recorded | Platform + Engineering |
| D-0004 | Require a manifest entry for every public product visual. | Prevents private data, secrets, stale fixtures, or misleading states from entering marketing assets. | Recorded | Security + Design |
| D-0005 | Use the existing public SEO contract for canonical URLs, robots directives, metadata validation, and base URL resolution. | Avoids competing SEO implementations. | Recorded | SEO + Engineering |
| D-0006 | Make the eleven-page program evidence-led rather than word-count-led. | Meaningful content must improve understanding, not create filler. | Recorded | Product Marketing |
| D-0007 | Do not publish customer proof, metrics, pricing, guarantees, certifications, or comparative superlatives without an approved source. | These statements create commercial and legal risk when unsupported. | Recorded | Legal + Product |

## Unresolved decisions for Phase 1

| Question | Why it matters | Required decision owner |
|---|---|---|
| What is the canonical path for Why QUE? | The current route inventory does not prove a final `/why-que` route. | Product + Engineering |
| Should About and Security remain separate pages? | The repository contains both concepts, while the new program has eleven fixed page slots. | Product Marketing + Security |
| What are the final names and capabilities of the five official themes? | Theme copy and visual evidence must use exact approved names. | Design + Product |
| Which calendar providers are supported for the release being marketed? | Public copy must not imply universal integration availability. | Engineering |
| What pricing and refund terms are approved? | Pricing and legal pages cannot be drafted as current commercial terms without a source. | Product + Legal |
| Which observability components are required versus optional? | Self-hosted documentation must distinguish the supported baseline from extensions. | Platform |
| Which public routes are indexable? | Tenant pages, previews, authenticated routes, APIs, and legal aliases need separate controls. | SEO + Engineering |
| Is publishable customer proof available? | Case studies and logos require permission and source data. | Growth + Legal |
| Who owns each page after launch? | Long-form pages degrade quickly without a maintenance owner and review cadence. | Product leadership |

## Phase 0 approval record

| Review area | Reviewer | Date | Result | Notes |
|---|---|---|---|---|
| Product truth | Pending | — | Pending | Review `00-content-truth-ledger.md` and claim IDs C-001–C-020. |
| Engineering evidence | Pending | — | Pending | Confirm implementation and test references for verified and conditional claims. |
| Security and privacy | Pending | — | Pending | Confirm exposure classes, redaction rules, and future-feature exclusions. |
| SEO and IA | Pending | — | Pending | Approve canonical paths, redirects, indexability, and metadata ownership. |
| Design and visual evidence | Pending | — | Pending | Confirm manifest requirement and Signal Atlas treatment boundaries. |
| Legal and commercial | Pending | — | Pending | Required before drafting pricing, refund, legal, guarantee, and testimonial copy. |

## Handoff to Phase 1

Phase 1 begins when the open decisions have owners and the baseline artifacts are committed. The first Phase 1 output should be a signed page brief and evidence request for each page, not a bulk-generated content dump. Any page brief that contains a claim not found in the claim ledger must add the claim, assign an owner, and obtain a status before implementation.

## Change log

| Date | Change | Reviewer |
|---|---|---|
| 2026-08-17 | Initial Phase 0 review log created with decisions, unresolved questions, and approval slots. | Manus AI |
