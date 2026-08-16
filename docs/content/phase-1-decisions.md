# QUE Phase 1 Decisions

**Phase:** 1 — Product truth, audience, information architecture, and SEO foundation
**Status:** Implemented baseline; legal and stakeholder approval remain required for commercial and policy copy
**Decision date:** 2026-08-17
**Decision owner:** Product + Engineering

## Decision summary

Phase 1 resolves the open information-architecture questions from Phase 0 without inventing capabilities. The public content program keeps eleven primary destinations, gives each destination one canonical role, and treats route aliases as migration concerns rather than parallel pages. The implementation may continue to expose supporting routes such as About, Security, Help, and individual documentation or blog entries, but those routes must be classified as supporting content and must not compete with the eleven primary pages for the same intent.

## Canonical page decisions

| Program page | Canonical path | Current repository relationship | Decision |
|---|---|---|---|
| Home | `/` | Implemented | Keep canonical. |
| Features | `/features` | Implemented | Keep canonical. |
| Why QUE | `/why-que` | Not yet represented as a dedicated route | Reserve as canonical Phase 1 destination. Until implemented, the approved content source may be staged and linked from Home or Features without creating a duplicate route. |
| Solutions | `/solutions` | Implemented through `/solutions/:slug` | Use `/solutions` as the index destination and `/solutions/:slug` for supported solution detail pages. Do not claim every industry is supported. |
| Pricing | `/pricing` | Implemented | Keep canonical, but publish commercial terms only after legal approval. |
| Documentation | `/docs` | Implemented with `/docs/$slug` | Keep `/docs` as the index and `/docs/$slug` as task-oriented supporting content. |
| Resources | `/resources` | Not yet represented as a dedicated route | Reserve as canonical destination for guides, templates, and practical material. Blog remains separate. |
| Blog | `/blog` | Implemented with `/blog/$slug` | Keep `/blog` as the index and `/blog/$slug` as supporting editorial content. |
| Contact | `/contact` | Implemented | Keep canonical. Consent and response language remain subject to review. |
| Legal | `/legal` | Implemented through `/legal/$slug` | Use `/legal` as the policy index if required by the final navigation; each approved policy retains a stable `/legal/$slug` path. |
| Refund Policy | `/legal/refunds` | Current route is parameterized | Reserve `/legal/refunds` as the preferred public path, with an explicit redirect or alias plan for the existing slug route. Do not publish terms before legal approval. |

## Supporting-route decisions

`/about` remains a supporting company page and must not compete with Why QUE. Its purpose is organizational context, not product differentiation. `/security` remains a supporting trust page and should be linked from Documentation, Pricing, and the footer. It must describe implemented controls and deployment boundaries without claiming certification. `/help` remains an account/support recovery surface and should be non-competing with Contact. Authenticated routes, API routes, tenant-private pages, embeds, previews, and webhook routes remain non-indexable unless an explicit public route contract says otherwise.

## Audience ownership decisions

| Page | Accountable owner | Required reviewers | Primary audience |
|---|---|---|---|
| Home | Product Marketing | Product, Engineering, Design, SEO | Owner/operator |
| Features | Product Marketing | Product, Engineering, Design | Operator and evaluator |
| Why QUE | Product Marketing | Product, Engineering, Legal | Owner/operator and buyer |
| Solutions | Product Marketing | Product, UX, Engineering | Operators by context |
| Pricing | Product | Finance/Legal, Growth, Engineering | Buyer/procurement |
| Documentation | Documentation | Engineering, Security, Support | Technical evaluator/operator |
| Resources | Content | Product, Documentation, SEO | Problem-aware operator |
| Blog | Editorial | Product, Legal where needed, SEO | Broad discovery audience |
| Contact | Growth/Support | Security, Legal, Product | High-intent visitor |
| Legal | Legal | Product, Security, Support | Customer and buyer |
| Refund Policy | Legal/Support | Product, Finance | Buyer and customer |

Named individuals are intentionally not fabricated in this baseline. The accountable function must assign a named reviewer before the page enters implementation.

## Product-scope decisions

The current public program may describe booking-led operations, role-aware workspace behavior, branded public surfaces, supported calendar connectivity, notification workflows, self-hosted deployment guidance, observability, and security controls only with the status and conditions defined in the claim ledger. The following remain excluded from current-product copy: phone calling through the future qbx project, internal voice/chat/conference, guaranteed performance or business outcomes, customer logos or testimonials without permission, unapproved pricing, and compliance certifications without an authoritative certificate.

## Theme decision

The marketing program will use the Signal Atlas direction as the visual narrative: mineral night, electric signal blue, restrained violet, coral attention, and aqua live-state accents. The five official product themes remain a product-controlled registry decision. Until their exact names and supported behaviors are confirmed in the theme registry, content must refer to **“official QUE themes”** rather than inventing names or promising unrestricted visual customization.

## Deployment decision

The public documentation will present QUE as self-hostable when the documented Supabase, Redis, application, storage, mail, calendar, edge, and observability dependencies are provisioned. “Self-hostable” means the deployment can be operated on the documented infrastructure; it does not mean installation is zero-configuration, every provider is bundled, or operational responsibility transfers away from the deploying team.

## Phase 1 exit conditions

Phase 1 is ready to close when the page brief and link matrix files exist, the SEO contract is implemented or explicitly mapped to the current contract, the route aliases are recorded, every page has an accountable function and reviewer set, unsupported claims remain blocked, and the validation script passes. Legal and commercial pages may remain in a `review-required` state without blocking the information-architecture foundation, but they may not be published as approved copy.
