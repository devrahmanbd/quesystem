# QUE Defensive Security Assessment

**Assessment type:** Authorized, non-destructive application security review
**Target:** Local QUE repository and localhost non-production target
**Assessment date:** 16–17 August 2026 UTC/GMT+6 context
**Scope:** OWASP-style application risks, injection, authentication and session security, authorization, cross-tenant isolation, SSRF, RCE, filesystem and directory exposure, secret disclosure, dependency risk, security headers, and test-environment boundaries.

## Executive decision

> **Release decision: NO-GO for production until the high-risk outbound-fetch paths are hardened and the real Supabase RLS/cross-tenant suites pass against a correctly configured seeded environment.**

The assessment found no evidence of a direct application-level command-execution sink, backdoor, public directory listing, path-traversal read, or committed private-key/token pattern in the scanned source. The repository has unusually strong contract-level security coverage: **45 unit files and 1,280 tests passed**. It also has positive controls for origin checks, fail-closed rate limiting, HMAC access codes, redacted evidence, tenant membership checks, and DOMPurify sanitization.

Those strengths do not yet establish production safety. The most material issue is a family of server-side calendar integrations that accept operator-entered URLs and later perform credentialed HTTP requests without a URL policy, private-address rejection, redirect control, timeout, response-size limit, or content-type enforcement. This creates a credible **SSRF and credential/data-exfiltration path** if an authorized user is socially engineered, if a lower-privilege authorization bug appears elsewhere, or if a malicious tenant can cause an owner to configure a hostile endpoint. The same class of risk exists in the privileged health-check URL used by the deployment preflight flow.

The database isolation tests were not validly executed in this environment. The Playwright RLS tests failed at client construction because the test process did not receive `VITE_SUPABASE_URL`/`SUPABASE_URL`; the failures were configuration failures, not proof that RLS is broken. Cross-tenant browser checks also encountered unseeded tenant routes and test-runtime prerequisites. These suites must be rerun against seeded self-hosted Supabase with a publishable key before a production security sign-off.

## Severity-ranked findings

| ID | Severity | Area | Finding | Evidence | Release impact |
|---|---|---|---|---|---|
| SEC-001 | High | SSRF / credential exfiltration | iCal and CalDAV integrations fetch and write to arbitrary stored URLs, including with Basic authentication, without private-network filtering, redirect policy, timeout, response-size cap, or scheme/content-type validation. | `src/lib/calendar.functions.ts:90-161`; `src/lib/ical-parser.server.ts:117-125`; `src/lib/caldav.server.ts:57-93` | Block production until hardened or strictly isolated. |
| SEC-002 | High | Cross-tenant / database assurance | RLS and cross-tenant regression suites did not execute against Supabase; 23 RLS tests failed with `supabaseUrl is required`. | `tests/e2e/rls-regression.spec.ts:13-18`; Playwright artifact | Security claims remain unverified. |
| SEC-003 | Medium | Operational fail-closed behavior | `/api/public/metrics` queries the service-role-backed database before checking the bearer token. Missing service configuration produces 500 instead of the intended unauthorized response. | `src/routes/api/public/metrics.ts:7-21`; local probe returned 500 | Fix before production monitoring is trusted; prevent configuration detail leakage. |
| SEC-004 | Medium | Secret/configuration hygiene | A tracked `.env` file contains non-empty environment assignments and is syntactically invalid for shell sourcing because `SMTP_FROM=QUE <contact@qubickle.com>` is unquoted. | `git ls-files`; value-status scan; bootstrap failure | Remove from Git history as appropriate, rotate any real secrets, and use validated deployment secrets. |
| SEC-005 | Medium | Privileged SSRF | Super-admin deployment preflight fetches a database-configured `healthcheck_url` directly. | `src/lib/system-updates.functions.ts:336-364` | Restrict to approved HTTPS origins or use an allowlisted probe service. |
| SEC-006 | Medium | Domain-verification SSRF hardening gap | HTTP domain verification blocks many IPv4 private ranges and disables automatic redirects, but IPv6, DNS rebinding, alternate ports, and redirect-target validation are not comprehensively addressed. | `src/lib/tenant-domain-verifier.server.ts:82-165` | Harden before exposing custom-domain verification broadly. |
| SEC-007 | Low/Medium | Backup import integrity | Restore is admin-only, checksum-guarded, and uses a table whitelist, but parsed snapshots receive limited per-table schema validation before service-role upsert. | `src/lib/backup.functions.ts:20-39`, `125-178` | Add schema validation and dry-run reporting before production restore workflows. |
| SEC-008 | Low | Test/runtime hygiene | Playwright browser contexts requiring video failed because the local ffmpeg artifact was absent; this obscured some browser assertions. | Playwright error artifact | Make CI/browser dependencies explicit so security gates cannot silently degrade. |

## Test execution and evidence

### Static and unit testing

The repository’s unit and contract suite completed successfully with **45 test files passed and 1,280 tests passed**. This includes authorization helpers, company access, public lead throttling, release evidence privacy rules, accessibility/trust contracts, motion and UI contracts, and release sequencing. The result is strong evidence that the declared application contracts are internally consistent; it is not a substitute for live Supabase RLS, browser-session, or deployment testing.

`npm audit --omit=dev` reported **zero production dependency vulnerabilities** at assessment time. The repository secret-pattern scan did not find a private-key block or GitHub-token pattern in the scanned source. It did find the tracked `.env` file, which must be treated as a configuration hygiene issue regardless of whether individual values are publishable.

### Local HTTP probes

The safe localhost probe matrix exercised security headers, sensitive-file paths, traversal paths, malformed public endpoints, CORS/OPTIONS behavior, health, and metrics. The local target was the Vite development server, not the final production-style Node deployment.

| Probe | Result | Interpretation |
|---|---:|---|
| `/` | 200 | Application served. |
| `/robots.txt` | 200 | Public crawler surface present. |
| `/sitemap.xml` | 200 | Public sitemap present. |
| `/api/public/healthz` | 200 | Health endpoint reachable. |
| `/api/public/metrics` | 500 | Configuration ordering defect; expected unauthorized behavior was not reached. |
| `/.env` | 403 | Direct environment-file access blocked on the dev target. |
| `/.env.bak` | 404 | No backup environment file exposed at that path. |
| `/.git/HEAD` | 403 | Direct Git metadata access blocked on the dev target. |
| `/package.json` | 200 | Development server exposes package metadata; verify production server does not. |
| `/@vite/client` | 200 | Expected Vite development asset; must never be treated as production evidence. |
| Encoded traversal paths | 404 | No path-traversal content disclosure observed in tested paths. |
| Malformed `/api/public/track` POST | 400 | Validation rejected malformed input. |
| Malformed marketing-lead POST | 403 | Origin/CSRF control rejected the request. |
| OPTIONS `/api/public/track` | 204 | Preflight behavior is present; verify allowed-origin headers in production. |

The home response included CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, and COOP headers. Because this was a development target, the production deployment must still be tested directly for equivalent headers, cache policy, source-map exposure, directory behavior, and error-page redaction.

### Cross-tenant and RLS testing

The cross-tenant specification covers public tenant pages, embed loaders, anonymous REST projections, crawler behavior, health/metrics access, and public tenant content isolation. The RLS regression specification covers anonymous inserts, spoofed user IDs, protected table reads, and execution of privileged database functions.

The attempted Playwright execution produced **4 expected passes, 3 skips, and 30 unexpected results** across the selected files. The unexpected results are not evidence of 30 vulnerabilities. Three classes of environment/test problems were observed: unseeded tenant routes, missing local ffmpeg for browser contexts, and absent Supabase URL/key variables. The RLS tests specifically failed before making the database request with `supabaseUrl is required`. The correct next gate is a dedicated seeded self-hosted Supabase run with explicit test environment validation that fails early with a clear configuration message.

## OWASP-style coverage assessment

| Risk family | Assessment | Current evidence | Status |
|---|---|---|---|
| Broken access control / IDOR | Strong code-level controls observed in owner/company membership functions and route middleware; live cross-tenant database proof incomplete. | `requireCompanyAccess`, role tests, cross-tenant spec | **Partially verified** |
| Authentication and session failures | Supabase auth middleware and route separation are present; full cookie/session hijacking and fixation testing requires seeded browser auth. | Auth middleware inspection, E2E persona suite | **Partially verified** |
| Injection / SQL injection | Supabase query builders and typed validators dominate reviewed paths; no raw SQL injection sink established in the reviewed application code. | Static sink scan, 1,280 unit tests | **No finding established** |
| Stored/reflected XSS | DOMPurify is applied after Markdown rendering; dangerous tags and common event attributes are forbidden. Regression tests for protocol, SVG, and linkify edge cases should be added. | `src/lib/markdown.ts:87-101` | **Low residual risk; add tests** |
| CSRF | Origin/referer checks are implemented and public malformed state-changing requests were rejected. Routes opting into `allowNoOrigin` must always have an independent secret/signature, especially webhook and cron paths. | `src/lib/csrf.server.ts`; local probes | **Mostly verified** |
| SSRF | Calendar read/write integrations are high-risk; healthcheck and domain verification need defense-in-depth. | Direct source inspection | **High finding** |
| File upload/path traversal | No direct user-controlled filesystem sink was found in application source; tested traversal and sensitive paths did not disclose content on dev target. Upload/storage policy still needs production verification. | Sink scan and HTTP probes | **No exploit observed; verify production** |
| RCE / command injection | No application route imports `node:child_process`, uses `eval`, `new Function`, VM execution, or equivalent direct execution. Process execution exists in test/release scripts only. | Sink scan | **No direct application RCE sink found** |
| Security misconfiguration | Tracked `.env`, dev-server source exposure, metrics 500, route warnings, and production-server boot uncertainty are material hardening issues. | Git/config/runtime evidence | **Finding** |
| Vulnerable/outdated components | Production dependency audit returned zero vulnerabilities at assessment time. | `npm audit --omit=dev` | **No audit finding** |
| Logging/monitoring failures | Metrics endpoint contains explicit zero-value instrumentation placeholders and can fail before auth. Error messages need production-safe redaction. | `metrics.ts`, local probe | **Finding** |
| Business-logic abuse/rate limits | Contract tests cover public lead throttling and fail-closed rate-limit behavior; live endpoint exhaustion and distributed Redis behavior require deployment testing. | Unit tests and rate-limit modules | **Partially verified** |
| Data integrity / backup restore | Checksum verification, table whitelist, audit logging, and admin restriction are positive controls; schema validation remains limited. | Backup modules | **Residual risk** |

## RCE, backdoor, terminal, and filesystem conclusion

The source scan found no direct application-level use of `child_process`, `exec`, `spawn`, `fork`, `eval`, `new Function`, VM execution, or equivalent command execution. The only process-execution matches were in test and release tooling, including evidence capture, release assembly, test-environment reset, and observability validation scripts. Those scripts must remain outside the production bundle and must never be exposed through an admin-triggerable route without strict authorization and audit controls.

The local HTTP probes did not retrieve `.env`, `.git/HEAD`, backup environment filenames, encoded traversal targets, or source-directory contents. The development server did expose `/package.json` and `/@vite/client`, which is normal for Vite development but must be prohibited from being treated as production behavior. There was no evidence of a public directory index, arbitrary file read, web shell, persistence mechanism, or backdoor in the reviewed source. This is a bounded conclusion, not a guarantee against compromised build infrastructure or malicious dependencies.

## Required remediation order

**First, harden outbound URL handling.** Introduce a single server-only URL policy used by iCal, CalDAV, tenant verification, deployment health checks, and any webhook-like integration. Permit only `https:` by default, allow `http:` only for an explicit development mode, reject credentials in the URL, resolve all A and AAAA records, reject loopback/private/link-local/ULA/multicast/reserved ranges, re-resolve immediately before connection where possible, disable redirects or validate every redirect target, enforce connection and total timeouts, cap response bytes, restrict methods, and validate response content types. Never send stored Basic credentials to a host that fails the policy.

**Second, make the Supabase isolation gate executable.** Add an environment preflight that validates URL, publishable key, service-role availability where required, seeded tenant IDs, and test personas before Playwright starts. Run `rls-regression.spec.ts` and `cross-tenant.spec.ts` with the Playwright runner, not Vitest, against self-hosted Supabase. Require zero unexpected results and make missing prerequisites a distinct hard failure rather than a collection of misleading test failures.

**Third, remove tracked environment configuration.** Remove `.env` from version control and history according to the repository’s secret-rotation policy, add a validated `.env.example`, rotate every value that has ever been real, and ensure deployment startup rejects malformed assignments before serving traffic. Do not print values in logs or reports.

**Fourth, repair metrics authorization ordering and error handling.** Check the bearer token before the service-role database query where possible, return a stable 401/403 for missing or invalid credentials, return a generic 503 for missing observability configuration, and ensure no stack trace or environment-specific error reaches a client. Replace zero-value observability placeholders with real counters or mark them explicitly unavailable in dashboards and release evidence.

**Fifth, improve restore and production hardening.** Validate backup snapshots against table-specific schemas and maximum row/byte limits before service-role writes; keep restore dry-run and approval-gated. Run the final HTTP probe matrix against the production artifact, check source maps and directory behavior, validate CSP and CORS from allowed and disallowed origins, and test cookie flags, session rotation, logout invalidation, CSRF, and rate limits using seeded browser personas.

## Final security gate

QUE should not receive a production security approval until **SEC-001 and SEC-002 are closed**, SEC-003 and SEC-004 are corrected, and the production-style deployment passes the HTTP hardening matrix. The current evidence supports a strong engineering baseline and no observed direct RCE/backdoor/path-traversal defect, but it does not support the stronger claim that the system is secure against cross-tenant leakage or SSRF in production.

Supporting evidence is preserved in `/tmp/que-review/security-assessment-notes.md`, `/tmp/que-review/security-http-summary.txt`, `/tmp/que-review/security-playwright-summary.json`, `/tmp/que-review/security-playwright-failures.json`, `/tmp/que-review/security-unit-rerun.log`, and `/tmp/que-review/security-sinks.txt`.
