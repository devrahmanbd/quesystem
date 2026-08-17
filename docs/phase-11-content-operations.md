# Phase 11 — Content Operations, Analytics, and Observability

**Document owner:** QUE Product Marketing and Platform Engineering  
**Status:** Review-required  
**Effective date:** 2026-08-17  
**Next review:** 2026-11-17  
**Change-log ID:** `phase-11-foundations-2026-08-17`

## Purpose and operating boundary

This document defines how QUE keeps the public experience discoverable, measurable, and operationally safe. It is an implementation and governance record, not a promise of ranking, conversion, availability, or customer outcomes. Search metadata, analytics, and observability must remain subordinate to truthful product communication and privacy-respecting operations.

The public route inventory is maintained in `src/lib/phase-11-foundations.ts` and `src/lib/public-seo.ts`. A route may be published only when it has an owner, a content identifier, a review date, canonical metadata, an intentional indexability decision, and the structured-data types appropriate to its page type. The sitemap and RSS handlers consume the same canonical route inventory and must fail visibly in tests when a required page is missing.

## Content refresh cadence

Marketing copy, documentation, resources, editorial articles, legal surfaces, metadata, structured data, and operational claims follow different review rhythms. The cadence is intentionally conservative: a shorter review interval is required when a page describes a changing integration, security boundary, price, legal term, or operational behavior.

| Surface                            |   Default review cadence | Required owner                    | Triggered review events                                       |
| ---------------------------------- | -----------------------: | --------------------------------- | ------------------------------------------------------------- |
| Home, Features, Why QUE, Solutions |                  90 days | Product Marketing                 | Material product change, claim challenge, positioning change  |
| Pricing and Contact                |                  30 days | Revenue Operations and Finance    | Plan change, tax treatment change, lead-routing change        |
| Documentation and Resources        |                  60 days | Product and Developer Experience  | API change, migration change, self-hosting change             |
| Blog and editorial articles        |                  90 days | Editorial owner                   | Source correction, product change, disputed evidence          |
| Privacy, Terms, Refund, Security   | 90 days or legal trigger | Business owner and legal reviewer | Provider change, jurisdiction change, incident, policy change |
| SEO metadata, sitemap, RSS         |                  30 days | Growth Engineering                | Route addition/removal, canonical change, crawl issue         |
| Analytics and dashboards           |                  30 days | Platform Engineering              | Event schema change, privacy review, alert drift              |

Each update records the previous value, the new value, the reason, the approving owner, and the deployment commit. Superseded material remains traceable in version control but is not linked as current guidance.

## Anonymous analytics event contract

QUE records only bounded, allowlisted events that help the team understand whether public pages are discoverable and usable. The event endpoint accepts a strict schema, rejects oversized or malformed payloads, applies origin and rate-limit controls, and does not accept arbitrary properties. Session identifiers are opaque, non-semantic identifiers. No event may contain an email address, phone number, message body, token, secret, password, payment detail, account identifier, tenant identifier, customer identifier, IP address, or unbounded free text.

| Event                                  | Meaning                                               | Permitted context                                      |
| -------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ |
| `page_view`                            | A public route was rendered                           | Route path and bounded campaign fields                 |
| `cta_impression` / `cta_view`          | A visible CTA entered the viewport                    | Route and stable CTA category                          |
| `cta_activation` / `cta_click`         | A visitor activated a CTA                             | Route and stable CTA category                          |
| `document_discovery`                   | A visitor used documentation or resource discovery    | Route and bounded search category, never the raw query |
| `form_start`                           | A lead form received its first meaningful interaction | Route and form category                                |
| `form_validation_error` / `form_error` | Client-side validation or delivery error occurred     | Route and stable error class, never field value        |
| `form_submit_attempt` / `form_submit`  | A lead submission was attempted                       | Route and form category                                |
| `form_success`                         | The lead boundary accepted the request                | Route and stable lead category                         |
| `form_failure`                         | The provider or delivery boundary failed              | Route and stable failure class                         |

Events are not used to infer sensitive attributes or to build tenant profiles. Analytics writes are best-effort only after the page’s meaningful content has rendered. If the limiter store is unavailable, the endpoint fails closed and the public page remains usable without analytics.

## Redaction and logging standard

Operational logs may include a correlation identifier, route, event class, status code, bounded duration, limiter decision, and provider outcome. Logs must redact email addresses, telephone numbers, authorization material, cookies, request bodies, message content, search text, and identifiers that could reconstruct a person or tenant. Error messages are classified into stable operational codes before logging. Raw exception messages from external providers are never returned to the browser and are not copied into public telemetry.

Sentry events follow the same rule. The SDK must receive route and release context, not form payloads. Prometheus labels remain low-cardinality: route family, status class, event class, and dependency name. Loki and Promtail pipelines must preserve structured fields while applying the same redaction policy at collection boundaries.

## Dashboard ownership

Grafana dashboards are divided into three views. The **Public funnel** view covers page views, CTA activations, documentation discovery, form starts, validation failures, accepted submissions, rate limits, and provider failures. The **Public reliability** view covers latency, 4xx/5xx rates, sitemap/RSS responses, tracking rejection classes, and dependency failures. The **Content operations** view covers pages due for review, articles without related links, missing metadata contracts, broken internal-link checks, and unpublished or superseded content.

Alert thresholds are reviewed monthly. A high-volume validation failure may indicate copy or form friction rather than an infrastructure incident; a rate-limit spike may indicate abuse; a sitemap validation failure is a release blocker; and any security or privacy escalation follows the incident runbook rather than being treated as a marketing metric.

## Change log

| Date       | Commit                  | Change                                                                                                | Owner                | Review result                   |
| ---------- | ----------------------- | ----------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------- |
| 2026-08-17 | Phase 11 working change | Reconciled public route inventory, sitemap discovery, structured-data builders, and event vocabulary. | Platform Engineering | Pending release-gate validation |

## Release checklist

Before release, CI must run the Phase 11 unit contract, route-tree generation check, TypeScript, targeted lint, production build, sitemap route test, RSS route test, analytics schema test, and `git diff --check`. A failed contract is a release failure, not a warning. Production verification must record the deployed commit, route, viewport, and timestamp before any screenshot or crawl result is described as live evidence.
