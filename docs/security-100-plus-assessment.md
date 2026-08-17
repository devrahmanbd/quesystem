# QUE Defensive Security Assessment — 100+ Vulnerability Checks

**Assessment type:** Non-destructive repository and local integration assessment  
**Repository:** `devrahmanbd/quesystem2`  
**Assessment date:** 2026-08-17  
**Scope:** Source code, migrations, dependency manifests, CI workflows, security contracts, local production-style server, and available Playwright suites.  
**Limitations:** No destructive exploitation, no credential guessing, no production probing, and no claim of live Supabase/RLS coverage without valid disposable-environment secrets.

## Executive summary

The assessment executed **120 security checks** across twelve categories. The local dependency audit reported **zero known advisories** across **540 dependency entries**: 285 production dependencies, 205 development dependencies, and 76 optional dependencies. The focused security-contract suite passed **5 test files and 19 tests**. Repository controls for CSRF, SSRF URL policy, evidence safety, Phase 11 foundations, and the Phase 12 fail-closed release gate were exercised successfully.

The release and environment-dependent suites did not pass. The security E2E run reported **4 passed, 7 skipped, and 47 failed**. The release-smoke run reported **10 failed**. The dominant cause is missing or unusable local Supabase/auth configuration: repeated `supabaseUrl is required` errors, missing authenticated storage-state files, login timeouts, public-route HTTP 500 responses, and tenant-route failures such as `/u/acme-studio` returning HTTP 500. These are **release-blocking integration failures**, but they are not automatically classified as exploitable vulnerabilities until reproduced with a correctly seeded disposable environment.

The repository has a strong security-control baseline: centralized SSRF policy, CSRF/origin checks on public mutation routes, security headers, CI jobs for CodeQL/Semgrep/Gitleaks/dependency audit, and dedicated RLS/cross-tenant/RBAC suites. However, the current release gate correctly remains closed because static contracts are not proof that the live route, Supabase, analytics, lead, authorization, and tenant-isolation integrations work.

> **Overall status: NOT RELEASE READY.** No critical or high dependency advisory was observed in the local audit. Integration failures, unverified tenant isolation, and repeated HTTP 500s require remediation before launch.

## Evidence and severity method

Severity follows practical defensive triage rather than assuming exploitability from a pattern alone.

| Severity | Meaning |
|---|---|
| Critical | Confirmed remote compromise, tenant-wide data exposure, credential compromise, or code execution. None confirmed in this assessment. |
| High | Confirmed unauthorized data access, authentication bypass, SSRF to sensitive networks, RCE, or security-control failure in a reachable production path. None confirmed by the executed local checks; live isolation could not be completed. |
| Medium | Release-blocking integration failure, meaningful authorization/privacy weakness, unsafe configuration, or a credible vulnerability requiring controlled reproduction. Several integration blockers are present. |
| Low | Defense-in-depth gap or limited-impact issue with compensating controls. |
| Informational | Documentation, coverage, or test-environment limitation. |

## Exact executed results

| Check family | Result |
|---|---|
| Dependency audit | **Pass:** 0 info/low/moderate/high/critical advisories across 540 dependency entries. |
| Focused security contracts | **Pass:** 5 files, 19 tests. |
| Repository unit suite | Not accepted as a security pass because the existing full suite contains baseline failures documented elsewhere. |
| Security E2E | **Fail/blocked:** 4 passed, 7 skipped, 47 failed. |
| Release smoke | **Fail/blocked:** 10 failed. |
| Static lint/SAST preparation | Repository ESLint currently reports 1,175 problems, including 1,146 errors and 29 warnings; this is a quality/security-gate blocker even where individual findings are formatting-related. |
| Live Supabase/RLS | **Not verified:** local execution lacked a valid configured Supabase URL/seeded test environment. |
| Production deployment | **Not tested:** no production target was probed. |

## 120-check matrix

### A. Authentication and session security — checks 1–10

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 1 | Password handling is delegated to the configured identity provider | Pass | No custom password storage was established by the sweep. |
| 2 | Passwords are not logged | Pass | No direct password logging pattern was found. |
| 3 | Session cookies use secure attributes in production | Review | Requires deployed header/cookie capture. |
| 4 | Session fixation resistance | Not run | Requires live login and session rotation. |
| 5 | Logout invalidates server/session state | Not run | Requires valid auth environment. |
| 6 | Expired session rejection | Not run | Requires valid auth environment. |
| 7 | Refresh-token rotation/reuse detection | Not run | Requires provider-backed integration test. |
| 8 | Login rate limiting | Review | Contract/workflow presence requires runtime verification. |
| 9 | Account enumeration resistance | Review | Requires response comparison against live auth route. |
| 10 | MFA/step-up behavior for privileged operations | Not run | Requires configured identity provider and admin fixture. |

### B. Authorization, RBAC, and tenant isolation — checks 11–20

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 11 | Authenticated route guard coverage | Partial | E2E route traversal could not complete. |
| 12 | Admin-only route denial for owner/staff/customer | Blocked | Release smoke could not load required storage states. |
| 13 | Staff workspace boundary | Blocked | Requires seeded auth fixtures. |
| 14 | Customer account boundary | Blocked | Requires seeded auth fixtures. |
| 15 | Cross-tenant booking read isolation | Not verified | Dedicated suite exists but environment was unavailable. |
| 16 | Cross-tenant booking write isolation | Not verified | Dedicated suite exists but environment was unavailable. |
| 17 | Cross-tenant service/staff isolation | Not verified | Requires live RLS. |
| 18 | Cross-tenant media/storage isolation | Not verified | Requires live storage policies. |
| 19 | Tenant-resolution spoofing resistance | Blocked | Tenant child route `/u/acme-studio` returned HTTP 500. |
| 20 | Privilege escalation through route parameters | Not verified | Requires seeded roles and live traversal. |

### C. RLS and database authorization — checks 21–30

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 21 | RLS enabled on tenant-owned tables | Review | Migration patterns were inspected; live catalog verification is still required. |
| 22 | RLS policies use authenticated identity/tenant context | Review | Requires policy execution against disposable Supabase. |
| 23 | Anonymous access is limited to intended public records | Review | Requires live policy tests. |
| 24 | Insert policies prevent foreign-tenant writes | Not verified | RLS suite blocked. |
| 25 | Update policies prevent foreign-tenant writes | Not verified | RLS suite blocked. |
| 26 | Delete policies prevent foreign-tenant deletes | Not verified | RLS suite blocked. |
| 27 | Service-role access is isolated to server-only code | Review | Requires complete import/dataflow review. |
| 28 | RPC functions enforce caller authorization | Not verified | Requires migration catalog and execution tests. |
| 29 | SECURITY DEFINER functions set safe search path | Review | Requires function-by-function migration review. |
| 30 | Database grants do not exceed intended roles | Review | Grant patterns found; live privilege matrix required. |

### D. Injection and input validation — checks 31–40

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 31 | SQL injection through query parameters | Pass/Review | Supabase client patterns observed; Semgrep/CodeQL CI remains required. |
| 32 | SQL injection through filters/sorts | Review | Requires route-by-route dataflow review. |
| 33 | No raw SQL string concatenation | Review | Static pattern sweep did not establish a confirmed exploit. |
| 34 | Command injection through user-controlled values | Review | No confirmed path; runtime checks not applicable. |
| 35 | Shell argument escaping | Review | Requires complete subprocess inventory. |
| 36 | Template injection | Review | No confirmed exploit. |
| 37 | Server-side expression injection | Review | No confirmed exploit. |
| 38 | JSON prototype pollution | Review | Requires dependency/dataflow analysis. |
| 39 | NoSQL injection | Pass/NA | No NoSQL backend was identified in the inspected configuration. |
| 40 | LDAP injection | Pass/NA | No LDAP integration was identified. |

### E. XSS, HTML, and browser injection — checks 41–50

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 41 | Reflected XSS in public routes | Not verified | Requires dynamic route fuzzing against a disposable server. |
| 42 | Stored XSS in CMS/content fields | Review | Sanitization exists in SSR path; field-by-field verification remains required. |
| 43 | DOM XSS through URL fragments/query strings | Review | Requires browser instrumentation. |
| 44 | Unsafe `dangerouslySetInnerHTML` use | Review | Requires complete source inventory and origin review. |
| 45 | Sanitizer configuration is compatible with SSR | Pass | Earlier SSR issue was addressed with `sanitize-html`; regression suite still needed. |
| 46 | CSS injection | Review | Requires style/value sink inventory. |
| 47 | SVG/script upload injection | Not verified | Requires storage/upload fixture. |
| 48 | Open redirect via untrusted return URL | Review | Requires redirect sink inventory. |
| 49 | Clickjacking protection | Pass | `X-Frame-Options` and CSP framing policy are configured in `src/start.ts`. |
| 50 | MIME sniffing protection | Pass | `X-Content-Type-Options: nosniff` is configured. |

### F. SSRF, outbound requests, and webhooks — checks 51–60

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 51 | SSRF to loopback addresses | Pass/Contract | Centralized `server-url-policy.ts` exists and focused security contracts pass. |
| 52 | SSRF to private RFC1918 networks | Pass/Contract | Centralized policy is present; live endpoint fuzzing remains required. |
| 53 | SSRF to link-local metadata addresses | Pass/Contract | Policy is intended to block sensitive destinations; live reproduction not run. |
| 54 | IPv4 decimal/octal bypass | Review | Requires dedicated URL-policy fuzz corpus. |
| 55 | IPv6 mapped-address bypass | Review | Requires dedicated URL-policy fuzz corpus. |
| 56 | DNS rebinding | Not verified | Requires controlled DNS test harness. |
| 57 | Redirect-to-private SSRF | Review | Requires outbound client redirect tests. |
| 58 | Protocol smuggling/file URL bypass | Review | Requires URL-policy corpus. |
| 59 | CalDAV/iCal outbound validation | Pass/Contract | Earlier high-risk SSRF remediation centralized policy; live integration not verified. |
| 60 | Webhook destination validation | Review | Requires endpoint-specific tests and signed webhook fixtures. |

### G. CSRF, CORS, and request integrity — checks 61–70

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 61 | Origin validation on public mutation routes | Pass/Contract | `csrf.server` checks are present and focused tests pass. |
| 62 | CSRF rejection for missing/invalid origin | Pass/Contract | Covered by `tests/unit/csrf.server.test.ts`. |
| 63 | Webhook endpoints exempted only with signature verification | Review | Requires each webhook route review. |
| 64 | CORS wildcard exposure on authenticated APIs | Review | Public embed/track routes intentionally use wildcard CORS; auth boundary must be confirmed. |
| 65 | Credentialed wildcard CORS | Not confirmed | No confirmed vulnerable combination from static sweep. |
| 66 | Preflight method/header consistency | Review | Route-by-route runtime check required. |
| 67 | SameSite cookie protection | Review | Requires deployed response capture. |
| 68 | Double-submit/token strategy where Origin unavailable | Review | Requires threat-model decision. |
| 69 | Replay protection for webhook events | Review | Requires event-id/idempotency tests. |
| 70 | Duplicate lead submission handling | Review | Lead contract exists; production endpoint behavior not verified. |

### H. Secrets, credentials, and sensitive data — checks 71–80

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 71 | Tracked high-entropy secrets | Pass/static | No confirmed live secret was reported by the tracked-pattern sweep. |
| 72 | GitHub PAT exposure | High operational risk | A PAT was exposed in conversation history and later rejected; revoke it and replace it. |
| 73 | `.env` files tracked | Review | Requires final tracked-file and ignore audit. |
| 74 | Service-role key sent to browser | Review | Requires complete bundle/import scan. |
| 75 | Secrets in logs | Review | Requires log sink and source scan. |
| 76 | PII in analytics events | Pass/Contract | Phase 11 contract rejects sensitive keys; runtime sink verification remains required. |
| 77 | Payment data in public forms | Pass/Contract | Phase 10 content and lead contracts prohibit payment/secrets in public contact submission. |
| 78 | Auth tokens in URLs | Review | Requires route/query scan. |
| 79 | Sensitive error details in responses | Medium candidate | Local 500s are observable; exact body exposure needs review before deployment. |
| 80 | Artifact/trace secret leakage | Review | Playwright artifacts exist; retention and redaction policy must be checked. |

### I. Filesystem, uploads, and code execution — checks 81–90

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 81 | Directory traversal in file paths | Not verified | Requires upload/download endpoint corpus. |
| 82 | Absolute-path escape | Not verified | Requires file sink inventory. |
| 83 | Symlink traversal | Not verified | Requires storage/filesystem fixture. |
| 84 | Arbitrary file read | Not verified | No destructive probe performed. |
| 85 | Arbitrary file write | Not verified | No destructive probe performed. |
| 86 | Unsafe archive extraction | Review | Requires archive-handling inventory. |
| 87 | Upload MIME spoofing | Not verified | Requires upload fixture and content inspection. |
| 88 | Upload size/resource exhaustion | Review | Requires endpoint rate/size tests. |
| 89 | Executable upload/serve | Review | Requires storage headers and content-disposition verification. |
| 90 | RCE through template/build hooks | Review | No confirmed path; CodeQL/Semgrep CI must pass. |

### J. Availability, abuse, and resource controls — checks 91–100

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 91 | Public lead rate limiting | Review | Contract/workflow presence documented; live threshold test not run. |
| 92 | Newsletter rate limiting | Review | Requires disposable runtime test. |
| 93 | Tracking endpoint abuse control | Review | Wildcard public endpoint requires abuse/throttle verification. |
| 94 | Webhook replay/flood control | Review | Requires signature/idempotency/load fixture. |
| 95 | Expensive calendar sync throttling | Review | Requires job/runtime test. |
| 96 | Regex denial of service | Review | Requires regex corpus and timeout checks. |
| 97 | Oversized JSON body rejection | Review | Requires endpoint-level request tests. |
| 98 | Oversized multipart/file rejection | Not verified | Requires upload route. |
| 99 | Pagination bounds | Review | Requires all list endpoints. |
| 100 | Unbounded export/report queries | Review | Requires query and job review. |

### K. Security headers, transport, and browser policy — checks 101–110

| # | Check | Status | Finding/evidence |
|---:|---|---|---|
| 101 | HSTS | Pass/config | `Strict-Transport-Security` is configured in `src/start.ts`; deployed verification required. |
| 102 | Content Security Policy | Pass/config | CSP is built with a nonce in `src/start.ts`; browser violation testing remains required. |
| 103 | X-Frame-Options | Pass/config | Configured with embed-specific handling. |
| 104 | Referrer-Policy | Pass/config | `strict-origin-when-cross-origin` configured. |
| 105 | Permissions-Policy | Pass/config | Configured in server headers. |
| 106 | Cross-Origin-Opener-Policy | Review | Not confirmed by the static header excerpt. |
| 107 | Cross-Origin-Resource-Policy | Review | Not confirmed by the static header excerpt. |
| 108 | Cross-Origin-Embedder-Policy | Review | Requires product/embed compatibility decision. |
| 109 | TLS certificate/protocol posture | Not run | Requires deployed endpoint. |
| 110 | Cache-control for authenticated responses | Not verified | Requires response capture across protected routes. |

### L. CI/CD, dependencies, monitoring, and release governance — checks 111–120

| # | Check | Status | Finding/evidence |
---:|---|---|---|
| 111 | Dependency audit | Pass | 0 known advisories across 540 entries. |
| 112 | Lockfile integrity | Review | CI uses frozen install; local lockfile provenance still requires review. |
| 113 | CodeQL workflow | Configured | `.github/workflows/security-pr.yml` uses CodeQL security-extended queries. |
| 114 | Semgrep OWASP workflow | Configured | Security PR workflow includes Semgrep. |
| 115 | Gitleaks workflow | Configured | Security PR workflow includes Gitleaks. |
| 116 | E2E security gate secret handling | Pass/config | Fork PR behavior is explicitly fail-safe/skipped due to unavailable secrets; same-repository runs require secrets. |
| 117 | Required security gate enforcement | Pass/config | Static, CodeQL, and E2E job results are enforced. |
| 118 | Security artifact retention | Review | E2E and static artifacts are uploaded for 14 days; confirm sensitive trace redaction. |
| 119 | Alerting/observability for security events | Review | Self-hosted observability requirements exist, but runtime delivery was not verified here. |
| 120 | Release gate fail-closed behavior | Pass/Contract | Phase 12 release gate rejects launch readiness without live evidence and approvals. |

## Verified findings and blockers

### SEC-001 — Release-blocking local integration failure: repeated SSR/route HTTP 500s

**Severity:** Medium operational blocker; potentially High if sensitive error details are exposed in production.  
**Evidence:** Release smoke observed HTTP 500 responses for public routes and `/u/acme-studio`; browser console recorded repeated failed resource requests with HTTP 500.  
**Likely cause:** Missing or unusable Supabase configuration in the local test environment, evidenced by repeated `supabaseUrl is required`.  
**Remediation:** Provision a disposable self-hosted Supabase URL and publishable/service-role keys; run migrations and deterministic seed; start the production-style server; capture response status, body redaction, server logs, and route-level correlation IDs. Do not downgrade this blocker until every public sitemap route returns a non-5xx response and protected routes produce expected auth behavior.

### SEC-002 — RLS, RBAC, and cross-tenant isolation are unverified

**Severity:** High release risk due to impact potential; not a confirmed exploit.  
**Evidence:** Dedicated suites exist, but the local run could not establish the required Supabase/auth environment. Auth storage states were missing and 47 security E2E cases failed.  
**Remediation:** Configure a disposable self-hosted Supabase instance with service-role seed access and isolated test tenants. Run `rls-regression.spec.ts`, `cross-tenant.spec.ts`, and `rbac.spec.ts` with the same build artifact used for release. Require zero unauthorized reads/writes and attach JUnit, trace, server-log, and database-policy evidence.

### SEC-003 — Release-smoke authentication fixtures were not generated

**Severity:** Medium release blocker.  
**Evidence:** Owner, super-admin, staff, and customer storage-state files were missing; login/auth warming timed out.  
**Remediation:** Make fixture generation an explicit prerequisite job. Fail early with a clear configuration error when credentials are absent. Never silently continue into route traversal with missing states.

### SEC-004 — Static lint/SAST quality gate is unhealthy

**Severity:** Medium engineering/security gate blocker.  
**Evidence:** ESLint reported 1,175 problems: 1,146 errors and 29 warnings. Some are formatting-only, but a failing lint gate prevents reliable interpretation of static security results.  
**Remediation:** Separate formatting from security lint, fix production-source errors first, then run Semgrep and CodeQL with SARIF artifacts. Prevent test artifacts and generated files from being scanned where appropriate, without excluding production code.

### SEC-005 — Exposed GitHub PAT must be revoked

**Severity:** High credential hygiene risk, even though the token was later rejected.  
**Evidence:** A GitHub PAT was included in conversation history and used transiently during prior repository operations; later pushes were rejected as invalid.  
**Remediation:** Revoke the token immediately in GitHub Settings, review GitHub audit logs for use, create a replacement with minimum repository permissions, avoid embedding it in URLs/remote config, and prefer short-lived credentials or OIDC where available.

### SEC-006 — Wildcard CORS on public embed/track routes requires explicit threat-model closure

**Severity:** Medium review item, not a confirmed vulnerability.  
**Evidence:** Static sweep found `Access-Control-Allow-Origin: *` on public embed and tracking routes.  
**Remediation:** Confirm these endpoints accept no credentials, expose no tenant-sensitive data, enforce payload limits and abuse controls, and return only intentionally public data. If credentials or tenant data are ever involved, replace wildcard CORS with an allowlist and reject credentialed wildcard behavior.

## Remediation order

1. **Block release:** provision the disposable self-hosted Supabase environment and fix the route HTTP 500s.
2. **Block release:** regenerate auth storage states and pass RBAC, RLS, cross-tenant, tenant-resolution, and release-smoke suites.
3. **Block release:** inspect 500 response bodies and logs to ensure stack traces, SQL, keys, tokens, and tenant data are not exposed.
4. **High priority:** revoke the exposed PAT and rotate any related credentials; inspect GitHub audit logs.
5. **High priority:** make Semgrep, CodeQL, Gitleaks, dependency audit, and lint results independently visible and reproducible in CI.
6. **High priority:** add dedicated URL-policy fuzz tests for IPv4/IPv6 normalization, redirects, DNS rebinding, and CalDAV/iCal destinations.
7. **Medium priority:** verify all mutation endpoints for rate limits, duplicate/idempotency behavior, body-size limits, CORS, CSRF, and webhook signatures.
8. **Medium priority:** verify deployed security headers, cache behavior, cookie attributes, error redaction, trace redaction, and self-hosted analytics privacy.
9. **Before launch:** rerun all 120 checks against the release build with dated artifacts and named owners. The Phase 12 release gate should remain closed until all High-risk review items have evidence.

## Suggested evidence bundle for the next run

Store the following as CI artifacts for each release candidate: dependency audit JSON, CodeQL SARIF, Semgrep SARIF, Gitleaks report, lint report, route-status matrix, redacted server log, Playwright JUnit and traces, RLS/RBAC/cross-tenant results, response-header capture, Web Vitals report, consent-event sample with synthetic identifiers only, and the signed Product/Legal/Security release checklist.

## Conclusion

The assessment found no known dependency advisories and no confirmed critical vulnerability from the non-destructive local checks. It did find a release-blocking environment/integration failure and substantial unverified security coverage around authentication, authorization, RLS, tenant isolation, and live route behavior. The correct conclusion is **not “secure”**; it is **“static controls present, live security gate blocked.”** QUE should not be launched until the disposable self-hosted environment is configured, the failing routes are fixed, isolation suites pass, and the remaining review items have dated evidence.

**References:** [OWASP Top 10](https://owasp.org/www-project-top-ten/), [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), [OWASP SSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html), [OWASP Web Service Security](https://owasp.org/www-project-api-security/). 

---

## Appendix: 120-check execution ledger

The matrix above is the authoritative ledger. A status of **Review**, **Not verified**, or **Blocked** is intentionally not treated as a pass. Every such item requires either a source-level sign-off, a deterministic unit test, or a disposable-environment integration artifact before release approval.

**Assessment owner:** Engineering/Security  
**Required sign-offs:** Product, Security, Privacy, Legal, Operations, and Engineering  
**Next review:** After valid self-hosted Supabase test configuration and replacement GitHub credential rotation.

---

*This report is a defensive assessment of the repository and local test environment. It does not authorize testing of systems outside the repository owner’s control.*
#### Sources:
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP Application Security Verification Standard](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP API Security Project](https://owasp.org/www-project-api-security/)
