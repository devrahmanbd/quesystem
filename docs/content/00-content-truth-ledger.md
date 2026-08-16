# QUE Content Truth Ledger

**Phase:** 0 — Product truth, audience, information architecture, and SEO foundation
**Status:** Drafted from the current repository and existing source-of-truth contracts
**Owner:** Product + Engineering
**Last verified:** 2026-08-17
**Evidence rule:** Public copy may state a capability only when this ledger points to an implementation, test, documentation contract, or explicitly approved roadmap statement.

## Purpose

This ledger is the control surface for QUE’s marketing content program. It exists to prevent a polished public site from becoming more confident than the product behind it. QUE is a booking-led operating system for time-based teams, but the marketing site must distinguish what is implemented, what is implemented behind a controlled rollout, what is documented but not yet proven in the current environment, and what is only a future direction. That distinction is a product-quality requirement, not an editorial preference.

The content program requires eleven substantive public pages. Each page will eventually contain at least 4,000 meaningful words, but length is subordinate to truth, usefulness, evidence, and comprehension. The ledger therefore governs every product statement, comparison, metric, screenshot, workflow diagram, testimonial, pricing statement, legal statement, and call to action. A writer may make language clearer or more persuasive; a writer may not silently upgrade a capability, invent customer proof, imply a guarantee, or turn an internal aspiration into a public promise.

## Repository-grounded product identity

The current codebase presents QUE as a public-facing SaaS product with a marketing site and an authenticated operational application. The canonical brand contract names the product **QUE** and defines the tagline **“The operating system for time-based teams.”** The public narrative contract uses **“Start with QUE”** as the primary call to action and organizes the public story around outcomes rather than a disconnected list of modules. The current route inventory includes home, features, pricing, about, contact, security, blog, documentation, solutions, legal, and tenant-facing booking surfaces.

The current implementation also contains authenticated dashboards for operational work. Existing source-of-truth files describe an owner-oriented decision deck, staff workline, customer context, booking execution routes, calendar integrations, tenant isolation, observability, release evidence, and accessibility contracts. These documents are authoritative for architecture and interaction behavior, but a marketing page must still link to a public-safe evidence artifact before presenting an internal behavior as a product promise.

## Capability status vocabulary

| Status | Meaning | Public-copy rule |
|---|---|---|
| Verified | Implemented in the current repository and covered by a relevant unit, integration, E2E, contract, or release test. | May be stated directly, with a product-safe explanation and evidence reference. |
| Implemented, environment-dependent | Present in code but dependent on self-hosted Supabase, Redis, external calendar credentials, mail, storage, or another deployment configuration. | May be stated with the dependency and setup boundary made clear. Never imply universal availability. |
| Contracted | Defined by a source-of-truth contract and intended to remain stable, but not independently verified for the page being written. | Use careful language such as “QUE is designed to…” until implementation evidence is attached. |
| Staged | Exists behind an incomplete rollout, seed fixture, feature flag, or controlled route. | Do not use as a broad public claim. May appear in documentation or a clearly labeled preview. |
| Planned | Recorded in TODO.md, design documentation, or a future roadmap without current product evidence. | Never present as current functionality. Use future-looking language only when the page explicitly discusses the roadmap. |
| Prohibited | Unsupported, misleading, legally sensitive, privacy-sensitive, or contradicted by the repository. | Must not appear in public copy, visual assets, schema, metadata, or lead forms. |

## Verified or strongly evidenced capabilities

The following claims are supported by the current repository and its existing contracts. Before publication, the content owner must attach the exact file and test references to the page’s evidence manifest.

| Capability family | Current evidence | Status | Safe public framing |
|---|---|---|---|
| Booking-led public experience | Public route inventory includes tenant booking routes and public embed/API surfaces. | Verified, route-dependent | “Give customers a clear path to request or book time with your team.” Avoid claiming every booking rule is available in every deployment. |
| Operational dashboard | Authenticated dashboard routes cover dashboard, bookings, calendar, staff, services, leads, payments, branding, CMS, notifications, analytics, support, and security areas. | Verified, role- and data-dependent | “Bring the work of a time-based team into one operating surface.” Describe the relevant workflow rather than claiming every module is available to every role. |
| Role-aware access | Existing RLS, RBAC, persona-context, authenticated shell, and cross-tenant regression contracts are present. | Verified subject to configured Supabase policies | “Keep access aligned to the workspace and role.” Do not promise a particular compliance certification. |
| Tenant isolation | Security assessment and cross-tenant/RLS test artifacts exist; the architecture uses Supabase RLS and tenant-aware service logic. | Implemented, environment-dependent | “Tenant boundaries are enforced in the data layer and tested as release gates.” Do not claim absolute security or immunity from all attacks. |
| Calendar connectivity | iCal/CalDAV and Microsoft calendar integration code exists, with a centralized outbound URL policy added for SSRF defense. | Implemented, environment-dependent | “Connect supported calendar workflows where your deployment has the required credentials.” Name supported providers only after the relevant route and credential path are verified. |
| Email and notification workflows | Mail adapters and notification-related routes/modules exist. | Implemented, environment-dependent | “Coordinate reminders and operational notifications through configured channels.” Do not claim delivery guarantees without provider-level evidence. |
| Public CMS and site builder | Builder normalization, themes, CMS functions, tenant themes, branding routes, and public tenant pages exist. | Verified, route- and role-dependent | “Shape a branded booking presence without rebuilding the operational core.” Avoid saying “no-code” unless the exact editor experience is tested and documented. |
| Lead and newsletter capture | Public marketing lead and newsletter routes exist. | Implemented, environment-dependent | “Give interested visitors a clear, consent-aware way to start a conversation.” Do not imply leads are automatically qualified or converted. |
| SEO foundations | Public SEO utilities define canonical resolution, public and authenticated robots directives, title/description validation, and route metadata behavior. | Verified at contract level | “QUE is built with indexable public routes and governed metadata.” Avoid promising rankings or traffic. |
| Observability | Repository documentation describes self-hosted Grafana, Sentry, Prometheus, Loki, Promtail, and Alertmanager integration, including dashboards and a webhook sink test. | Implemented, deployment-dependent | “Operate QUE with self-hosted observability when the documented stack is provisioned.” Do not claim 24/7 managed monitoring. |
| Release quality gates | GitHub Actions security workflow and release/E2E documentation exist; flagship QA suite passed across documented breakpoints in the inherited session. | Verified for covered suites | “Security and smoke checks are treated as release gates.” Do not convert test coverage into a guarantee of zero defects. |
| Motion-aware public experience | The flagship landing page uses GSAP scene-based motion and has a dedicated visual/interaction suite. | Verified for the flagship route | “The public story uses motion to reveal product behavior.” All pages must still provide reduced-motion and non-animated comprehension paths. |

## Claims requiring evidence before publication

The following are not safe to assert merely because the architecture could support them: exact uptime, exact performance percentages, customer counts, revenue impact, booking conversion uplift, hours saved, “trusted by” logos, enterprise readiness, compliance certifications, data residency, encryption claims beyond the actual deployment, automatic phone calling, AI agents contacting customers, internal chat, internal conference calling, universal payment support, guaranteed reminders, or a specific refund outcome.

The calling and conference concepts are explicitly future-facing in the inherited product context. The external calling project at `https://qbx.qubickle.com/` is not part of the current Phase 0 implementation and must not appear as an active QUE capability. It may be referenced only in a future roadmap document after product and legal approval.

## Audience definition

QUE’s primary audience is an owner or operator of a service business whose revenue depends on the reliable coordination of people, availability, customer requests, and follow-through. This audience may describe the problem as missed bookings, scattered calendars, unclear ownership, slow follow-up, or a public booking experience that does not represent the quality of the business.

The secondary audience is the staff member who needs a fast, role-appropriate work surface. This person is less interested in platform language and more interested in what needs attention now, what changed, and how to complete the next action without searching through administrative screens.

The third audience is the customer or appointment attendee. This person is not a buyer of the dashboard, but their experience determines whether a QUE-powered business feels credible. Public copy should therefore explain clarity, confidence, availability, confirmation, and respectful handling of information without exposing private customer data or implying that every tenant has identical flows.

The fourth audience is a technical evaluator or implementation owner. This person needs to understand deployment boundaries, self-hosted dependencies, security controls, environment variables, observability, release gates, and integration assumptions. Technical credibility comes from precise boundaries and reproducible evidence, not from vague “enterprise-grade” language.

## Audience-to-page map

| Audience | Primary question | Pages that answer it | Proof required |
|---|---|---|---|
| Business owner/operator | Can QUE make time-based work easier to run? | Home, Why QUE, Solutions, Features | Product walkthrough, outcome explanation, supported workflow evidence. |
| Operations or office manager | How do daily bookings, staff, services, and exceptions move through the system? | Features, Documentation, Resources | Role-based flows, empty/loading/error behavior, task-oriented docs. |
| Growth or marketing lead | Can the public experience represent the brand and capture demand? | Home, Features, Solutions, Blog, Pricing | Branded public-route capture, content examples, lead-form consent flow. |
| Technical evaluator | Can we deploy, secure, observe, and maintain it ourselves? | Documentation, Security, Resources, Features | Architecture boundaries, self-hosted runbook references, test evidence. |
| Buyer or procurement reviewer | What does it cost, what is included, and what is not promised? | Pricing, Contact, Legal, Refund Policy | Approved commercial terms, legal review, versioned pricing source. |
| Appointment attendee | Can I understand the service and reach the correct time without confusion? | Tenant booking pages and public product explanation | Accessible booking path, responsive evidence, privacy-safe copy. |

## Message hierarchy

The first message should identify the operational problem: time-based teams lose momentum when availability, customer intent, staff ownership, and follow-through live in disconnected places. The second message should identify QUE’s category: a booking-led operating system that connects the public path to the internal work. The third message should show the mechanism: branded booking surfaces, operational views, role-aware access, supported integrations, and evidence-backed workflows. The fourth message should make the next step easy: start with QUE, explore the product, read the documentation, or contact the team according to the visitor’s readiness.

This hierarchy prevents the site from leading with decorative claims. Every page should answer, in order: **what problem is being reduced, who benefits, how the product works, what is actually included, what evidence supports the statement, and what the reader can do next.**

## Evidence policy for visuals and proof

Every screenshot, animation frame, diagram, product metric, logo, quote, and before/after comparison requires a manifest entry. The entry must identify the route, persona, viewport, environment, seed revision, capture date, exposure class, source file, privacy review, alt text, and human approver. Customer-identifying data and technical secrets must never enter public evidence. Seed fixtures must use obviously fake, redacted placeholders. A visual that cannot be traced to a safe source is not publishable, even if it looks convincing.

## Editorial approval gates

A page may move from draft to implementation only when product has confirmed the capability statements, engineering has confirmed the linked evidence, design has confirmed the visual treatment and responsive composition, SEO has confirmed the URL and metadata plan, and legal has reviewed pricing, refund, privacy, security, and guarantee language. A page may move from implementation to release only when the 4,000-word source document, evidence manifest, metadata, schema, accessibility review, contrast review, reduced-motion review, mobile review, security review, and stakeholder sign-off are attached.

## Open decisions for Phase 1

Phase 1 must confirm the canonical URL taxonomy, the final names of all five official themes, the supported calendar provider list, the exact pricing model and commercial terms, the self-hosted deployment responsibility boundary, whether any customer proof is publishable, and which public routes are intended to be indexable. Until those decisions are recorded, page copy should use neutral wording and avoid unverified specificity.

## Phase 0 exit criteria

Phase 0 is complete when this ledger is committed, the claim ledger and SEO baseline exist beside it, each of the eleven pages has an owner and evidence requirement, unsupported claims are explicitly blocked, the page taxonomy is approved for Phase 1, and the TODO checklist records the decision log and verification date. Phase 1 may then begin with evidence collection rather than bulk copy generation.

## Change log

| Date | Change | Decision owner |
|---|---|---|
| 2026-08-17 | Initial Phase 0 ledger created from the current repository, existing source-of-truth contracts, and inherited product constraints. | Product + Engineering |
