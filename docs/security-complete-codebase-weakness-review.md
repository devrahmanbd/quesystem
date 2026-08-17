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
