# QUE SEO and Information Architecture Baseline

**Phase:** 0 — Product truth, audience, information architecture, and SEO foundation
**Status:** Baseline for Phase 1 approval
**Canonical brand:** QUE
**Canonical site base:** Must resolve from the approved production `PUBLIC_SITE_URL`/`SITE_URL` configuration; never hard-code a preview host.

## Information architecture

The public site should be organized around a clear progression from understanding to evaluation to action. The top-level navigation should expose **Product**, **Solutions**, **Pricing**, **Resources**, and **Company**, while preserving a direct primary action for visitors ready to begin. Documentation and security should remain findable from the Resources or Product area rather than being hidden behind a generic footer.

The architecture is intentionally product-led. Home introduces the category and mechanism. Features explains the operating surfaces. Why QUE explains the decision logic and differentiation without unsupported superlatives. Solutions translates the system into supported operating contexts. Pricing clarifies commercial fit. Documentation and Resources support evaluation and adoption. Blog develops durable search demand and point-of-view authority. Contact gives qualified visitors a human path. Legal and Refund Policy provide trust and commercial clarity.

## Canonical page inventory

| ID | Page | Proposed canonical path | Search intent | Primary audience | Indexability | Owner |
|---|---|---|---|---|---|---|
| P-01 | Home | `/` | Category discovery and product evaluation | Owners, operators, technical evaluators | Index | Product Marketing |
| P-02 | Features | `/features` | Feature and workflow evaluation | Operators, buyers, evaluators | Index | Product Marketing + Product |
| P-03 | Why QUE | `/why-que` | Alternative and differentiation research | Owners, buyers | Index after route approval | Product Marketing |
| P-04 | Solutions | `/solutions` | Use-case and industry problem research | Operators by context | Index | Product Marketing + UX |
| P-05 | Pricing | `/pricing` | Commercial evaluation | Buyers, procurement | Index if terms are approved | Product + Legal |
| P-06 | Documentation | `/docs` | Product, deployment, and integration research | Technical evaluators, operators | Index selected public docs | Documentation |
| P-07 | Resources | `/resources` | Practical education and templates | Operators, marketers, evaluators | Index | Content + Product |
| P-08 | Blog | `/blog` | Informational and point-of-view discovery | Broad problem-aware audience | Index | Editorial |
| P-09 | Contact | `/contact` | High-intent conversation | Qualified buyers and partners | Index or limited index after consent review | Growth + Support |
| P-10 | Legal | `/legal` | Policy and trust verification | Buyers, customers, legal reviewers | Index | Legal |
| P-11 | Refund Policy | `/legal/refunds` or approved equivalent | Commercial risk and eligibility research | Buyers and customers | Index | Legal + Support |

The repository currently includes route implementations for `/`, `/features`, `/pricing`, `/about`, `/contact`, `/security`, `/blog`, `/docs`, `/solutions/:slug`, and `/legal/:slug`. Phase 1 must decide whether `/about` and `/security` remain standalone canonical pages, become supporting pages, or are folded into the eleven-page program. It must also choose the final canonical path for Why QUE and Refund Policy instead of allowing route naming to drift between content files and application routes.

## Metadata baseline

Public metadata must use the existing SEO contract. Titles should be specific, brand-aware, and within the contract’s validation limits. Descriptions should explain a concrete product outcome rather than repeat a slogan. Each indexable route must have one canonical URL, an appropriate robots directive, an Open Graph image, and structured data only when the visible page content supports it.

| Page | Draft title pattern | Description purpose | Schema candidates |
|---|---|---|---|
| Home | `QUE — The operating system for time-based teams` | Explain the booking-led operating model and next action. | Organization, WebSite, SoftwareApplication only after product details are approved. |
| Features | `QUE features — Run bookings and time-based work in one system` | Describe the supported operating surfaces and boundaries. | SoftwareApplication, ItemList where visible. |
| Why QUE | `Why QUE — A clearer operating system for time-based teams` | Explain the product reasoning and alternative to scattered tools. | FAQPage only for visible FAQs; no unsupported comparison schema. |
| Solutions | `QUE solutions — Booking operations for time-based teams` | Tie supported workflows to audience contexts. | CollectionPage, BreadcrumbList. |
| Pricing | `QUE pricing — Plans and commercial clarity` | State approved plans and commercial terms. | Product/Offer only after legal approval. |
| Documentation | `QUE documentation — Deploy, configure, and operate QUE` | Help technical and operational evaluators find accurate guidance. | TechArticle, BreadcrumbList. |
| Resources | `QUE resources — Practical guides for booking operations` | Offer useful education connected to real product behavior. | CollectionPage, Article where applicable. |
| Blog | `QUE blog — Ideas for better booking operations` | Build durable editorial discovery with author and update signals. | Blog, BlogPosting. |
| Contact | `Contact QUE — Talk about your booking operation` | Set response expectations and capture consent safely. | ContactPage. |
| Legal | `QUE legal — Policies and terms` | Provide approved policy navigation and version dates. | WebPage, BreadcrumbList. |
| Refund Policy | `QUE refund policy — Eligibility and process` | Explain approved refund terms without ambiguity. | WebPage; no FAQ schema unless visible FAQ content exists. |

## Internal linking rules

Every page must link to at least one next-step page and one trust or evidence page. Home should link to Features, Solutions, Pricing, Documentation, and Contact. Features should link to Documentation and relevant Solutions. Pricing should link to Contact, Legal, and Refund Policy. Blog and Resources should link to product pages only where the article genuinely supports the claim. Legal pages should link back to Contact and the relevant commercial page without using manipulative anchor text.

Anchor text should describe the destination, such as **“Explore the booking workflow”**, **“Read the deployment guide”**, or **“Review refund eligibility.”** Avoid repeating an exact commercial phrase across every page. Orphan pages are not acceptable: every indexable page must be reachable from the primary navigation, a contextual link, an XML sitemap, or a documented secondary navigation.

## Indexation controls

Authenticated routes, tenant-private content, operational APIs, webhook endpoints, preview routes, and private customer information must remain non-indexable. Public tenant pages require their own tenant-level canonical and robots decisions; the marketing site must not accidentally expose tenant content as a substitute for product documentation. The sitemap must be generated from approved canonical routes and must exclude redirects, blocked paths, duplicate legal routes, and incomplete drafts.

## Measurement baseline

Phase 0 records the measurement questions but does not invent traffic or conversion numbers. Before Phase 1 implementation, the team should capture a privacy-safe baseline for organic landing sessions, branded search impressions, page engagement, CTA starts, contact submissions, documentation entry, and qualified lead completion. Metrics must be aggregated, consent-aware, and free of email, phone, customer names, booking notes, or secret values. Any target must identify its period, population, event definition, and owner.

## Phase 0 SEO acceptance criteria

The baseline is accepted when canonical paths are approved, route aliases and redirects are mapped, indexability is decided for each public destination, metadata ownership is assigned, schema candidates are constrained to visible content, internal links have a starting matrix, and the existing SEO contract remains the implementation authority. Phase 1 may then write page briefs without creating competing URL or metadata systems.

## Change log

| Date | Change | Owner |
|---|---|---|
| 2026-08-17 | Initial public-page IA, canonical URL, intent, metadata, and indexation baseline created. | SEO + Product Marketing |
