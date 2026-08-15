# QUE Implementation Verification Report

**Prepared by:** Manus AI
**Method:** Static repository audit of source code, migrations, Docker/CI configuration, operational scripts, generated build output, and safe local checks.
**Scope limitation:** This report verifies what is present in the checked-out repository. It cannot prove the state of a deployed host, a Supabase database after migrations, external DNS/TLS, live secrets, provider configuration, or the actual production network perimeter.

> **Overall verdict:** The codebase implements a substantial portion of the documented platform, including typed server functions, authentication middleware, RLS-oriented migrations, tenant-domain verification, backup tooling, health-gated deployment scripts, and a passing local type check/build. However, several high-impact documentation claims are **only partially implemented**, depend on manual host actions, or are contradicted by the code. The clearest gaps are booking/quota atomicity, Stripe webhook idempotency, CSRF wiring, CI/release gates, and multiple broken deployment/CI command references.

## 1. Verification method and status definitions

| Status | Meaning |
|---|---|
| **Verified** | The required logic or configuration is present in the repository and static evidence supports the claim. |
| **Partially implemented** | The mechanism exists, but scope, enforcement, or a required dependency is incomplete. |
| **Not implemented / contradicted** | Repository evidence conflicts with the documented claim or a necessary element is absent. |
| **Not verifiable from repository** | The claim concerns a live deployment, external provider, database state, or run-time secret that source inspection cannot establish. |

The audit ran `npx tsc --noEmit` successfully and completed a production build successfully after installing dependencies from `package.json` without lifecycle scripts. These checks are **not lockfile-reproducible** in the current environment because Bun is unavailable and `npm ci` rejects the checked-in `package-lock.json` as inconsistent. The final type/build evidence therefore validates source compatibility with a manifest-resolved dependency tree, not an exact intended Bun lockfile environment. [1]

## 2. Executive claim register

| Area | Documented claim | Status | Repository evidence and conclusion |
|---|---|---|---|
| Runtime and stack | TanStack Start/React/Supabase application with worker and Node targets. [2] [3] | **Partially implemented** | The manifest contains TanStack Start, React, Supabase, Vite, and Node-target scripts. `build:node` and `start:node` exist, but the main deployment scripts invoke a nonexistent `start` script. [1] [24] [19] [20] |
| Container hardening | Production image runs non-root. [2] | **Verified** | The Dockerfile creates an `app` user and switches to it before exposing port 3000. [17] |
| Compose resource limits | Resource limits protect the application container. [6] | **Verified for the app compose file** | `docker-compose.yml` sets memory, CPU, PID limits, restart policy, and a health check for `web`. It does not include the full self-hosted Supabase stack described in the documentation. [18] [6] |
| Security headers | CSP nonces and security headers are applied broadly; public APIs receive a reduced safe set. [2] [6] | **Partially implemented** | Header middleware exists. Non-public responses receive CSP and headers; `/api/public/*` receives baseline headers only. The CSP still contains `'unsafe-inline'` in `script-src`, despite a code comment saying it was removed. [13] |
| Rate limiting | Sensitive authentication paths fail closed and Redis is available as a preferred limiter. [5] [6] | **Partially implemented** | Sensitive buckets fail closed, and a Redis fixed-window path exists. Non-sensitive buckets still return `ok: true` when Postgres/RPC fails, and the database cleanup still deletes old rows on **every** rate-limit call. [7] [8] [9] |
| Authentication protection | Credential flows are throttled and fail closed on limiter error. [5] | **Verified with a test bypass caveat** | `checkAuthRateLimit` returns a denial when its RPC errors. It deliberately bypasses throttling for the shared `@test.lovable.dev` test-account namespace. [8] |
| CSRF/origin controls | Cross-origin state-changing public routes are protected. [5] [6] | **Not implemented / contradicted** | A suitable `checkOrigin` helper exists, but static search found no invocation in any public POST route. The remediation wrapper explicitly says route-level imports remain a manual task. [12] [27] |
| Booking capacity correctness | Booking capacity is validated. [4] [6] | **Partially implemented** | The app performs an overlap RPC before insert and validates capacity, dates, staff, holidays, time off, and party size. However, there is no advisory lock, row lock, serializable transaction, or atomic booking RPC spanning check plus insert. Concurrent bookings can still race. [9] [10] [4] |
| Plan quota enforcement | Public bookings enforce monthly plan limits. [20] | **Partially implemented** | `createPublicBooking` calls `enforceQuota`, but the helper performs a separate count-then-insert check. The known-issues file correctly retains the TOCTOU defect as open. [9] [10] [26] |
| Webhook security | Stripe signatures and booking ownership are validated. [20] | **Verified** | Stripe signatures are constructed/verified and booking company ownership is read from the database rather than trusted from metadata. [11] [26] |
| Webhook idempotency | Duplicate delivery does not duplicate financial records. [4] [6] | **Not implemented / contradicted** | No event-id, unique constraint check, or `payment_status` guard precedes `wallet_ledger` inserts. Replayed completed/refund webhooks can repeat ledger inserts. [11] [4] |
| Cross-tenant access hardening | A shared application-layer company-access guard is used across all client-supplied company identifiers. [20] | **Partially implemented** | `company-access.ts` correctly rejects RPC errors as authorization and provides owner/member/super-admin checks. Yet 35 server-function files accept a company identifier while only 6 reference the shared guard; the “every handler” claim is not statically supported. [14] [26] |
| Tenant custom domains | DNS verification, Redis allow-list sync, ACME gating, and drift reconciliation are complete. [3] [15] | **Verified in code; live operation not verifiable** | The app verifies TXT/CNAME/HTTP methods, uses public-IP SSRF protections, mirrors verified domains to Redis, and reconciles stale allow-list entries. The OpenResty gate denies issuance when Redis cannot confirm a hostname. Real DNS, Redis, certificates, and cron scheduling require live verification. [15] [16] [3] |
| Backup and restore | Host backups are checksummed, verified, replicated, reported, and retained. [6] [21] | **Verified in scripts; live execution not verifiable** | The backup script uses `pg_dump`, gzip/header integrity checks, optional restore testing, destination checksum validation, reporting, and retention. The database migration includes a RLS-protected `backup_runs` table. Destination credentials, cron, and restore results are not available from the repository. [21] [10] |
| Atomic deployment/rollback | Host updates use backup → build → migrate → health gate → atomic swap → rollback. [2] [6] | **Partially implemented but currently broken by command drift** | `update.sh` implements the claimed sequence, but calls `bun run start`, which does not exist in `package.json`. The bootstrap systemd unit contains the same invalid command. [19] [20] [24] |
| Blue-green GitHub deploy | GHCR image deployment stages a green container and atomically swaps after health checks. [6] | **Not implemented / contradicted as committed** | The workflow contains the intended logic but references `docker-compose.template.yml`, which is absent from the repository. It cannot execute as written. [22] |
| CI quality gates | Typecheck, lint, unit tests, dependency/security scans, build, and E2E gate release. [2] [5] [6] | **Not implemented / contradicted** | CI ignores typecheck/lint/audit failures with `|| true`; gitleaks and Semgrep are advisory; test seeding is allowed to fail; CI calls an absent `scripts/smoke.sh`; and Vitest is not declared in the package manifest. [23] [24] |
| Test quality | The project has clean lint and automated unit/E2E coverage. [2] [5] | **Partially implemented** | Typecheck passed, a production build passed, and Playwright listed 288 tests locally. ESLint failed with **4,296 errors** and 15 warnings under manifest-resolved dependencies. The package has no `test` script and does not declare Vitest. A tracked test artifact records a 30-second owner-login timeout. [1] [23] [25] [29] |
| Public-bundle secret protection | No service-role key is emitted to the browser bundle. [25] | **Partially verified** | A scan found no exact `SUPABASE_SERVICE_ROLE_KEY` or `service_role` marker in `.output/public`. A generic `sb_secret_` prefix string is emitted, likely from a helper that recognizes new Supabase key formats; this scan does not prove the absence of all leaked secret values. [24] |
| Test/environment hygiene | Repository test material is private and disposable. [28] | **Partially implemented** | `.env` is tracked and contains only populated Supabase project/publishable/VITE variable names in the redacted audit; no service-role variable name was found. Tracked Playwright artifacts include test output and the prior Markdown review confirmed a snapshot reproduces shared seeded test credentials. This is unsafe hygiene if the repository or artifacts are ever distributed. [28] [29] |
| Mobile navigation | Dashboard navigation works on mobile. [6] | **Verified** | `DashboardShell` now contains a responsive Sheet/drawer trigger and renders filtered navigation links for mobile. [30] |
| Custom CSS sanitization | Tenant custom CSS is safe. [6] | **Partially implemented** | `BrandStyle` strips several dangerous constructs and restricts `url(...)` to `data:` sources, but it still injects a computed string with `dangerouslySetInnerHTML` and does not use DOMPurify. The documented “use DOMPurify” remediation is not the implementation. [31] |
| CMS Markdown sanitization | CMS Markdown is sanitized before rendering. [6] | **Verified** | The CMS preview uses `renderMarkdown` from the central Markdown helper, which imports and uses DOMPurify. [32] [33] |
| Client-side direct DB reads | All data access goes through server-function wrappers. [6] | **Partially implemented** | Static search found a remaining direct browser `supabase.from("companies")` call in the dashboard-domain route. This is much narrower than the earlier broad finding, but the absolute claim is not satisfied. [34] |

## 3. High-priority discrepancies

### 3.1 Booking and quota controls are checks, not transactions

The booking flow demonstrates significant validation work: it verifies the company, service, staff member, notice window, capacity, holidays, time off, questions, and service caps before inserting a booking. [9] The overlap helper aggregates existing bookings, but both the RPC and application flow are read-then-write operations. The repository contains no evidence of an advisory lock, `SELECT … FOR UPDATE` lock for this path, serializable transaction, or single database function that performs both the availability decision and insert atomically. [9] [10]

The same pattern exists in quota enforcement. The public booking handler invokes a plan-limit check, which is a real improvement over an unauthenticated unlimited path, but `enforceQuota` separately reads the subscription/plan and counts table rows before the later insert. [9] [10] The repository’s own issue ledger still describes this as open. [26]

**Required fix:** move booking capacity and quota admission to a transactional PostgreSQL RPC/SQL function. It should acquire a deterministic advisory lock or lock the relevant staff/slot/subscription record, re-check capacity/quota inside the transaction, insert once, and return an idempotent result. This should be covered by a concurrent test, not only sequential E2E coverage.

### 3.2 Payment webhooks authenticate correctly but do not deduplicate

The Stripe handler has two important controls: it verifies the Stripe signature and reads the booking’s authoritative company from the database instead of trusting an attacker-controlled metadata field. [11] Those claims are implemented.

The handler still lacks a durable idempotency barrier. It can update a booking and insert an `earning` ledger row for every `checkout.session.completed` delivery, or insert a refund ledger row for each repeated refund delivery. [11] No event ID is recorded and no unique conflict target is used. This directly confirms the scalability/security documentation’s replay-risk concern. [4]

**Required fix:** store and uniquely constrain the Stripe event ID or enforce a unique ledger key such as `(provider, external_ref, kind)`, then make duplicate inserts harmless with `ON CONFLICT DO NOTHING` and an explicit status transition guard.

### 3.3 CSRF protection is a library, not an enforced control

`csrf.server.ts` is a reasonable origin/referer policy utility. It distinguishes same-origin, allow-listed origins, server-to-server routes, and a specific permissive mode. [12] However, no public POST route invokes it, and the remediation script explicitly identifies this wiring as pending manual work. [27]

**Required fix:** apply `checkOrigin` to browser-originating public writes such as lead capture, newsletter subscriptions, and tracking; preserve `allowNoOrigin` only on routes that separately enforce a webhook signature or shared secret. Add negative tests for hostile origin, missing origin, valid same-origin, and valid signed server-to-server requests.

### 3.4 CI and deployment documents overstate executable release readiness

The repository contains robust-looking deployment mechanics, but command drift breaks critical paths. `update.sh` and the generated systemd service call `bun run start`; the manifest contains only `start:node`, not `start`. [19] [20] [24] The GitHub blue-green workflow similarly references an absent compose template. [22]

CI is also not a reliable gate as documented. It explicitly suppresses typecheck, lint, and dependency-audit failures, treats secret scanning and SAST as advisory, allows seeding to fail, and invokes a missing `scripts/smoke.sh` rather than the existing `scripts/ops/smoke.sh`. [23] The current manifest lacks both a `test` script and a declared Vitest dependency, while lint currently fails with thousands of errors under a manifest-resolved install. [1] [23] [25]

**Required fix:** make package scripts canonical; update every script/workflow to use them; add the missing compose template or remove the workflow; replace `|| true`/advisory handling with policy-approved gates; declare/pin every test runner; and eliminate the missing CI path.

## 4. What is genuinely implemented and worth preserving

The repository is not merely documentation. Several important mechanisms are present and should be retained while the gaps are closed.

| Capability | Evidence |
|---|---|
| Non-root application image and constrained app Compose service | Dockerfile switches to `USER app`; Compose adds CPU/memory/PID limits and health checks. [17] [18] |
| Auth middleware with token validation and request-scoped Supabase client | `requireSupabaseAuth` requires a Bearer token, calls `getClaims`, and provides scoped client/user context. [35] |
| Sensitive auth limiter failure handling | Sensitive buckets are fail-closed, the auth limiter returns a temporary denial on RPC errors, and a Redis path is available. [7] [8] [9] |
| Tenant-domain and edge TLS design | DNS method verification, SSRF guard, Redis allow-list sync/reconciliation, and edge Redis failure-closed certificate gating are all present. [15] [16] |
| Backup script mechanics | Database dump, checksum, optional restore test, multi-destination verification, app reporting, local retention, and remote cleanup are implemented. [21] |
| Header middleware | Core headers, CSP nonce generation, baseline public API headers, and body nonce injection are implemented. [13] |
| Mobile dashboard navigation | Mobile Sheet navigation has been added rather than leaving the desktop-only nav hidden on small screens. [30] |
| CMS Markdown sanitizer | The shared Markdown utility uses DOMPurify and is used by the CMS preview path. [32] [33] |

## 5. Claims that require live-environment verification

The following claims cannot be responsibly marked verified from this Git repository alone. The code may support them, but real host state must be tested.

| Claim | Why source inspection is insufficient | Minimum live evidence |
|---|---|---|
| Kong, Supavisor, Postgres, Prometheus, Grafana, and Sentry exposure | The full production Compose/host firewall configuration is not committed as an executable deployment state. Remediation scripts are host actions. [27] | External port scan from an independent network, authenticated endpoint probes, and host bind/firewall output. |
| Secret-file permissions and secret rotation | The repo has remediation instructions but cannot disclose or prove host file modes and rotation. [27] | Redacted host permission audit, rotation record, and provider-side revocation confirmation. |
| `FUNCTIONS_VERIFY_JWT` and Kong CORS | Environment values and live Kong configuration are absent from the application repository. [27] | Deployed config evidence and negative endpoint/CORS tests. |
| Backup cadence and restore recovery | Backup/restore scripts exist, but destination access, cron jobs, and restore results are outside the repo. [21] | Scheduled-job evidence, last successful checksum, and a dated staging restore drill. |
| TLS/SNI, ACME, DNS, and allow-list reconciliation | The code and edge assets exist, but certificates and real DNS/Redis are external. [15] [16] | Domain-verification test, Redis reconciliation metrics, certificate inspection, and an SNI negative test. |
| RLS at the deployed database | Migrations contain RLS policies, but the database may not have every migration applied. | Migration version, Supabase linter output, and persona-based cross-tenant negative tests against staging/production. |

## 6. Recommended remediation sequence

| Order | Work item | Why it comes first | Acceptance evidence |
|---|---|---|---|
| 1 | Replace booking/quota read-then-write logic with one transactionally serialized database operation. | Prevents overbooking and plan-limit overrun, both direct business-integrity failures. | Parallel booking/quota test that admits only valid requests. |
| 2 | Add webhook event/ledger idempotency. | Prevents duplicate financial entries on normal provider retries. | Repeated identical webhook event leaves one ledger record. |
| 3 | Wire CSRF/origin enforcement into every applicable public write route. | The policy utility exists but is presently unused. | Route-level hostile-origin tests and documented exceptions. |
| 4 | Repair release mechanics: `start`/`start:node`, CI smoke path, and missing deploy template. | Current documented deployment/CI paths cannot all execute as committed. | Dry-run workflow and host command test from a clean checkout. |
| 5 | Turn CI into a genuine gate and align the docs. | Documentation presently claims stronger gates than the workflow enforces. | No suppressed critical checks; declared test tools; green type/lint/test/build/E2E gate. |
| 6 | Move rate-limit cleanup out of the hot request path and define explicit failure policy for each bucket. | The every-request `DELETE` persists and non-sensitive buckets still fail open. | Cleanup cron migration plus load test under database failure. |
| 7 | Complete authorization-guard adoption review. | The common helper is sound, but broad adoption is not established. | Static rule/code review plus cross-tenant negative tests for each `companyId` handler. |
| 8 | Run an external operational verification pack. | Source code cannot prove port closure, secrets, TLS, backup recovery, or production RLS. | Dated redacted evidence attached to a release/environment register. |

## 7. Final assessment

The documented system is **substantially more implemented than a roadmap-only repository**. Security middleware, tenant-domain mechanics, backup scripts, operational scripts, deployment state machinery, and broad application functionality are present. The passing static type check and production build confirm that the source is buildable under a manifest-resolved local environment. [1]

Nevertheless, the documentation should not claim release readiness or full remediation until the code-level gaps are closed and the host-level claims are independently verified. The most important correction is conceptual: **a script that could remediate a host is not evidence that the host is remediated**, and a validation check that precedes a write is not atomic enforcement. The next engineering sprint should prioritize transactional booking/quota admission, webhook idempotency, CSRF wiring, and executable CI/deployment paths before expanding feature scope.

## References

[1]: ./package.json "Package manifest"
[2]: ./README.md "QUE README"
[3]: ./.lovable/plan.md "Implementation plan"
[4]: ./SCALABILITY.md "Scalability analysis"
[5]: ./ANALYSIS.md "Blue-team analysis"
[6]: ./IMPROVEMENT.md "Comprehensive improvement plan"
[7]: ./src/lib/rate-limit.server.ts "Rate-limit implementation"
[8]: ./src/lib/auth-protection.functions.ts "Authentication rate-limit implementation"
[9]: ./src/lib/booking.functions.ts "Public booking implementation"
[10]: ./supabase/migrations/20260627033500_public_booking_rls_rpc.sql "Booking overlap database functions"
[11]: ./src/routes/api/public/webhook.stripe.ts "Stripe webhook handler"
[12]: ./src/lib/csrf.server.ts "CSRF/origin helper"
[13]: ./src/start.ts "Request security-header middleware"
[14]: ./src/lib/company-access.ts "Company access guard"
[15]: ./src/lib/tenant-domain-verifier.server.ts "Tenant domain verifier"
[16]: ./ops/edge/lua/allow_domain.lua "OpenResty domain allow-list gate"
[17]: ./Dockerfile "Application Dockerfile"
[18]: ./docker-compose.yml "Application Docker Compose configuration"
[19]: ./scripts/deploy/update.sh "Atomic update script"
[20]: ./scripts/deploy/deploy-ubuntu.sh "Host bootstrap script"
[21]: ./scripts/backup/backup-sync.sh "Backup synchronization script"
[22]: ./.github/workflows/deploy.yml "Blue-green deployment workflow"
[23]: ./.github/workflows/ci.yml "Continuous-integration workflow"
[24]: ./package.json "Package manifest and scripts"
[25]: ./SHIPPING_CHECKLIST.md "Shipping checklist"
[26]: ./BUGS.md "Known bugs and issue ledger"
[27]: ./scripts/remediate/remediate-infra-critical.sh "Critical infrastructure remediation wrapper"
[28]: ./CREDS.md "Seeded test-credential policy"
[29]: ./tests/.artifacts/results/e2e-auth-owner-can-sign-in-and-reach-dashboard-chromium/error-context.md "Tracked Playwright timeout artifact"
[30]: ./src/components/dashboard-shell.tsx "Dashboard shell"
[31]: ./src/components/brand-style.tsx "Tenant custom-style component"
[32]: ./src/routes/_authenticated/dashboard.cms.tsx "CMS editor and preview"
[33]: ./src/lib/markdown.ts "Markdown sanitizer"
[34]: ./src/routes/_authenticated/dashboard.domains.tsx "Dashboard domains route"
[35]: ./src/integrations/supabase/auth-middleware.ts "Authentication middleware"
