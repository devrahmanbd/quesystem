# Tenant isolation is an operating practice, not a slogan

## Editorial contract

This technical pillar is for security reviewers, platform engineers, implementation leads, and owners responsible for protecting tenant boundaries. It explains authorization, data ownership, logging, recovery, and test evidence as practices. It does not claim certification, perfect security, or universal compliance. The article was authored by QUE Product Editorial, reviewed by QUE Engineering and Security, and last reviewed on 17 August 2026.

Operational trust is built when a team can explain who may see or change a record, how the tenant is bound to a request, what is logged, what is redacted, how a failure is contained, and how the team proves recovery. The interface can make those boundaries legible, but it cannot substitute for server-side authorization and testable controls.

### Start with the decision

Use `/security` for the public posture, `/docs` for implementation guidance, `/resources` for review artifacts, and `/contact` for questions that depend on the deployment.

# QUE Complete Codebase Weakness Review

**Assessment type:** Authorized, defensive, non-destructive source and test review  
**Repository:** `devrahmanbd/quesystem2`  
**Assessment date:** 2026-08-17  
**Scope:** Application source, server routes, Supabase access patterns, public ingestion endpoints, authentication and authorization boundaries, SSRF and outbound integrations, webhook and cron handlers, CMS rendering, CI/CD, deployment configuration, dependency metadata, tests, observability, privacy, accessibility, performance, and release evidence.

> This review identifies weaknesses and control gaps from source evidence and available local tests. It does not claim that a weakness is exploitable in a live self-hosted deployment unless the relevant runtime configuration and reproduction evidence were available. Findings are classified as **Verified**, **Strong suspicion**, or **Unverified live gap**.

## Executive conclusion

QUE has several meaningful defensive controls already in place, including a centralized outbound URL policy, bounded response reads, explicit redirect rejection, typed content contracts, focused security tests, CI security workflow definitions, and a fail-closed Phase 12 release gate. The repository also contains a substantial amount of security and operational documentation.

The codebase is nevertheless **not ready for an unrestricted production launch** based on the source review. The highest-risk weaknesses are concentrated at public, anonymous ingestion and integration boundaries rather than in the marketing content layer. The most urgent issues are: a fail-open anonymous analytics endpoint with wildcard CORS and arbitrary event properties; a configurable CSRF bypass that can be enabled globally; use of publishable Supabase clients for server-side public writes where database policy becomes the primary authorization barrier; public handler hardening that depends on deployment configuration; outbound webhook delivery and retry safety requiring stronger destination, authentication, replay, and idempotency controls; SCIM and cron surfaces requiring explicit tenant, scope, and secret-rotation evidence; and incomplete live verification of RLS, RBAC, cross-tenant isolation, headers, rate limiting, error redaction, and observability.

The previous local security sweep found no known dependency advisories in the audited lockfile inventory, but dependency cleanliness does not offset application-level authorization and abuse-control risk. The existing security E2E and release-smoke suites also showed significant environment or integration failures, so a green unit suite must not be treated as launch evidence.

## Severity and confidence model

| Rating | Meaning |
|---|---|
| Critical | Practical path to broad compromise, arbitrary code execution, credential compromise, or cross-tenant disclosure. No Critical finding is asserted without live or deterministic exploit evidence. |
| High | Material unauthorized access, cross-tenant exposure, sensitive-data disclosure, persistent abuse, or operational compromise likely under realistic deployment conditions. |
| Medium | A meaningful security, privacy, reliability, or abuse weakness with bounded or configuration-dependent impact. |
| Low | Defense-in-depth, maintainability, observability, or hardening gap that should be addressed but is unlikely to independently compromise the system. |
| Verified | Directly supported by inspected source or a deterministic local test. |
| Strong suspicion | Source pattern is materially risky, but impact depends on database policies, deployment headers, provider behavior, or uninspected call sites. |
| Unverified live gap | The repository requires a real environment, credentials, or deployed response to confirm the control. |

## Prioritized findings

### F-01 — Anonymous analytics accepts arbitrary properties and stores high-cardinality client data

**Severity:** Medium, potentially High for privacy and abuse depending on retention and database policy  
**Confidence:** Verified  
**Affected file:** `src/routes/api/public/track.ts:8-18, 32-100`

The public tracking endpoint accepts `props: z.record(z.string(), z.unknown()).optional()` and inserts the caller-controlled object directly into `analytics_events.props`. The endpoint also stores session identifiers, paths, referrers, UTM data, country inferred from proxy headers, user-agent data, and caller-provided tenant slug. There is no server-side allowlist of event names or property keys in this handler. A client can therefore submit unexpected fields, excessive nesting, misleading event types, identifiers, or data that downstream dashboards and logs were not designed to process.

**Impact:** Privacy expansion, analytics poisoning, storage abuse, high-cardinality cost, possible sensitive-data retention, and misleading operational or marketing decisions. If downstream consumers trust `props`, an attacker can inject fields that appear authoritative.

**Remediation:** Define a closed event registry with per-event schemas. Reject unknown event types and unknown properties. Enforce maximum serialized JSON bytes, maximum nesting depth, maximum array length, and maximum key count. Drop or hash identifiers at the edge. Add a database retention policy and a privacy review for every new event. Never rely only on client-side consent or a client-supplied `session_id`.

### F-02 — Anonymous analytics is explicitly fail-open when the rate limiter is unavailable

**Severity:** High for abuse and availability  
**Confidence:** Verified  
**Affected file:** `src/routes/api/public/track.ts:39-50`

The endpoint calls `rateLimit` with `failureMode: "open"`. If Redis or the limiter backend is unavailable, the route can continue accepting unauthenticated traffic. When the limiter denies a request, the route returns `204`, which hides enforcement from the caller and makes operational diagnosis difficult.

**Impact:** A Redis outage or limiter failure removes a primary abuse control exactly when the endpoint may be under attack. Attackers can amplify writes, exhaust database/storage capacity, poison analytics, and increase egress or CPU consumption.

**Remediation:** Use `failureMode: "closed"` for anonymous ingestion, or use a bounded local emergency limiter with an explicit circuit-breaker. Return `429` with `Retry-After` when enforcement rejects a request. Emit an internal metric for limiter failures and separate it from ordinary denials. Add load tests for Redis unavailable, Redis latency, and multi-instance behavior.

### F-03 — Wildcard CORS and an explicit CSRF bypass are combined on analytics ingestion

**Severity:** High for abuse and privacy boundary  
**Confidence:** Verified  
**Affected files:** `src/routes/api/public/track.ts:23-37, 91-99`; `src/lib/csrf.server.ts:40-62`

The tracking route returns `Access-Control-Allow-Origin: *` and calls `checkOrigin(request, { allowAny: true })`. The shared guard also accepts `CSRF_ALLOW_ANY=1` as a global bypass. The design may be intentional for cross-origin embedded telemetry, but it makes the boundary permissive by default and allows a deployment flag to disable origin enforcement globally.

**Impact:** Any origin can generate telemetry; arbitrary websites can consume the endpoint as a write primitive; a mistaken global environment value can weaken unrelated routes if they rely on the same helper. The endpoint does not authenticate the caller or bind the event to a verifiable tenant context.

**Remediation:** Isolate embed telemetry from authenticated or state-changing public routes. Use a route-specific signed embed token or short-lived tenant-scoped token, validate the `Origin` against the published tenant origin when available, and never let `CSRF_ALLOW_ANY` bypass routes globally. Make `allowAny` unavailable in production builds or require an explicit route capability with an audit log. Return a narrowly scoped CORS header rather than wildcard when possible.

### F-04 — Server-side public writes rely on publishable Supabase keys and database policy correctness

**Severity:** High if RLS is incomplete; Strong suspicion pending live policy verification  
**Affected files:** `src/routes/api/public/track.ts:54-90`; `src/routes/api/public/marketing.lead.ts`; `src/routes/api/public/newsletter.subscribe.ts`

Public lead, newsletter, and analytics handlers create Supabase clients with the publishable key and write caller-controlled data. This can be safe only when RLS policies, insert constraints, triggers, and column permissions are correct and tested against anonymous and authenticated roles. The source review cannot establish that the deployed self-hosted Supabase policies are identical to the repository migrations or that every table has restrictive policies.

**Impact:** Missing or permissive policies could permit cross-tenant writes, reads, impersonated tenant IDs, data exfiltration, or schema abuse. The public handler becomes a thin policy wrapper without an independent server authorization boundary.

**Remediation:** Prefer a server-only privileged write path that validates and normalizes data, explicitly sets tenant ownership, and never accepts tenant IDs from the client without server resolution. If publishable-key writes remain, add migration-level policy tests for `anon`, authenticated users, staff, and cross-tenant identities; enforce database constraints; and run the tests against the actual self-hosted Supabase instance on every release.

### F-05 — Caller-supplied analytics tenant slug is only weakly bound to the stored event

**Severity:** Medium, potentially High for tenant analytics integrity  
**Confidence:** Verified source behavior; impact depends on RLS and reporting queries  
**Affected file:** `src/routes/api/public/track.ts:64-87`

The route resolves an optional public slug to a company ID, but an attacker can omit the slug, submit another published slug, rotate slugs, or create arbitrary events for a target tenant. There is no proof that the request originated from that tenant’s published page, and there is no signed embed context.

**Impact:** Cross-tenant analytics poisoning, false attribution, event injection into another company’s dashboards, and privacy contamination.

**Remediation:** Issue a signed, short-lived tenant context from the rendered booking page or embed loader. Bind event ingestion to that context and enforce allowed paths/origins. Treat missing or invalid context as unowned aggregate telemetry, not as a tenant event. Add cross-tenant negative tests at both route and database layers.

### F-06 — Public analytics returns parser and database error messages to callers

**Severity:** Medium  
**Confidence:** Verified  
**Affected file:** `src/routes/api/public/track.ts:95-99`

The catch block serializes `(e as Error).message` into the response. Zod parser details, database messages, and provider errors can reveal schema names, column names, constraints, operational state, or internal implementation details.

**Impact:** Information disclosure and improved attacker reconnaissance. Large or structured validation errors can also create response amplification.

**Remediation:** Return a stable public error code and generic message. Log the detailed error server-side with a correlation ID and redacted request metadata. Cap error response size. Add tests asserting that database and schema details never appear in public responses.

### F-07 — CSRF guard has a global fail-open configuration escape hatch

**Severity:** High if enabled in production  
**Confidence:** Verified configuration behavior; environment use requires deployment confirmation  
**Affected file:** `src/lib/csrf.server.ts:40-62`

`checkOrigin` accepts all origins when `opts.allowAny` is true or `CSRF_ALLOW_ANY=1`. A single environment variable can turn off origin checks for every route using the helper. The helper also accepts missing Origin for routes that opt into `allowNoOrigin`, placing the burden entirely on route-specific signatures or secrets.

**Impact:** Misconfiguration can enable cross-origin state-changing requests. A future route may accidentally call `allowAny` without appreciating the global override.

**Remediation:** Remove the global bypass from production code. Use a capability enum such as `publicEmbedTelemetry`, `signedWebhook`, or `sameOriginMutation`, and reject invalid capability combinations at compile time. Require explicit environment validation at startup and fail startup when a bypass is set in production. Add configuration tests and an operational alert when any bypass is active.

### F-08 — Error and audit messages may contain more operational detail than the public boundary requires

**Severity:** Medium  
**Confidence:** Strong suspicion across multiple handlers  
**Affected surfaces:** Public API handlers, webhook delivery, CMS, health/metrics routes

The repository has generic error helpers in some areas but not a uniformly enforced error taxonomy. The tracking handler is a confirmed example. Other handlers must be checked for direct serialization of thrown messages, Supabase errors, fetch errors, or validation details.

**Impact:** Schema, provider, tenant, or infrastructure disclosure; inconsistent incident correlation; inability to distinguish safe public errors from internal diagnostics.

**Remediation:** Establish a single `publicApiError` serializer that accepts an internal error, emits a stable code, attaches a request ID, and logs structured redacted details. Add a lint rule or static test rejecting `error.message` in response bodies.

### F-09 — Public lead capture stores caller-controlled metadata and PII in a public-write flow

**Severity:** High for privacy and data integrity if policies are permissive  
**Confidence:** Strong suspicion based on inspected handler summary  
**Affected file:** `src/routes/api/public/marketing.lead.ts`

The endpoint validates email, name, source, page, UTM/referrer, consent, and arbitrary `metadata`, then inserts email, optional name, client IP, user-agent, attribution data, and metadata through a publishable-key Supabase client. The metadata field is an extensibility boundary without a demonstrated allowlist or byte/depth limit.

**Impact:** PII overcollection, sensitive information submission, storage abuse, analytics/CRM poisoning, and possible cross-tenant or cross-campaign contamination if policy or downstream ownership is incorrect.

**Remediation:** Replace arbitrary metadata with a named, bounded schema. Minimize IP and user-agent retention, document lawful purpose and retention, and separate operational response consent from marketing consent. Use a server-only write path with explicit source normalization and honeypot/bot controls. Add duplicate, replay, and cross-tenant tests.

### F-10 — Outbound webhook delivery requires stronger destination and replay controls

**Severity:** High depending on configuration and destination registration  
**Confidence:** Strong suspicion from source review  
**Affected file:** `src/lib/webhooks.server.ts`

Outbound webhooks are a high-impact egress boundary. The repository has a centralized URL policy for calendar/healthcheck purposes, but webhook delivery must be separately verified for destination allowlisting, DNS rebinding resistance, redirect rejection, private-address blocking, timeout, body-size limits, authentication, secret rotation, retry caps, and idempotency. The review identified this helper as a high-risk path but did not establish complete parity with the calendar policy.

**Impact:** SSRF into internal services, credential leakage through headers, replayed business events, retry storms, data exfiltration to attacker-controlled destinations, or tenant-to-tenant event leakage.

**Remediation:** Reuse a purpose-specific outbound policy for every webhook attempt, resolve and validate all addresses immediately before connect, disable redirects, cap response bytes, use per-destination secrets with rotation, include timestamp plus nonce/signature, enforce bounded exponential backoff, persist an idempotency key, and require destination ownership/verification before activation. Add canary tests for private IP, DNS rebinding, redirects, oversized response, timeout, duplicate delivery, and tenant mismatch.

### F-11 — SCIM global-token and tenant-assignment boundaries require deterministic proof

**Severity:** High if a token can provision outside its intended tenant  
**Confidence:** Strong suspicion  
**Affected file:** `src/lib/scim-admin.server.ts`

SCIM provisioning and deprovisioning are privileged identity operations. The reviewed surface includes global-token scope, tenant assignment, role defaults, partial writes, and deprovisioning safety as explicit risk areas. A global token or weak tenant binding can create users in the wrong company, assign excessive roles, or leave active accounts after deprovisioning failure.

**Impact:** Cross-tenant access, unauthorized account creation, privilege escalation, and persistent access after offboarding.

**Remediation:** Bind every SCIM credential to exactly one tenant and explicit scopes. Reject tenant IDs from request bodies when they disagree with the token context. Use transactional upsert/deprovision workflows, idempotency keys, immutable audit records, role allowlists, and a quarantine state for partial failures. Require reauthentication or approval for role changes and test deprovisioning under partial database/provider failure.

### F-12 — Cron and workflow endpoints require proof of strong authentication, replay protection, and least privilege

**Severity:** High if reachable without a correctly configured secret  
**Confidence:** Unverified live gap; route review identified the surface as high risk  
**Affected surfaces:** Public cron/workflow handlers and deployment configuration

Scheduled handlers are attractive targets because they can trigger reminders, retries, cleanup, synchronization, or outbound work. The codebase review identified cron authorization as a high-risk surface. Readiness depends on whether every handler requires a strong secret or signed request, whether secrets are rotated, whether requests expire, and whether the triggered operation is idempotent and tenant-scoped.

**Remediation:** Require a dedicated per-job credential or mTLS/private network path, constant-time secret comparison, timestamp/nonce replay defense, job-specific scopes, idempotency, concurrency locks, bounded work, and audit events. Fail closed when configuration is missing. Never use a shared global secret for unrelated jobs.

### F-13 — Health and metrics exposure may disclose topology or operational state

**Severity:** Medium  
**Confidence:** Unverified live gap  
**Affected surfaces:** Public health and metrics routes

Health and metrics endpoints were identified in the public-handler review. These routes must be checked for authentication, network restriction, content detail, label cardinality, tenant identifiers, dependency names, build metadata, and error propagation. A liveness endpoint may be public; dependency health, metrics, traces, and configuration should not be.

**Remediation:** Separate public liveness from private readiness and metrics. Require network policy or authentication for Prometheus, Loki, diagnostics, and dependency details. Redact tenant names, URLs, tokens, and database errors. Add response snapshot tests and deployment firewall checks.

### F-14 — CMS HTML rendering is an XSS-sensitive sink even when sanitization exists

**Severity:** High if sanitizer configuration or context is incomplete  
**Confidence:** Strong suspicion requiring renderer and browser proof  
**Affected files:** `src/lib/markdown.ts`, `src/lib/cms.functions.ts`

The application renders CMS-authored content and has already changed sanitizer implementation to `sanitize-html`. This is a positive control, but rendered HTML remains a high-risk sink. The assessment must confirm allowed tags/attributes, URL protocol filtering, style removal, SVG/MathML behavior, iframe policy, post-sanitization transformations, SSR/client parity, and whether sanitized HTML is ever inserted into non-HTML contexts.

**Remediation:** Use a single audited sanitizer configuration, reject unsafe protocols and all event-handler attributes, disallow SVG/MathML unless required, remove style and form attributes, sanitize on write and render, add malicious fixture tests, and run browser XSS tests for attributes, URLs, SVG, malformed markup, and hydration differences.

### F-15 — Public embed loader has an unbounded or weakly governed cross-origin integration surface

**Severity:** Medium  
**Confidence:** Verified design surface; exploit impact depends on browser policy and booking route behavior  
**Affected file:** `src/routes/api/public/embed.$.ts:200-326`

The embed route emits executable JavaScript to arbitrary customer origins, accepts configurable color and label values, forwards UTM/referrer information into an iframe, and allows payment in the iframe. Slug validation and published-company lookup are positive controls, but the generated script is a cross-origin trust boundary. It should not be treated as a generic tenant-controlled script host without strict cache, CSP, origin, and parameter controls.

**Impact:** Customer-site supply-chain exposure, misleading UI, privacy leakage through forwarded referrers/UTMs, clickjacking or framing issues in the booking page, and operational difficulty invalidating a compromised embed.

**Remediation:** Publish immutable versioned loader assets with a strict CSP, validate all embed parameters against a schema, support a tenant-specific allowlist of embedding origins, minimize forwarded referrer data, set iframe `sandbox` and precise `allow` permissions, implement frame-ancestors policy on booking pages, and add a kill switch and cache invalidation strategy.

### F-16 — Embed modal accessibility and focus isolation are incomplete

**Severity:** Medium  
**Confidence:** Verified source behavior  
**Affected file:** `src/routes/api/public/embed.$.ts:275-314`

The generated modal adds `role="dialog"`, `aria-modal`, a close button, Escape handling, and backdrop dismissal, which is useful. It does not demonstrate focus capture, focus restoration, inert background handling, tab-loop containment, or a robust fallback if the iframe fails. The close button is injected with `innerHTML` for a constant string, but generated script should still be regression-tested under hostile host-page conditions.

**Impact:** Keyboard users can become trapped outside or inside the modal, background controls may remain operable, and users may be unable to recover from an iframe failure.

**Remediation:** Use a tested dialog primitive or implement focus save/restore, focus trap, inert background, explicit loading/error state, and no-script fallback. Add Playwright tests from a hostile host page at desktop and mobile widths.

### F-17 — IP and proxy-derived metadata are trust-sensitive

**Severity:** Medium  
**Confidence:** Verified design risk  
**Affected files:** `src/routes/api/public/track.ts:74-89`, rate-limit helper, lead handler

The code reads `cf-ipcountry`, `x-vercel-ip-country`, and client IP through shared helpers. In a self-hosted deployment without a strictly configured trusted proxy chain, clients may be able to spoof forwarded headers or collapse all traffic into one rate-limit key. This can undermine country data, rate limits, abuse detection, and audit interpretation.

**Remediation:** Configure a trusted proxy boundary and strip incoming forwarding headers at the edge. Accept proxy headers only from known reverse proxies. Use the socket peer address or trusted framework abstraction. Document topology and test direct-to-origin requests, spoofed headers, IPv6, and proxy chains.

### F-18 — Rate limiting is not a sufficient replacement for quotas, body limits, and workload budgets

**Severity:** Medium  
**Confidence:** Verified architectural gap  
**Affected surfaces:** Public lead, tracking, newsletter, webhook, cron, and integration handlers

The repository uses a shared rate limiter, which is positive. However, many handlers need independent controls: request body byte caps before JSON parsing, concurrency limits, per-tenant quotas, per-account budgets, destination-specific retry budgets, and database write quotas. A single IP-based limiter is weak against distributed abuse, NAT concentration, spoofed proxy headers, and expensive valid requests.

**Remediation:** Add route-specific and identity-aware limits, body streaming/size guards, concurrency semaphores, queue budgets, circuit breakers, and cost metrics. Fail closed for security-sensitive limiters and alert when the limiter backend is unavailable.

### F-19 — CI security gates may not represent the actual production threat model

**Severity:** Medium  
**Confidence:** Verified process gap  
**Affected surfaces:** `.github/workflows/security-pr.yml`, other workflows, E2E configuration

The repository has CodeQL, Semgrep, Gitleaks, unit security tests, and smoke workflows. The previous assessment showed significant E2E and release-smoke failures or skips. A workflow that runs without self-hosted Supabase, Redis, proxy, and authentication fixtures can produce false confidence.

**Remediation:** Split CI into deterministic static gates and an integration environment gate. Provision ephemeral self-hosted Supabase/Redis with seeded tenants and role fixtures. Require negative cross-tenant, RLS, SSRF, webhook, cron, and rate-limit tests. Publish machine-readable evidence and fail the release when required suites are skipped, not merely when they fail.

### F-20 — Exposed GitHub PAT is a credential-compromise event

**Severity:** High operationally  
**Confidence:** Verified from task history  
**Affected asset:** Previously supplied GitHub PAT

A GitHub personal access token was included in the conversation and later rejected. It must be treated as compromised regardless of current validity.

**Remediation:** Revoke it immediately, inspect GitHub audit logs for use, rotate any credentials it could access, create a least-privilege fine-grained replacement with an expiry, and ensure no token appears in shell history, remote URLs, CI logs, repository files, or documentation. Use GitHub Actions secrets or an approved secret manager for future pushes.

## Additional weakness classes requiring closure

### Authentication and session management

The codebase must prove that every privileged route derives identity from the server-side session rather than client-provided user IDs, roles, company IDs, or email addresses. Session fixation, refresh-token storage, logout invalidation, password-reset replay, MFA recovery, OAuth redirect allowlists, email verification, and disabled-user behavior require negative tests. Authenticated browser state must never be trusted merely because a client header is present.

### Authorization and tenant isolation

Every query touching companies, bookings, services, staff, customers, analytics, leads, payments, files, tickets, CMS records, integrations, and webhooks needs both application authorization and database-policy coverage. Tests should use at least two tenants with owner, admin, staff, read-only, anonymous, disabled, and cross-tenant identities. Verify direct-object access, list filtering, exports, search, count endpoints, error paths, and background jobs.

### Injection coverage

The static review should be complemented by negative tests for SQL filter manipulation, PostgREST operators, JSON path injection, HTML/Markdown, URL protocols, template interpolation, log forging, CSV/formula injection, shell arguments, file paths, email headers, calendar payloads, webhook payloads, and query-string redirects. Zod validation is not sufficient if later code concatenates values into a different interpreter.

### Filesystem, uploads, and path handling

Uploads require MIME sniffing, extension/content agreement, size and decompression limits, image dimension limits, antivirus or content inspection where appropriate, generated storage keys, tenant ownership, authorization on download, no user-controlled local paths, and safe `Content-Disposition`. Archive extraction must reject traversal and symlink entries. Public media endpoints need signed or authorized access if assets are not intentionally public.

### Webhooks and external integrations

Each inbound webhook needs provider-specific signature verification over the raw body, timestamp/replay checks, body limits, constant-time comparison, idempotency, tenant binding, and safe error responses. Each outbound integration needs destination registration, secret rotation, URL validation, redirect rejection, timeout, response limits, retry budgets, and audit trails. Calendar sync must also handle malformed ICS, recurrence explosions, time-zone ambiguity, and stale credential revocation.

### Logging and observability

Structured logs need request IDs, actor IDs or stable pseudonymous IDs, tenant context only when safe, outcome codes, latency, and security event categories. Never log access tokens, refresh tokens, passwords, full payment details, arbitrary lead metadata, raw webhook bodies, or unsanitized user content. Alert on auth failures, RLS denials, CSRF bypass configuration, limiter failure, webhook signature failures, SCIM privilege changes, and unusual export volume.

### Privacy and retention

The code collects analytics identifiers, referrers, user agents, country, IP-derived values, lead information, marketing consent, and potentially arbitrary metadata. QUE needs a data inventory, purpose limitation, retention schedule, deletion workflow, subject-request handling, tenant-versus-platform controller roles, self-hosted operator responsibilities, and documented provider transfers. Consent must be enforced server-side for optional marketing and analytics processing where required by the deployment jurisdiction.

### Security headers and browser isolation

Verify deployed headers rather than only source configuration: CSP with nonces or hashes, `frame-ancestors`, `X-Content-Type-Options`, Referrer-Policy, Permissions-Policy, HSTS, secure cookie attributes, SameSite behavior, COOP/COEP where compatible, and cache-control for authenticated responses. The embed and booking pages need deliberate framing policies rather than a blanket global header.

### Availability and graceful failure

Every external dependency requires timeout, bounded retries, circuit breaking, idempotency, queue limits, and an explicit failure mode. The app must remain safe when Redis, Supabase, email, payment, calendar, storage, metrics, or Sentry is unavailable. Avoid retrying non-idempotent writes. Ensure error pages do not reveal dependency details and that health checks do not create cascading load.

## Verification plan before release

1. Provision a disposable self-hosted Supabase and Redis environment with two tenants and complete role fixtures.
2. Run anonymous, authenticated, staff, owner, admin, disabled, and cross-tenant tests against every public and authenticated route.
3. Run RLS policy tests directly in PostgreSQL and through the application, including list, detail, export, mutation, and background-job paths.
4. Run SSRF canaries for loopback, RFC1918, link-local, IPv6 private, DNS rebinding, redirect, alternate-port, credential-in-URL, and oversized-response cases.
5. Run webhook tests for invalid signatures, replay, duplicate delivery, tenant mismatch, timeout, retry exhaustion, private destinations, and secret rotation.
6. Run public ingestion abuse tests for arbitrary properties, body size, nesting, distributed IPs, Redis failure, duplicate leads, consent states, and error redaction.
7. Run browser tests for CSP, framing, embed focus isolation, XSS payloads, cookie attributes, redirects, and reduced-motion/accessibility behavior.
8. Require all release workflows to fail when mandatory integration suites are skipped or the environment is unavailable.
9. Revoke the exposed GitHub token and review provider audit logs.
10. Attach dated evidence and named owners to every Phase 12 release-gate item.

## Prioritized remediation backlog

| Priority | Action | Owner class | Acceptance evidence |
|---|---|---|---|
| P0 | Revoke exposed PAT and rotate dependent credentials | Engineering/Security | GitHub audit review and replacement token with expiry |
| P0 | Remove global CSRF bypass and fail-open anonymous tracking limiter | Engineering | Unit, integration, and config tests in production-like environment |
| P0 | Lock down public writes with server-side validation and RLS tests | Backend/Security | Two-tenant anonymous/authenticated policy suite |
| P0 | Bind analytics and embeds to signed tenant context | Backend/Privacy | Cross-tenant negative tests and origin matrix |
| P1 | Harden webhooks, SCIM, and cron with scope, replay, idempotency, and retry controls | Backend/Security | Provider canaries and failure-injection report |
| P1 | Standardize public error serialization and remove raw error messages | Platform | Static check plus response snapshot tests |
| P1 | Verify proxy trust and IP/header handling in self-hosted topology | Platform/Operations | Direct-origin and trusted-proxy test report |
| P1 | Complete CMS XSS fixture and browser verification | Frontend/Security | Sanitizer regression suite and CSP browser tests |
| P1 | Make CI fail on skipped mandatory security integration suites | DevOps | Green required workflow with seeded services |
| P2 | Formalize privacy inventory, retention, deletion, and consent enforcement | Privacy/Product | Approved data map and deletion test |
| P2 | Complete security header, performance, observability, and availability evidence | Platform/Operations | Dated production-like measurement report |

## Final assessment

The repository demonstrates substantial security intent and several mature safeguards, but the principal weakness is **incomplete proof at the boundaries where anonymous input, tenant context, outbound network access, privileged provisioning, and deployment configuration meet**. The next engineering effort should prioritize these boundaries over additional marketing content. Until the P0/P1 items are fixed and the live integration evidence is attached, the correct status is **release blocked, remediation in progress**.

This report should be revisited after each P0/P1 fix and after the self-hosted integration suites run against a disposable environment. Findings should be closed only with code evidence, negative tests, and operational evidence—not with documentation alone.


## Editorial application and review method

The useful output of this article is a reviewable decision. Map the current workflow, name the owner for each transition, record which statement is supported by the current product, and identify the dependency that can change the result. Then choose one next action: inspect a route, test a boundary, prepare an implementation question, or explicitly defer the decision.

A reader should be able to distinguish four kinds of language. A product statement describes behavior that the current evidence supports. A recommendation describes a practice QUE prefers but that still needs local implementation. A scenario is a constructed example used to make a decision visible. A future direction is not a present capability. Mixing these categories creates false confidence, especially when a polished interface or diagram is mistaken for proof.

The article should be reviewed when its linked product route, provider boundary, security model, or operational responsibility changes. If a material statement cannot be refreshed honestly, mark the article as update-required or archive it rather than allowing stale guidance to influence a procurement or configuration decision.

## Continue with context

Continue to `/features` to inspect product capability surfaces, `/why-que` to understand the product argument, `/solutions` to compare operating contexts, `/pricing` to clarify commercial scope, `/documentation` for the documentation hub, `/resources` for implementation artifacts, `/blog` for related editorial work, and `/contact` for a monitored question.

## Accessibility and evidence boundary

This article must remain readable at 360px, 768px, 1280px, and 1536px, with keyboard navigation, visible focus, sufficient contrast, and a reduced-motion path. Conceptual diagrams require a text explanation. Screenshots require provenance, role, environment, capture date, redaction status, and an owner. No decorative treatment changes the meaning of a security or operational statement.
# QUE Documentation — from first decision to dependable operation

## SEO and page contract

| Field       | Approved value                                                                  |
| ----------- | ------------------------------------------------------------------------------- |
| Canonical   | `/docs`                                                                         |
| Intent      | Help a reader understand, evaluate, configure, operate, and safely extend QUE.  |
| Audience    | Operators, staff, technical evaluators, implementation owners, and maintainers. |
| Primary CTA | `Start with QUE`                                                                |
| Page role   | Task-oriented documentation index, not a duplicate feature catalogue.           |
| Maintenance | Versioned content with named ownership and review dates.                        |

## Documentation should answer the next question

Documentation is not a warehouse for sentences that were too technical for the marketing site. It is an operating surface. A useful document helps someone make a decision, perform a task, inspect a result, recover from a failure, or understand who owns the next action.

QUE’s documentation begins with the booking-led operating model. A booking is not only a timestamp. It connects a customer, service, staff responsibility, availability rule, resource constraint, policy, and event history. The documentation should therefore explain both the happy path and the conditions that make a booking unavailable, changed, cancelled, delayed, or permission-limited.

This page is an index and a learning path. It does not claim that every integration, deployment option, support promise, or future communications feature is currently available. Each topic must remain bounded by the product-truth ledger, evidence registry, deployment configuration, provider policy, and version in which the behavior was verified.

**Primary CTA:** `Start with QUE`

---

## Choose a path

### I am an operator

Start with the operating model, roles, services, availability, resources, booking states, changes, cancellations, follow-up, and daily review. Your objective is not to configure every setting. It is to create one reliable service, test its exceptions, and give staff a clear ownership model.

### I am staff

Start with the staff workspace, owned work, customer context, changes, unavailable states, and escalation. Read the section that explains what the system does automatically, what requires a human decision, and how to report a mismatch without creating a second source of truth.

### I am implementing QUE

Start with architecture, environment boundaries, identity, tenant isolation, database responsibility, Redis or cache responsibility, outbound URL policy, integrations, observability, backups, secrets, and recovery. Self-hosted operation requires explicit ownership; it is not an absence of operations.

### I am evaluating the product

Start with the evidence policy, capability map, supported solutions, pricing qualification, security notes, and the normal/change/failure-state evaluation worksheet. A screenshot is evidence only when provenance, environment, role, state, review, and redaction are recorded.

### I am maintaining content

Start with taxonomy, front matter, versioning, stale-content handling, links, redirects, analytics boundaries, accessibility, and release review. A documentation system is healthy when a reader can tell whether a page is current and a maintainer can tell what must be updated after a product change.

---

## The QUE operating model

The smallest useful implementation starts with one service. Name it, define duration, define working windows, define required staff and resources, define customer-facing change rules, and identify the owner of exceptions. Then test a normal booking, a changed booking, an unavailable slot, and a failed or permission-limited state.

Availability is an intersection, not a decorative calendar color. It may depend on staff schedule, service duration, breaks, blackout windows, turnover, room class, device requirement, location, capacity, or a program dependency. The documentation should show the reader which dimensions apply to the service being configured and which are outside the verified capability record.

A customer-facing booking is only one state in a larger sequence. The public surface must explain the selected service, time, location, required details, confirmation state, and change policy. The operator view must make ownership and next action visible. The integration boundary must expose what the external provider returned, what was accepted, what failed, and what requires reconciliation.

The operating model becomes easier to maintain when the organization writes decisions as configuration. A service template should state what the service needs. A role should state what a person may see or change. A policy should state what happens when a customer cancels or moves. An integration should state credentials, scopes, rate limits, and recovery. Documentation should link to those decisions rather than restating them in many disconnected paragraphs.

## Getting started safely

The first setup task is not importing everything. Create a small representative slice. Choose a service with real constraints, one staff role, one resource, one location, and one known exception. Use seeded or sanitized data. Record the expected outcome before testing. This gives the team a baseline that can be inspected by a non-technical operator and a technical reviewer.

Use a setup record with these fields: service name, duration, working hours, timezone, staff owner, required resource, location, customer policy, notification dependency, payment dependency, evidence owner, and rollback decision. If a field is unknown, write “pending” rather than silently choosing a default. The unknown list is part of the implementation.

After the first configuration, test the four required states. In the normal state, confirm that a customer can see and choose an allowed slot. In the changed state, confirm that the new time and ownership are visible. In the unavailable state, confirm that the system does not offer a slot that the configured constraints reject. In the failed state, confirm that the operator sees enough information to recover or escalate.

The first release should also establish an ownership map. Product owns capability truth. Engineering owns implementation behavior and security boundaries. Operations owns configuration and daily exceptions. Legal owns policy language. Content owns editorial clarity. Infrastructure owns deployment, backup, observability, and recovery when the environment is self-hosted. These roles may be held by the same person in a small organization, but the responsibilities must not disappear.

## Roles and permissions

Role documentation should describe actions, not merely labels. A staff role may view assigned work, inspect customer context, and request a change. An operator may configure services, resources, hours, and policies. An administrator may manage tenant-level settings and integrations. A technical maintainer may inspect logs and deployment state. The exact role set must follow the verified application route and authorization policy.

Least privilege is a daily operating practice. Give a person the smallest scope required for the task. Review role changes as part of onboarding and offboarding. Avoid sharing credentials. Keep service accounts separate from people. Record who can alter availability, who can export records, who can rotate secrets, and who receives alerts.

Tenant isolation must be described with evidence, not adjectives. A documentation page can explain the intended boundary, the test suite, the role policy, and the review procedure. It must not claim perfect isolation or an absolute guarantee without an approved security source. A useful test creates two tenants, uses separate identities, attempts permitted and forbidden reads, checks error behavior, and records the result without exposing real customer data.

## Booking and availability tasks

Configure the service before configuring the marketing language. A service needs a name, duration, availability rules, resources, staff ownership, location, customer-facing description, and change policy. If the service requires a room and device at the same time, both constraints should be represented. If it needs a cooling or turnover interval, that interval belongs in the availability model rather than in a staff reminder.

When a booking cannot be made, the operator needs to distinguish “not offered,” “not available,” “not permitted,” “provider unavailable,” and “configuration incomplete.” These states have different recovery actions. A missing resource may require configuration. A permission problem may require an administrator. A provider error may require retry or reconciliation. Documentation should name the distinction.

Changes are operational events. A moved booking should retain the reason or policy path required by the organization, show the old and new state where appropriate, and make ownership visible. A cancellation should follow the approved policy. A no-show or late change should not be described as automatically prevented unless a verified workflow exists. Follow-up can be configured, but delivery and consent remain provider-dependent.

## Integrations and external providers

An integration page should begin with purpose and boundary. What record crosses the boundary? Which system is authoritative? Which credentials are required? What scopes are requested? What happens when the provider rate-limits, rejects, times out, returns stale data, or becomes unavailable? How does an operator reconcile the result?

Outbound requests must use the centralized server URL policy. User-controlled or configuration-controlled URLs require scheme, host, port, DNS, private-network, redirect, and protocol checks appropriate to the integration. Documentation should never teach a reader to bypass those protections for convenience. If a provider requires a special endpoint, it must be added through reviewed configuration and tested with the same policy.

Calendar, payment, messaging, identity, and analytics providers each have their own contract. QUE can describe the application boundary and the configured integration behavior. It cannot promise provider uptime, carrier delivery, payment settlement, or account approval. A resource link should identify where provider terms apply.

## Self-hosted responsibility

A self-hosted QUE deployment is a system of responsibilities. The operator must know where the application runs, where the database is stored, where Redis or cache data lives, how backups are created, how restore is tested, how secrets are rotated, how alerts arrive, and who responds when a dependency fails.

The observability stack may include Prometheus for metrics, Grafana for dashboards, Loki for logs, Promtail for collection, Alertmanager for routing, and Sentry for error context when configured. Documentation should describe the deployment’s actual wiring and retention rather than presenting a generic diagram as proof. A dashboard without data flow is a visual; a reviewed dashboard with a known metric and alert path is operational evidence.

Backups need a schedule, encryption boundary, retention, ownership, restore test, and incident record. Secret rotation needs inventory, staged replacement, validation, rollback, and revocation. Recovery documentation should include a degraded mode, a communication route, and a post-incident review. “We have backups” is not a runbook.

## Troubleshooting model

Troubleshooting should start with the observed state. Record time, tenant, role, request or correlation identifier, affected object, expected result, actual result, and recent change. Do not paste secrets or unnecessary customer data into a ticket. Check the public surface, application logs, provider response, queue or cache state, and database record according to the permitted role.

Use a bounded recovery ladder. First determine whether the issue is configuration, permission, provider, application, data, or infrastructure. Then choose the smallest reversible action. Retry only when the operation is safe and idempotent. If a record may have been duplicated, stop and reconcile before retrying. If the system is rate-limited, respect the retry signal rather than increasing concurrency.

A good document gives an exit condition. The incident is not resolved merely because the screen loaded once. Confirm the record, the audit trail, the operator view, the customer-facing state, and the monitoring signal. Record what changed and whether a follow-up task is needed.

## Documentation conventions

Each maintained document should have title, purpose, audience, prerequisites, version or last-reviewed date, owner, status, related routes, and known limitations. Task documents should use numbered steps. Concept documents should state the model and link to tasks. Reference documents should be precise and searchable. Troubleshooting documents should organize symptoms, causes, checks, recovery, and escalation.

Pages should prefer stable terms. Use “customer,” “staff,” “operator,” “tenant,” “service,” “resource,” “provider,” and “deployment” consistently. Do not rename a concept for marketing effect. If a term changes, add a redirect or migration note. Broken links and stale examples are defects, not editorial details.

Screenshots require provenance, redaction, accessibility review, and a state label. Conceptual diagrams require a text equivalent and a clear “conceptual” caption. Motion requires a static equivalent and reduced-motion behavior. Documentation should never ask a reader to infer a security boundary from a decorative image.

## Reference architecture for maintainers

A maintainable documentation system separates four layers. The conceptual layer explains how QUE models booking, availability, roles, resources, tenants, integrations, and events. The task layer explains how a person configures or operates one behavior. The reference layer defines fields, states, permissions, limits, and errors. The governance layer explains review, ownership, versioning, retention, and change control.

Mixing these layers creates predictable confusion. A task page that begins with six paragraphs of theory delays a new operator. A reference page that hides a required permission in marketing copy causes a failed setup. A governance page that does not link to the content it governs cannot prevent drift. Use clear labels and links so a reader always knows which layer they are reading.

The navigation should support both top-down learning and direct retrieval. A new operator can follow Getting Started, Booking, Roles, Integrations, and Troubleshooting. An experienced maintainer can jump directly to an endpoint, environment variable, runbook, or failure state. Search titles should use the reader’s words, while aliases can preserve implementation vocabulary.

## Versioning and release discipline

Documentation changes when product behavior changes, when provider behavior changes, when security policy changes, and when readers repeatedly misunderstand a task. Each change should identify the behavior, the affected audience, the owner, the version, the review requirement, and whether a redirect or migration note is needed.

A release checklist should ask whether screenshots still match, whether example identifiers are synthetic, whether route names remain valid, whether permission language matches the authorization code, whether provider terms remain current, whether structured data remains accurate, and whether the page still points to the right next action. A content deployment should not silently change a security instruction.

When a feature is staged or future-only, keep it out of current-task documentation. A roadmap note can explain that a capability is planned, but it must not be written as a configuration step. Phone calling, internal chat, and conference functionality are future scope and must not be presented as current QUE documentation.

## Content maintenance ownership

The documentation owner maintains structure, links, terminology, and reader pathways. The product owner confirms capability truth. Engineering confirms implementation and error behavior. Security confirms boundaries, secrets, outbound policy, and tenant tests. Infrastructure confirms deployment, backup, observability, and recovery. Legal confirms privacy, retention, refund, and communications language. A single person may hold several roles; the review record should still name each responsibility.

Use a maintenance queue with severity. A broken security instruction is urgent. A wrong permission or destructive recovery step is high priority. A stale screenshot that could mislead a decision is significant. A typo is lower priority unless it changes a command, identifier, or policy. This keeps content operations practical without treating every edit as an incident.

## Documentation FAQ

### Is this page a complete API reference?

No. It is the maintained entry point and operating model. API and route references belong in versioned technical documentation and must be generated or reviewed against the implementation.

### Can I use documentation screenshots as proof of current behavior?

Only when the screenshot has provenance, environment, role, state, capture date, redaction review, and approval status. A conceptual image is not product proof.

### What does self-hosted responsibility include?

It includes the agreed deployment, database, cache, backups, secrets, monitoring, alert routing, patching, recovery, and provider-account responsibilities. The exact boundary must be recorded for the deployment.

### What should I do when a provider fails?

Record the time, object, tenant, role, correlation identifier, provider response, and expected result. Do not blindly retry non-idempotent operations. Follow the integration-specific recovery and reconcile the record before escalating.

### How do I report a documentation error?

Use the approved contact or repository workflow, include the page, section, observed behavior, expected behavior, version, and safe reproduction details. Never include secrets or unnecessary customer data.

### Does documentation promise support response times?

No. Support commitments belong to an approved commercial or support source. This page explains how to find ownership and escalation without inventing a response guarantee.

## Accessible documentation is operational documentation

Readable documentation is a reliability feature. Headings should form a meaningful outline. Links should describe destinations. Tables need header associations and a responsive alternative. Code examples need language labels and should avoid real credentials. Status labels must not depend on color alone. A diagram must have a text equivalent that preserves relationships and sequence.

The visual system may use mineral night surfaces and electric-signal accents, but contrast takes priority over atmosphere. Focus must be visible. Motion must have a reduced-motion equivalent. A reader who cannot use hover, animation, or a wide screen must still receive the same instructions and warnings.

## Final path

Begin with one real service and one difficult exception. Read the operating model, create a seeded configuration, test normal and failure states, inspect permissions, record provider boundaries, and assign ownership. Then use `/features` for capability context, `/solutions` for operating patterns, `/security` for technical controls, `/resources` for learning material, `/pricing` for commercial qualification, `/blog` for editorial context, and `/contact` for a monitored next step.

**Primary CTA:** `Start with QUE`

Documentation earns trust by making the next action safer and the next question smaller. It does not hide uncertainty. It gives uncertainty a place, an owner, a version, and a path to resolution.

## References inside the QUE system

This page is governed by the Phase 0 truth ledger, Phase 1 SEO and IA baseline, Phase 2 messaging and conversion contract, Phase 3 evidence and visual-production contract, and the Home, Features, Why QUE, Solutions, and Pricing content contracts. All technical instructions must remain subordinate to the implemented application, deployment configuration, security policy, and approved provider documentation.

## Data, migration, and ownership

Before importing data, identify the authoritative source for customers, services, staff, resources, bookings, payments, and policies. Create a field map that records source name, destination name, type, required status, transformation, duplicate rule, privacy classification, and owner. A migration that cannot explain where a field came from cannot be reliably reconciled later.

Use a dry run with synthetic or sanitized data. Compare counts, required fields, time zones, identifiers, status values, ownership, and relationships. Test duplicates, missing references, cancelled records, historical records, and future bookings. Decide what happens when two systems disagree. Do not allow a migration tool to silently choose a winner for a high-consequence conflict.

The release decision should name the rollback boundary. Can the import be reversed? Can new bookings be paused? Can a previous source remain read-only? Who approves the switch? How will staff be told what changed? Which dashboard or report confirms that the new source is behaving as expected? These are documentation tasks because they determine whether an implementation can be operated safely.

## Release notes and change communication

Every meaningful release should explain what changed, who is affected, what action is required, and what remains unchanged. Security changes should include the boundary and validation evidence without exposing sensitive implementation detail. Provider changes should include account, credential, rate-limit, and recovery implications. Content changes should identify changed claims, routes, structured data, and screenshots.

Use a consistent release note shape: summary, audience, behavior, migration, risk, validation, rollback, owner, and follow-up. If a change is behind a flag or configuration, say so. If a capability is staged or future-only, keep it out of current task steps. A release note is not a promise that every deployment has the same configuration.

## Incident and recovery documentation

An incident document should help a responder act under pressure. Begin with the symptom and impact. Add the first safe checks, the escalation owner, the known stop conditions, and the recovery path. Include a note about data sensitivity so responders do not copy personal information into chat or tickets. A runbook should state when to stop retrying and when to preserve evidence.

After recovery, record the timeline, detection signal, affected scope, contributing conditions, action taken, and follow-up. Avoid blame and avoid vague conclusions. “Provider issue” is not enough; record the provider response, the application behavior, and the missing guard or alert if known. Link the remediation to a code, configuration, test, or policy change.

A recovery drill should be observable. Restore a non-production backup, verify application connectivity, inspect permissions, compare representative records, confirm dashboards and alerts, and record the time and result. If the drill cannot be performed, document the blocker and assign an owner. The purpose is not to produce a reassuring sentence; it is to discover what the team would do at the worst time.

## Search and retrieval conventions

Documentation titles should combine the reader’s task with the QUE concept. “Configure a service” is more useful than “Service management.” “Investigate a provider failure” is more useful than “Integration notes.” Include aliases for implementation terms, but do not create several pages with the same intent. Canonical paths, redirects, and breadcrumb labels should be reviewed together.

Search results should expose version and status where the system supports it. If a result is archived, say so. If a task requires a permission or environment variable, show that before the reader begins. If an operation is destructive, place the warning near the step rather than at the bottom of a long article.

## Documentation acceptance checklist

Before publishing a page, verify that the intended audience and task are explicit, prerequisites are complete, terminology matches the product, steps can be followed in order, examples are synthetic, links resolve, screenshots have provenance, code contains no secrets, error states are described, accessibility has been reviewed, reduced-motion equivalence exists, ownership is assigned, version and review date are visible, and the next action is clear.

For security-sensitive pages, add a second reviewer. For provider pages, verify the external source and the configured application boundary. For policy pages, require Legal review. For self-hosted runbooks, require Infrastructure review and a recorded test. For pages that describe current product behavior, require Product evidence. A page can be beautifully written and still fail these gates.

## Final documentation promise

QUE documentation will not ask a reader to trust a broad claim when a task, state, owner, or evidence record can make the answer concrete. It will distinguish current behavior from configuration-dependent behavior, provider behavior, planned work, and conceptual guidance. It will treat failure and recovery as part of the product experience. It will make the system easier to operate without pretending that operations disappear.

When you need the wider decision context, read `/features`, `/why-que`, `/solutions`, and `/pricing`. When you need practical preparation, use `/resources`. When you need policy or technical boundaries, use `/security`, `/legal`, and `/refund-policy` where those approved routes are available. When you are ready to discuss your actual operating model, use `/contact`.

## Working with examples and safe defaults

Examples should teach the shape of a decision without smuggling in an organization’s assumptions. Use neutral names, synthetic identifiers, explicit time zones, and clearly marked placeholder values. A command example should explain what it changes, the permission it needs, how to verify the result, and how to undo it when reversal is possible. A configuration example should identify which values are deployment-specific.

Defaults deserve the same care. A safe default is not necessarily a universal default. If a booking policy, notification behavior, retention period, or provider scope varies by organization, document the decision point rather than presenting one choice as correct for everyone. Explain the consequence of leaving a value unset. This gives operators agency and helps reviewers identify where local policy is required.

## Documentation as a feedback loop

Treat questions from staff, operators, support, and technical reviewers as signals about the system. A repeated question may indicate missing terminology, a hidden permission, an unclear state, or a product behavior that needs improvement. Record the question, affected audience, page, suspected cause, owner, and resolution. Update the canonical page first, then link supporting pages to it.

A mature documentation program measures not only visits but successful understanding: fewer repeated questions, fewer unsafe workarounds, faster recovery, clearer ownership, and more consistent configuration. These are qualitative and operational signals, not promises of a particular business result. Keep the measurement privacy-safe and document what is collected.

## Handoff records for operational teams

A handoff is complete when the receiving person can identify the current configuration, open risks, next review, escalation owner, and safe recovery action. Record the tenant or environment, release version, changed services, affected roles, provider dependencies, dashboard links, backup result, unresolved questions, and communication sent to staff. A verbal handoff may be useful, but it should leave a durable written record. This is especially important when a team changes owners, locations, providers, or deployment responsibility. The record protects continuity without pretending that knowledge lives in the product alone.

## Evidence-led operating handoff

A strong handoff connects a written instruction to an observed result. For each important task, keep the expected state, the actual state, the role that performed it, the environment, the date, and the reviewer. If the result depends on a provider, retain the provider response and the reconciliation decision. If the result depends on configuration, retain the configuration version and the owner who approved it. This record makes later support faster and prevents a screenshot or anecdote from becoming the only memory of how the system worked.

When a handoff crosses teams, list the assumptions that the receiving team must verify. Include timezone, tenant, resource, permission, notification, payment, calendar, and escalation assumptions where relevant. Mark each assumption as verified, pending, or not applicable. A pending assumption should have an owner and a next review date. This practice keeps implementation honest while still allowing a team to move forward with a controlled, visible risk.

For every high-consequence runbook, provide a safe stop condition. The responder should know when not to retry, when to preserve logs, when to pause a booking or integration, and when to escalate. The runbook should explain what success looks like after recovery and which dashboard, record, or customer-facing state confirms it. This is the difference between a procedure that sounds complete and one that can be trusted during a difficult operating moment.


## Editorial application and review method

The useful output of this article is a reviewable decision. Map the current workflow, name the owner for each transition, record which statement is supported by the current product, and identify the dependency that can change the result. Then choose one next action: inspect a route, test a boundary, prepare an implementation question, or explicitly defer the decision.

A reader should be able to distinguish four kinds of language. A product statement describes behavior that the current evidence supports. A recommendation describes a practice QUE prefers but that still needs local implementation. A scenario is a constructed example used to make a decision visible. A future direction is not a present capability. Mixing these categories creates false confidence, especially when a polished interface or diagram is mistaken for proof.

The article should be reviewed when its linked product route, provider boundary, security model, or operational responsibility changes. If a material statement cannot be refreshed honestly, mark the article as update-required or archive it rather than allowing stale guidance to influence a procurement or configuration decision.

## Continue with context

Continue to `/features` to inspect product capability surfaces, `/why-que` to understand the product argument, `/solutions` to compare operating contexts, `/pricing` to clarify commercial scope, `/documentation` for the documentation hub, `/resources` for implementation artifacts, `/blog` for related editorial work, and `/contact` for a monitored question.

## Accessibility and evidence boundary

This article must remain readable at 360px, 768px, 1280px, and 1536px, with keyboard navigation, visible focus, sufficient contrast, and a reduced-motion path. Conceptual diagrams require a text explanation. Screenshots require provenance, role, environment, capture date, redaction status, and an owner. No decorative treatment changes the meaning of a security or operational statement.
