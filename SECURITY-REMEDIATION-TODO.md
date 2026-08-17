# QUE Security Remediation TODO

**Status:** Active remediation plan  
**Source:** `docs/security-complete-codebase-weakness-review.md` and `docs/security-100-plus-assessment.md`  
**Rule:** A finding is not closed by documentation alone. Closure requires the code change, focused negative tests, static checks, and—when the control depends on infrastructure—dated evidence from a disposable self-hosted environment.

## Release policy

QUE remains **release blocked** until every P0 item is closed and the P1 items have either been fixed or received an explicit risk acceptance from named Security, Product, and Operations owners. No test may be marked passed when the required integration service was unavailable; such checks must be marked `blocked` or `skipped with reason`.

## Severity and status legend

| Status        | Meaning                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `OPEN`        | Weakness is identified and no sufficient remediation is in place.                                   |
| `IN PROGRESS` | Code or tests are being changed but acceptance evidence is incomplete.                              |
| `FIXED-LOCAL` | Code and local tests pass; live/deployment evidence may remain.                                     |
| `BLOCKED-ENV` | Closure requires self-hosted Supabase, Redis, proxy, provider, or authenticated E2E infrastructure. |
| `ACCEPTED`    | A named owner has documented a time-bounded risk acceptance.                                        |
| `CLOSED`      | Code, negative tests, operational evidence, and review are complete.                                |

## P0 — fix before any release

### SEC-P0-001 — Revoke exposed GitHub PAT

- **Source finding:** F-20.
- **Owner:** Engineering/Security.
- **Status:** `OPEN`.
- **Actions:** Revoke the exposed token; inspect GitHub audit logs; rotate any reachable secrets; remove credential traces from shell history, remote URLs, CI logs, and local configuration; issue a fine-grained expiring token with minimum repository permissions.
- **Acceptance:** GitHub audit review attached; replacement token is not present in tracked files, `.git/config`, workflow logs, or process arguments; secret scanning passes.

### SEC-P0-002 — Remove the global CSRF bypass

- **Source finding:** F-03/F-07.
- **Owner:** Backend/Security.
- **Files:** `src/lib/csrf.server.ts`, every route using `checkOrigin`.
- **Status:** `FIXED-LOCAL`.
- **Actions completed:** Removed the `allowAny` option and global wildcard bypass behavior; cross-origin requests now require `CSRF_ALLOWED_ORIGINS`; `CSRF_ALLOW_ANY=1` is rejected rather than honored; the public tracking route uses the same-origin/configured-origin policy.
- **Local acceptance:** `tests/unit/csrf.server.test.ts` passes 5/5, including same-origin acceptance, hostile-origin rejection, configured cross-origin acceptance, legacy-bypass rejection, and no-Origin behavior.
- **Remaining closure:** Run deployed reverse-proxy and embed-origin tests, then obtain Security review.

### SEC-P0-003 — Change anonymous tracking limiter from fail-open to fail-closed

- **Source finding:** F-02.
- **Owner:** Backend/Platform.
- **File:** `src/routes/api/public/track.ts`.
- **Status:** `FIXED-LOCAL`.
- **Actions completed:** Public tracking now explicitly uses `failureMode: "closed"`, returns bounded `429` responses through `tooManyRequests`, and rejects bodies above 32 KiB before parsing. The shared limiter defaults to closed and circuit-breaks after repeated backing-store failures.
- **Local acceptance:** TypeScript, ESLint, Prettier, and diff checks pass for the changed files. Full Redis-unavailable and multi-instance behavior remains `BLOCKED-ENV` until disposable self-hosted Redis evidence is attached.

### SEC-P0-004 — Close the anonymous tracking input boundary

- **Source finding:** F-01/F-05/F-06.
- **Owner:** Backend/Privacy/Data.
- **File:** `src/routes/api/public/track.ts`.
- **Status:** `FIXED-LOCAL`.
- **Actions completed:** Replaced arbitrary properties with a strict event schema and allowlisted event types; removed caller-controlled tenant lookup and tenant context; capped request bodies at 32 KiB; bounded session, path, referrer, and UTM fields; removed user-controlled properties/country; returned generic `invalid-event` and `payload-too-large` responses.
- **Local acceptance:** TypeScript, ESLint, Prettier, and diff checks pass. Route-level request tests for malformed/oversized/sensitive payloads and safe database writes remain to be added before closure.

## P1 — fix before broad production launch

### SEC-P1-001 — Harden public lead and newsletter ingestion

- **Source finding:** F-04/F-09.
- **Owner:** Backend/Privacy/CRM.
- **Files:** `src/routes/api/public/marketing.lead.ts`, `src/routes/api/public/newsletter.subscribe.ts`.
- **Status:** `OPEN`.
- **Actions:** Remove arbitrary metadata; define bounded fields; use server-side normalized writes; minimize IP/user-agent retention; separate response consent from marketing consent; add duplicate/replay and bot controls; verify database ownership and RLS.
- **Acceptance:** Two-tenant anonymous/authenticated suite; body-size and metadata tests; duplicate handling; consent audit; no PII or provider details in public errors.

### SEC-P1-002 — Make public writes independent of accidental RLS permissiveness

- **Source finding:** F-04.
- **Owner:** Backend/Supabase/Security.
- **Status:** `BLOCKED-ENV` after local code changes until self-hosted Supabase is available.
- **Actions:** Prefer server-only validated writes with explicit ownership; add migration policy tests for `anon`, authenticated, staff, owner, admin, disabled, and cross-tenant identities; verify list/detail/export/mutation/background-job paths.
- **Acceptance:** Disposable two-tenant Supabase run with zero cross-tenant reads/writes and auditable policy output.

### SEC-P1-003 — Harden outbound webhook delivery

- **Source finding:** F-10.
- **Owner:** Backend/Platform/Security.
- **Files:** `src/lib/webhooks.server.ts`, `src/lib/server-url-policy.ts`, and webhook routes.
- **Status:** `IN PROGRESS`.
- **Actions completed:** Every delivery validates the destination with the shared private/reserved-address policy; redirects are manual and rejected; request and response bodies are bounded; requests have a timeout; caller headers cannot override QUE security headers; deliveries carry a unique ID and timestamped HMAC (`t=...,v1=...`); verification rejects malformed signatures and stale timestamps; fanout is explicitly constrained to the requested company and records bounded delivery results.
- **Local acceptance:** `tests/unit/webhooks.security.test.ts` passes 4/4 signature, body-binding, malformed-input, and replay-window checks; type, lint, formatting, and diff checks pass.
- **Remaining closure:** Add a local canary/network-namespace suite for private IP, DNS rebinding, redirects, timeout, response limits, duplicate delivery, and retry exhaustion. Add destination verification and secret rotation workflow before marking closed.

### SEC-P1-004 — Lock down SCIM provisioning and deprovisioning

- **Source finding:** F-11.
- **Owner:** Identity/Backend/Security.
- **File:** `src/lib/scim-admin.server.ts`.
- **Status:** `IN PROGRESS`.
- **Actions completed:** SCIM create payloads now use a strict bounded Zod contract; arbitrary fields and invalid email shapes are rejected; the SCIM role allowlist excludes owner escalation; a company scope is mandatory for provisioning; role and membership writes are checked; failed partial provisioning attempts compensate by deleting the newly created auth identity; list pagination is bounded; existing tenant-scope checks and audit records remain enforced.
- **Local acceptance:** TypeScript, ESLint, formatting, diff checks, and the focused 15-test security suite pass.
- **Remaining closure:** Add mocked SCIM unit tests for cross-tenant access, excessive-role input, rollback, duplicate/idempotent requests, and provider failure; verify route authentication and token-to-company binding in a self-hosted Supabase environment.

### SEC-P1-005 — Secure cron and workflow handlers

- **Source finding:** F-12.
- **Owner:** Platform/Operations/Security.
- **Status:** `BLOCKED-ENV` for deployed reachability evidence.
- **Actions:** Use job-specific credentials or private network access; constant-time secret comparison; timestamp/nonce replay defense; job scopes; idempotency; concurrency lock; bounded work; fail closed on missing configuration.
- **Acceptance:** Unauthenticated, replayed, cross-job, and wrong-scope requests fail; one valid request is idempotent; missing configuration prevents startup or execution.

### SEC-P1-006 — Standardize public error serialization

- **Source finding:** F-06/F-08.
- **Owner:** Platform/Backend.
- **Status:** `OPEN`.
- **Actions:** Introduce a single serializer returning stable error codes, generic messages, correlation IDs, and bounded response bodies; log detailed redacted errors internally; reject direct `error.message` response serialization through static checks.
- **Acceptance:** Database, parser, fetch, webhook, and filesystem failures reveal no schema, URL, token, stack, or provider detail.

### SEC-P1-007 — Complete CMS XSS hardening evidence

- **Source finding:** F-14.
- **Owner:** Frontend/Security.
- **Files:** `src/lib/markdown.ts`, `src/lib/cms.functions.ts`.
- **Status:** `IN PROGRESS`.
- **Actions:** Freeze a single sanitizer configuration; reject unsafe protocols, event attributes, SVG/MathML, style, forms, and unsafe iframe behavior; sanitize on write and render; test SSR/client parity and hydration.
- **Acceptance:** Browser fixtures for script, event handler, javascript URL, SVG, malformed HTML, CSS, iframe, and hydration payloads all remain inert.

### SEC-P1-008 — Make proxy trust explicit

- **Source finding:** F-17.
- **Owner:** Platform/Operations.
- **Status:** `BLOCKED-ENV`.
- **Actions:** Document the self-hosted reverse-proxy topology; strip untrusted forwarding headers; accept IP/country headers only from known proxies; test direct-origin and multi-proxy requests.
- **Acceptance:** Spoofed headers cannot change rate-limit identity or audit location; trusted proxy behavior is documented and tested.

### SEC-P1-009 — Secure public embed and dialog behavior

- **Source finding:** F-15/F-16.
- **Owner:** Frontend/Platform/Security.
- **Status:** `OPEN`.
- **Actions:** Version and integrity-protect loader assets; validate all parameters; support embedding-origin allowlists; minimize referrer forwarding; set iframe sandbox/allow restrictions; implement frame-ancestors policy; add focus capture/restoration, inert background, loading/error state, and no-script fallback.
- **Acceptance:** Host-page Playwright tests cover hostile origins, XSS parameters, keyboard navigation, focus restoration, iframe failure, mobile, and frame policy.

### SEC-P1-010 — Add route-specific quotas and workload budgets

- **Source finding:** F-18.
- **Owner:** Platform/Backend.
- **Status:** `OPEN`.
- **Actions:** Add body-size limits before parsing, per-identity and per-tenant quotas, concurrency semaphores, queue budgets, destination retry budgets, and circuit breakers; alert when Redis is unavailable.
- **Acceptance:** Load and failure-injection tests prove bounded CPU, memory, writes, queue depth, and outbound attempts.

### SEC-P1-011 — Make CI fail on skipped mandatory security suites

- **Source finding:** F-19.
- **Owner:** DevOps/Security.
- **Status:** `OPEN`.
- **Actions:** Split deterministic static checks from provisioned integration checks; provision self-hosted Supabase/Redis fixtures; fail when mandatory suites skip or environment setup fails; publish machine-readable evidence.
- **Acceptance:** Pull request with intentionally unavailable integration service fails; fully provisioned run passes all required negative tests.

## P2 — hardening and governance

- [ ] SEC-P2-001: Restrict health/readiness/metrics detail and verify network policy.
- [ ] SEC-P2-002: Complete privacy inventory, retention, deletion, and subject-request workflow.
- [ ] SEC-P2-003: Verify CSP, frame-ancestors, HSTS, cookie flags, Referrer-Policy, Permissions-Policy, and cache controls on deployed responses.
- [ ] SEC-P2-004: Complete structured logging redaction and security alert rules.
- [ ] SEC-P2-005: Add upload MIME/content, decompression, archive traversal, symlink, and signed-download tests.
- [ ] SEC-P2-006: Add injection fixtures for PostgREST operators, SQL filters, JSON paths, Markdown, CSV formulas, redirects, logs, email headers, ICS, and webhook payloads.
- [ ] SEC-P2-007: Add dependency update policy, lockfile review, SBOM generation, and license review.
- [ ] SEC-P2-008: Add availability tests for Supabase, Redis, storage, email, payment, calendar, observability, and Sentry outages.

## Required test matrix

| Suite                   | Required environments                      | Minimum scenarios                                                                                       |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Unit/security contracts | Local                                      | P0 input, error, CSRF, limiter, schema, and policy tests                                                |
| Database/RLS            | Disposable self-hosted Supabase            | Two tenants; anon/authenticated/staff/owner/admin/disabled; list/detail/export/mutation/background jobs |
| Redis/rate limits       | Disposable self-hosted Redis               | Healthy, unavailable, slow, multi-instance, distributed identity                                        |
| SSRF/webhooks           | Local canary server plus network namespace | Private IP, DNS rebinding, redirect, timeout, oversized response, replay, duplicate, tenant mismatch    |
| Browser security        | Playwright                                 | CSP, XSS, embed framing, focus, cookies, redirects, reduced motion, mobile/desktop                      |
| CI gate                 | Pull request workflow                      | Fail on skipped required suites; upload machine-readable evidence                                       |
| Production-like release | Self-hosted staging                        | Headers, logs, metrics, alerting, backups, recovery, rotation, and smoke tests                          |

## Execution order

1. Revoke the exposed PAT and rotate dependent credentials.
2. Fix SEC-P0-002 through SEC-P0-004 and add negative tests before changing content or UI.
3. Run the anonymous-ingestion and CSRF suites with Redis unavailable and hostile origins.
4. Fix public lead/newsletter writes and verify RLS in a two-tenant Supabase fixture.
5. Harden webhooks, SCIM, cron, CMS, proxy trust, and embed behavior.
6. Make CI fail closed on missing integration evidence.
7. Close P2 hardening and governance items.
8. Re-run the 120-check assessment and update the complete weakness report with finding closure references.
9. Obtain named Product, Security, Privacy, Legal, Finance, Support, Operations, and Engineering approval before release.

## Closure record

| Finding range | Code change                                                  | Unit tests                                 | Integration evidence                                     | Reviewer | Status                    |
| ------------- | ------------------------------------------------------------ | ------------------------------------------ | -------------------------------------------------------- | -------- | ------------------------- |
| F-01–F-07     | `src/lib/csrf.server.ts`, `src/routes/api/public/track.ts`   | `tests/unit/csrf.server.test.ts` 5/5       | Redis, proxy, and deployed route evidence pending        | Pending  | FIXED-LOCAL / BLOCKED-ENV |
| F-09          | Pending                                                      | Pending                                    | Pending                                                  | Pending  | OPEN                      |
| F-10–F-12     | `src/lib/webhooks.server.ts`, `src/lib/server-url-policy.ts` | `tests/unit/webhooks.security.test.ts` 4/4 | SSRF canary/network namespace and retry evidence pending | Pending  | OPEN/BLOCKED-ENV          |
| F-14–F-18     | Pending                                                      | Pending                                    | Pending                                                  | Pending  | OPEN/BLOCKED-ENV          |
| F-19–F-20     | Pending                                                      | Pending                                    | Pending                                                  | Pending  | OPEN                      |

> Do not mark this document complete until the closure table contains code references, test references, dated integration evidence, and named reviewers for every P0/P1 finding.

## References

[1]: docs/security-complete-codebase-weakness-review.md "QUE Complete Codebase Weakness Review"
[2]: docs/security-100-plus-assessment.md "QUE 100+ Check Defensive Security Assessment"
[3]: TODO.md "QUE Master Roadmap"

## Initial creation log

- **Created:** 2026-08-17.
- **Created from:** 20-finding complete weakness review and 120-check assessment.
- **Initial state:** Remediation TODO created; application fixes begin with the P0 public-ingestion and CSRF boundaries.
- **Credential note:** The previously exposed GitHub PAT must be revoked and replaced before any push operation.
