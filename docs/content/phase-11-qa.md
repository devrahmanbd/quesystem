# Phase 11 QA — Technical SEO, structured data, content operations, analytics, performance, and lead infrastructure

## Acceptance result

Phase 11 passes its focused technical-foundation gate. The package establishes a governed public route inventory of eleven indexable destinations, typed metadata requirements, schema allowlists, content lifecycle states, consent-safe event names, lead-state vocabulary, and performance budget constants.

## Implemented contract

`src/lib/phase-11-foundations.ts` defines the eleven public routes, allowed schema candidates, forbidden unsupported review/rating/offer/event schema, consent-safe analytics events, lead lifecycle states, content lifecycle states, performance budgets, metadata validation, schema validation, and sensitive-property rejection.

The metadata contract requires a known public route, bounded title and description, absolute canonical URL, owner, content ID, review dates, and an approved lifecycle state. The analytics helper rejects event properties containing email, phone, message, token, secret, password, payment, account, tenant, customer, or IP-like keys. Lead state validation includes provider failure, rate limiting, unavailable, consent blocked, and success rather than treating every request as a generic success.

`docs/content/phase-11-technical-foundations.md` documents how the contract must connect to route-level head generation, structured data, sitemap and robots output, publishing workflow, consent gating, performance measurement, accessibility automation, and lead endpoints before Phase 12 release QA.

## Automated validation

`tests/unit/phase-11-foundations.test.ts` passes **3/3 tests**. It verifies the eleven-route inventory, review-required lifecycle, form-success and provider-failure states, truthful metadata, rejection of unsupported schema claims, sensitive analytics-property rejection, and optional-analytics deferral.

TypeScript, ESLint, Prettier, and `git diff --check` pass for the Phase 11 changes.

## Existing warnings

The repository continues to emit pre-existing Vite configuration warnings, authenticated route files that do not export a route, and invalid generated parameter names such as `slug.svg` and `slug.xml`. These warnings are documented and remain outside the Phase 11 contract implementation.

## Remaining integration work before release

The typed foundation still needs to be connected to every live route head, rendered JSON-LD, sitemap and robots handlers, content metadata sources, the consent manager, the production lead endpoint, server-side rate limiting and duplicate handling, self-hosted analytics storage, real Web Vitals collection, and Playwright accessibility/performance gates. Phase 11 does not represent those integrations as complete merely because the contract exists.

## Handoff

Phase 12 must run the integrated release gate across content, visual evidence, accessibility, performance, security, legal review, lead-state behavior, and route-level SEO output. It should fail closed when required approval, provenance, metadata, consent, or monitoring information is absent.
