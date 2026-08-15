# Core Security Remediation Report

**Repository:** `quesystem2`
**Prepared by:** Manus AI
**Status:** Implementation and static validation complete; external environment verification remains a release prerequisite.

## Executive conclusion

The eight-item remediation sequence has been implemented in the repository, with executable migrations, server changes, unit coverage, corrected release mechanics, and a deployment evidence register. The completed work removes the known application-layer race conditions, makes Stripe webhook processing replay-safe, applies a default same-origin policy to public write routes, and changes the self-host profile so that only the edge service publishes public ports.

> **Release decision:** The codebase is suitable to proceed to a controlled staging deployment. It is **not yet eligible for an unconditional production approval** because source-only validation cannot prove external port closure, live TLS issuance, backup restoration, production RLS behavior, or real provider webhook delivery.

| Work item | Implementation outcome | Primary evidence | Status |
|---|---|---|---|
| 1. Booking and quota atomicity | Booking admission is serialized inside a single PostgreSQL RPC using advisory locks, quota validation, slot capacity validation, and insertion in one transaction. | `supabase/migrations/20260814090000_core_booking_admission.sql`; `src/lib/booking.functions.ts` | Implemented; staging concurrency execution required. |
| 2. Webhook idempotency | Inbound events are claimed before processing; completion/failure is persisted; wallet ledger writes use a provider/kind/external-reference uniqueness boundary. | `supabase/migrations/20260814091000_webhook_idempotency.sql`; `src/routes/api/public/webhook.stripe.ts` | Implemented; live replay execution required. |
| 3. CSRF/origin enforcement | Every applicable public write handler now calls the shared origin policy. Same-origin is the default; narrowly justified server-to-server and telemetry exceptions are explicit. | `src/lib/csrf.server.ts`; public API routes; `tests/unit/csrf.server.test.ts` | Implemented and unit-tested. |
| 4. Release mechanics | Node start commands, smoke procedure, and the blue-green Compose template are present and aligned. | `package.json`; `scripts/ops/smoke.sh`; `docker-compose.template.yml` | Implemented; clean-host smoke execution required. |
| 5. CI blocking gates | Previously suppressed checks were removed; unit tests are declared; audit, type, lint, test, E2E, and smoke steps are intended as release gates. | `.github/workflows/ci.yml`; `package.json` | Implemented; hosted CI run required. |
| 6. Rate-limit maintenance | Hot-path cleanup was removed; the rate-limit policy takes an explicit failure mode and the database migration schedules periodic cleanup where `pg_cron` is available. | `supabase/migrations/20260814093000_rate_limit_maintenance.sql`; `src/lib/rate-limit.server.ts` | Implemented; database-failure/load verification required. |
| 7. Authorization adoption review | A repeatable static audit, review report, and fail-closed helper unit test were added. High-risk alternate authorization patterns remain explicitly listed for targeted environment-backed negative tests. | `scripts/ops/audit-company-access.sh`; `AUTHORIZATION_ADOPTION_REVIEW.md`; `tests/unit/company-access.test.ts` | Review framework complete; final per-handler negative test coverage remains required. |
| 8. External operational verification | A dated, operator-executable verification register covers network closure, TLS, RLS, concurrency, replay, origin policy, maintenance, backups, release mechanics, and secrets. | `ops/selfhost/OPERATIONAL_VERIFICATION_REGISTER.md` | Ready for execution in staging/production. |

## Architectural and deployment boundary

The self-host profile isolates the app and Redis on an internal network and exposes only the OpenResty edge on ports 80 and 443. The offline policy validator checks that network exposure and the expected hardening declarations have not drifted. The release register requires the operator to capture redacted dated evidence rather than infer runtime posture from Compose source alone.

| Deployment control | Repository state | External verification evidence required |
|---|---|---|
| Public port exposure | Only the edge service is configured to publish 80/443. | Host-level socket scan and firewall/security-group output. |
| TLS termination | The OpenResty and `lua-resty-acme` boundary is documented. | Certificate chain, renewal, hostname, and HTTP-to-HTTPS verification. |
| Private service network | App and Redis use the internal network profile. | Running-container network inspection and failed external connection attempts. |
| Supabase dependency | The app has a host-gateway integration path. | Production RLS and connectivity tests using non-privileged identities. |
| Backups and restore | The evidence register includes recovery checks. | A timed, redacted restore test with integrity validation. |

## Authorization review outcome

The new audit explicitly distinguishes centralized company guards, owner-resolved functions, public RPC/RLS paths, and functions needing manual review. A single generic rule would be unsafe because public booking, review, and payment operations must be constrained by purpose-built tenant relationships rather than broad dashboard membership.

> Any server handler accepting a client-controlled company identifier must call `requireCompanyAccess`, derive the company from the authenticated user with `resolveCallerCompanyId`, or document a narrower public/RPC authorization boundary.

The manual-review population is: `admin`, `builder-brand-sync`, `forms.public`, `pages`, `payments-accounts`, `registrar`, `seo`, `tenant-domains`, and `workflows`. `tenant-domains` is particularly important: authentication alone is not sufficient when a company-scoped action is selected by identifier. Before the production gate is closed, each manual-review function must have a focused cross-tenant negative test or a written evidence-backed alternate authorization justification.

## Validation evidence

The final local validation was executed on **2026-08-14** in the repository working tree. All listed commands completed successfully.

| Command | Result | Notes |
|---|---|---|
| `npx tsc --noEmit` | Passed | TypeScript compilation completed without errors. |
| `npm test` | Passed | Five tests across CSRF and company-access helper coverage passed. |
| `npm run build` | Passed | Production build completed successfully. |
| `npm audit --audit-level=high` | Passed | Zero high-or-critical dependency vulnerabilities reported. |
| `python3 ops/selfhost/validate_compose.py` | Passed | Only edge ports 80/443 published; private network and `no-new-privileges` checks passed. |

The build emits pre-existing route-name warnings for `slug.svg` and `slug.xml`, plus a Vite path-resolution migration notice. These warnings did not prevent the build. They should be normalized in a maintenance change, but they do not invalidate the remediation evidence above.

## Residual-risk register and mandatory next actions

| Residual risk | Why source validation is insufficient | Required release action | Release owner |
|---|---|---|---|
| Live booking contention | Advisory locks and quota logic require a real database transaction test under concurrent clients. | Execute the register’s parallel booking test and retain accepted/rejected counts and row evidence. | Application and database owner. |
| Webhook provider retries | A unit/source review cannot prove real signature, delivery, and replay behavior. | Replay the same signed Stripe test event; show exactly one inbound event and one ledger effect. | Payments owner. |
| Production RLS and tenancy | Supabase policies and application service roles must be tested against deployed schema and credentials. | Execute cross-tenant negative tests with at least two tenants and a staff role. | Security/database owner. |
| Edge network exposure and TLS | A Compose file cannot prove a host’s firewall, DNS, certificate, or renewal behavior. | Run host scan, certificate validation, and renewal simulation in staging. | Infrastructure owner. |
| Backup recovery | A configured hook cannot prove recoverability or an acceptable RTO/RPO. | Perform a redacted restore rehearsal and record duration, checksum/integrity result, and rollback decision. | Infrastructure owner. |
| Authorization manual-review set | The static audit intentionally identifies alternate patterns rather than assuming compliance. | Add focused tests or documented justifications for every listed handler, prioritizing payments accounts and tenant domains. | Application security owner. |
| CI hosted execution | Local commands do not validate GitHub runner configuration, secrets, or E2E environment assumptions. | Trigger a clean branch CI run and attach the run URL/status to the register. | Release owner. |

## Delivery inventory

The remediation package includes the three new SQL migrations, self-host deployment materials, security test coverage, the authorization audit report, the operational register, and the previously delivered three-shell dashboard work. The dashboard artifacts remain under `preview/dashboard-shells/`, with the platform owner, subscriber team, customer account, and dual-persona context-switcher views captured separately.

**Recommended immediate sequence:** deploy the migrations to an isolated staging project, execute every row in the operational verification register, remediate or formally justify each authorization review exception, then attach the dated redacted evidence to the release approval.
