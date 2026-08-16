# Phase 11 — Technical SEO, structured data, content operations, analytics, performance, and lead infrastructure

## Purpose

Phase 11 turns the content program into an operable system. It does not claim that publishing metadata, analytics, or performance budgets alone improve search rankings or conversion. It creates governed inputs, validation, and review paths so every public page can be published with a canonical URL, truthful metadata, appropriate structured data, consent-safe measurement, accessible interaction, and a measurable next step.

## Canonical route inventory

The eleven public content destinations are `/`, `/features`, `/why-que`, `/solutions`, `/pricing`, `/docs`, `/resources`, `/blog`, `/contact`, `/legal`, and `/legal/refunds`. Supporting `/about`, `/security`, `/support`, and `/status` pages may be discoverable where useful. Authenticated, tenant, API, preview, and operational routes remain excluded from public indexing unless an explicit review changes the policy.

Each indexed page needs a stable canonical URL, unique title, useful description, one H1, meaningful headings, an owner, a review date, a source document, and a decision about whether it should be indexable. Canonical URLs must be generated from the approved public site base rather than browser input. Preview, query, authenticated, and error variants must not become accidental canonical pages.

## Structured-data governance

Schema is evidence about a page, not decoration. Organization, WebSite, WebPage, Article, FAQPage, BreadcrumbList, and SoftwareApplication candidates are allowed only when the visible page supports the fields. A page must not emit Review, AggregateRating, Product, Offer, Event, or Person claims that the content and evidence ledger cannot substantiate. FAQ schema must represent visible questions and answers; it must not be used to hide sales copy.

## Content operations

Every page and article carries a content ID, owner, source file, audience, canonical path, status, effective date, last reviewed date, next review date, evidence references, accessibility status, legal status where applicable, and change summary. Draft, review-required, approved, published, superseded, archived, and withdrawn are distinct states. A content build fails when a required owner, source, date, or review state is missing.

## Consent-safe analytics

Necessary operation is separate from analytics and marketing measurement. The existing analytics layer is consent-gated. Event names may describe a page view, CTA impression, CTA activation, form start, form validation error, form submit attempt, form success, form failure, or document discovery. Event properties must not include form body, email address, phone number, account identifiers, payment information, secrets, or private customer data. When consent is absent, optional events are dropped or held only according to the approved implementation contract.

## Performance and accessibility budgets

Phase 11 uses budgets as release gates rather than promises. Public pages must avoid unnecessary first-viewport preload, defer optional analytics, preserve static content in the DOM, lazy-load below-fold media, provide width/height or aspect-ratio reservation, and test reduced-motion equivalence. A future measurement run should record LCP, CLS, INP, total transferred bytes, JavaScript bytes, image bytes, long tasks, and accessibility violations for representative mobile and desktop routes. A budget breach creates a review item; it is not hidden by disabling the measurement.

## Lead infrastructure

Lead infrastructure is a state machine: idle, editing, validating, submitting, success, rate-limited, unavailable, provider-failure, and consent-blocked. Every transition must be observable without recording sensitive input. The server remains authoritative for validation, rate limiting, origin and CSRF controls, duplicate-submission handling, structured error codes, and safe logging. The browser must not claim success until the server acknowledges durable acceptance.

## Release gate

Before Phase 12, owners must connect the contract to route-level head generation, structured-data rendering, the sitemap and robots output, content metadata, consent events, lead endpoints, performance measurement, accessibility automation, and visual smoke tests. Any missing implementation remains an explicit gap rather than being represented as complete.
