# QUE — Foolproof Production Hardening Program

**Document status:** Created 2026-08-18
**Owner:** QUE product and engineering
**Repository:** `devrahmanbd/quesystem2`
**Live deployment:** [https://que.qubickle.com/](https://que.qubickle.com/)
**Companion documents:** `SYSTEM.md` (architecture and failure contracts), `TODO.md` (expanded MVP content-platform program, 200 steps, 2026-09-04), `TODO-PHASES-1-12.md` (archived phases 1–12 marketing/security program), `AGENTS.md` (memory), this document (phases 13–32 hardening program)

**Objective (verbatim owner request):** Make the system foolproof like cal.com / calend.ly. In-depth and precise, with disaster recovery, real-world scenarios, abuse, spam, scammer, carding, and malicious-activity proofing, plus a proper integration system: SDK, MCP (future plan), embedding, custom domains. Deliverable: this phase-based TODO, built from an analysis of the codebase against `SYSTEM.md`, `TODO.md`, and reference production systems.

**Release posture:** The codebase has a real security foundation (signed webhooks, tenant-isolation policy, rate-limit primitives, backup dashboard operations) but it is not yet a defended platform. Cal.com and Calendly earn trust through *systems that fail safely under abuse* — blocklists, pending gates, scoped API keys, verify-then-restore drill cadence. Every phase below targets one of those systems, with explicit acceptance criteria.

> **Execution rule (same as TODO.md):** A deliverable is complete only when it is wired to a canonical route or service, backed by tests that prove the failure mode is handled, observed in the deployed environment, and supported by a rollback path. No checkbox means "done" because a file exists.

---

## 0. Executive Summary and Verified Truth

A full inventory of `src/lib` (177 files, 64 server functions), the public route tree, `SYSTEM.md`, and `TODO.md` was performed, then benchmarked against documented cal.com and Calendly production patterns [1] [2] [4] [5] and the Stripe card-testing defense checklist [3]. Three facts anchor this program.

**Fact 1 — The foundation is real but thin.** `webhooks.server.ts` (211 lines) implements genuine inbound webhook verification with `t=,v1=` HMAC-SHA256 signatures, timestamp and nonce replay protection, and stale-window rejection. `rate-limit.server.ts` exists but has only about eight call sites and is not applied to booking or payment endpoints. `domain.functions.ts` has the request/verify/status/recheck skeleton for custom domains. `embed.js` at `/api/public/embed/$slug.js` exists but is an embryonic iframe pointer, not a widget product. There is no public API, no developer API keys, no OAuth app model, no outbound customer webhooks, no MCP surface, and no carding-defense code anywhere in the repository.

**Fact 2 — The most expensive lessons in this industry are already documented.** In January 2026, Gecko Security disclosed that cal.com's invite-based signup validated an email's existence only within the attacker's organization instead of globally, enabling full account takeover by overwriting a victim's password and reassigning the account to the attacker's organization [2]. Separately, missing ownership checks on booking APIs let any authenticated user read or delete bookings across the platform (IDOR) [2]. This program treats both failure chains as first-class adversaries: org-scoped validation must never substitute for global validation on sensitive writes, and every booking/data API endpoint must enforce booking → user → organization ownership.

**Fact 3 — Trust is measured, not claimed.** Stripe's card-testing documentation shows that the cost of unmanaged fraud is not lost revenue alone: elevated dispute ratios get a merchant branded as high-risk by issuing banks, which then declines even legitimate payments [3]. PostgreSQL disaster-recovery practice shows that backups without scheduled, timed restore drills are assumptions [6]. Every phase in this document therefore ends with a *measurable* gate — a drill, a test suite, or an alert — not a deployment.

---

## 1. Gap Analysis: QUE Today vs. Reference Systems

| Area | QUE today (verified in code) | cal.com / Calendly / Stripe reference |
|---|---|---|
| Rate limiting | `rate-limit.server.ts` (119 lines) with ~8 call sites; not applied to booking, booking-link access, or payment endpoints | Platform-wide tiers: per-route, per-key, per-tenant; Calendly enforces per-key limits (2,000 req/min) on every public endpoint [5] |
| Abuse and spam defense | None — no blocklist, no report flow, no pending gate, no email verification requirement | cal.com blocklist: report → admin review → email/domain block, **silently rejected** to prevent evasion; Requires Confirmation pending state; email verification [1] [4] |
| Carding / payment fraud | Zero: no velocity rules, no CAPTCHA on payment paths, no IP/name/email/billing signals, no dispute hooks | Stripe checklist: rich signals, CAPTCHA on card-add and payment, per-IP customer limits, velocity rules, decline monitoring [3] |
| Tenant isolation | `SYSTEM.md` constraint exists; cross-tenant RLS suites written but not verified live | Verified cross-tenant E2E; per-endpoint ownership checks [2] |
| Account takeover / invite logic | `auth-protection.functions.ts` (58 lines), shallow | Global email validation on invite signup, step-up reauthentication on sensitive writes, audit alerts on password resets and org changes [2] |
| Public API / SDK | None — `src/routes/api` is internal cron/webhook/health/marketing only | cal.com API v2 + per-key scoped OAuth tokens + SDKs [7] |
| MCP | None | cal.com MCP: `mcp.cal.com` over Streamable HTTP with OAuth 2.1, self-hosted stdio with API key, 34 tools mirroring API v2 [7] |
| Embedding | `embed.js` points iframe at `/u/$slug/book?embed=1`; no allowlist, no versioned SDK, no popout widget | Calendly: inline / pop-up text / floating widget / advanced developer embed / mobile WebView, theme parameters [5] |
| Custom domains | Request / verify / status / audit log / admin recheck crons partially built | Complete: DNS verification, certificate automation, per-tenant robots/sitemap; isolation checks between tenants |
| Integrations | Internal dashboard registry (status / secrets / test / sync) + CalDAV / Microsoft / OAuth callbacks | Outbound customer webhooks, app marketplace model [4] |
| Disaster recovery | `backup.functions.ts` dashboard ops (list / health / run-now / restore-latest); `BACKUPS.md`; no RPO/RTO targets, no WAL archiving layer, no drill cadence | Base backups + continuous WAL archiving + scripted restore; weekly continuity, monthly full restore, quarterly timed drill [6] |
| Incident response | Alertmanager webhook sink exists; no severity playbooks, escalation, or communication templates | Cal.com: severity levels, on-call, escalation [2] |
| Auth hardening | CSRF + rate-limit + shallow auth-protection | MFA, step-up authentication, session management, org invite domain allowlists [2] |
| Compliance and trust | `SECURITY.md` / security page exists | cal.com publishes ISO 27001, SOC 2, HIPAA, GDPR compliance evidence [8] |

**Note on documentation inventory (2026-09-04 update):** the historical note recording the absence of `ROADMAP.md` is obsolete — `ROADMAP.md` now exists and is the canonical rebuild roadmap. `TODO.md` has been recreated as the expanded MVP content-platform program (200 steps); the original phases 1–12 marketing/security program is archived at `TODO-PHASES-1-12.md`. This program continues phase numbering from the archived phases 1–12 (next phase is 13).

---

## 2. Phase 13 — Tenant Isolation Proof: Cross-Tenant E2E Suites and Ownership Enforcement

**Why first:** every other phase (API keys, webhooks, MCP, embed abuse) presupposes that one tenant cannot see or mutate another tenant's data. The cal.com breach shows exactly what happens when this is assumed rather than proven [2].

**Deliverables.** First, extend the Row-Level Security policy coverage in `SYSTEM.md` section 2 so that every table holding customer data (`bookings`, `customers`, `event_types`, `team_members`, `payments`, `domain_configurations`, `integrations_config`) has a verified RLS policy for SELECT, INSERT, UPDATE, and DELETE bound to `tenant_id` and role membership. Second, ship an authenticated end-to-end cross-tenant suite: two seeded tenants, one attacker session, asserting that (a) direct API access to another tenant's booking UUID returns 404 (not 403 — do not leak existence), (b) an attacker booking UUID cannot be rescheduled, cancelled, or read via any public route, (c) webhook payloads for tenant B never contain tenant A's customer PII, and (d) the admin recheck cron for custom domains scoped to tenant A cannot enumerate tenant B's pending domains. Third, add the Cal.com-breach-specific test: an org invite payload that supplies a globally registered email must fail at invite acceptance with an explicit, logged error rather than silently reassigning the account; assert that no password overwrite occurs and that the event is recorded in the audit log with the offending invite token.

**Acceptance criteria.** The cross-tenant suite runs green in CI and locally against the live Supabase instance with the production RLS enabled. Invite-acceptance failure on globally registered emails returns a non-revealing message (`"invite could not be accepted"`) while logging the full context server-side. Audit log table gains a `security_events` type consumed later by phase 28. **Definition of done:** `bash /home/ubuntu/shell-smoke.sh` green, `verify_schema.py` green, zero new TS strict errors, suite executable as `pnpm exec vitest run tests/cross-tenant`.

## 3. Phase 14 — Rate Limiting Everywhere: Tiers, Keys, Quotas, Fail-Closed

**Why:** cal.com and Calendly rate-limit every public endpoint; QUE's `rate-limit.server.ts` covers only about eight sites [5].

**Deliverables.** First, extend `rate-limit.server.ts` into a tier registry: `anonymous` (public booking links, embed access, contact — most restrictive), `authenticated` (dashboard sessions), `api` (future API keys), `internal` (cron, webhooks — generous but finite). Second, apply tiers: public booking links max N slots-viewed per IP per 10 minutes, embed script fetches max N per origin per hour (phase 19), contact/lead submissions max M per IP per hour with exponential backoff after repeated abuse, password and MFA endpoints with per-IP and per-account ceilings, invite-accept and password-reset endpoints with strict ceilings and per-token single-use semantics. Third, implement the SYSTEM.md fail-closed contract: when the Redis store is unreachable, rate limiting must deny rather than allow (`failClosed: true`), with a distinct 503-class response and a logged degradation event consumed by the alertmanager sink. Fourth, add per-tenant quota ceilings for future multi-location workloads: bookings created per tenant per month (configurable, soft limit with admin override), API keys per org, embedded widget origins per domain. Fifth, ship an abuse dashboard page under `/admin/security` listing the most-limited IPs, tenants at quota ceiling, and fail-closed events of the trailing 7 days, backed by the existing Grafana/Prometheus contracts in `SYSTEM.md` section 4.

**Acceptance criteria.** Vitest coverage of each tier with synthetic clock; a Redis-killed integration run proves denial, not leakage; admin page renders under 200 ms; dashboards expose `que.ratelimit.fail_closed_total` and `que.ratelimit.denials_by_tier` metrics. **Definition of done:** `tests/rate-limit-tiers.test.ts` green with Redis both healthy and killed.

## 4. Phase 15 — Abuse, Spam, and Scammer Defense: Blocklist, Reports, Pending Gate

**Why:** this is the single largest visible gap and the core of cal.com's user trust model [1] [4].

**Deliverables.** First, implement the **blocklist engine** modeled on cal.com's: `tenant_blocklists` table (scope: global platform + per-organization), entry type email or domain, optional reason notes, creator role restricted to platform admins (global) and org owners/admins (org-level). Booking-time checks run both lists; a hit results in **silent rejection** — the booking appears accepted to the client but is discarded, never surfaces in the host's calendar, and no notification is sent (prevents evasion and harassment escalation). Host PII is never revealed in any blocked-attempt path. Second, implement the **report flow**: any user can flag a booking; the booking and its future recurrences are auto-cancelled; platform/organization admins see a review queue (booker email, reporter, timestamp, linked event/host/time) with Ignore or Block (email/domain) actions, persisted in the audit log. Third, implement **Requires Confirmation** as an event-type toggle: bookings enter `pending_confirmation`, the host receives a review surface (form answers, client history, blocklist status), and confirmation or decline both emit their notification flows; pending bookings hold the slot in a reservable-but-not-committed state so spam cannot consume a calendar. Fourth, add **email verification requirement** as an org-level policy toggle: unverified booker emails are challenged before a booking is accepted. Fifth, add **domain intelligence**: disposable-mail-domain list (maintained as versioned data), blocklist on new signup domains with excessive failed-booking clusters, and a daily cron scoring booker emails against report rates.

**Acceptance criteria.** Vitest: blocked email produces no booking row, no notification job, and a `blocklist.hit` security event; report-then-block cancels the reported instance and all future recurrences without touching past instances; pending gate confirmed via dashboard action moves booking to `confirmed` and releases calendar commit. Admin review queue page under `/admin/security/blocklist` matches cal.com's layout pattern (queue, actions, entry creation with notes). **Definition of done:** end-to-end abuse simulation script (`scripts/simulate-abuse.ts`) runnable and documented in this file's appendix when built.

## 5. Phase 16 — Carding and Payment Fraud Defense

**Why:** unmanaged card testing elevates dispute ratios, which gets the platform itself branded high-risk by issuing banks — every transaction then suffers [3].

**Deliverables.** First, wrap Stripe's modern surfaces: replace any legacy token-based flow with Payment Element / Checkout, enabling Stripe's automatic card-testing controls (built-in rate limiters, AI models, CAPTCHA triggers) [3]. Second, transmit the fraud signals Stripe's models depend on for every payment intent: client IP, customer email, customer name, and billing address; enable advanced fraud detection levels in the Stripe dashboard configuration and record the chosen levels in `SYSTEM.md` section 6. Third, add **server-side velocity rules**: maximum N card attachments per customer per 24 hours, maximum M new customers per IP per 24 hours (configurable), maximum K small-value charges per tenant per hour with a human-review queue above the ceiling; the dashboard page from phase 14 gains a payments tab surfacing `generic_decline` clusters and low-value payment bursts. Fourth, implement **CAPTCHA gating** on deposit-bearing booking flows (hcaptcha or Turnstile): first attempt from an IP unrestricted, subsequent payment attempts from the same IP within a rolling window require a passed challenge verified server-side, threshold-tunable. Fifth, build the **dispute lifecycle**: listen to `charge.dispute.created` / `charge.refunded` / `charge.expired` webhooks into the existing signed-webhook pipeline, record disputes against the booking, auto-refund flagged card-testing payments before they become disputes, and surface a dispute-rate metric on the admin page; add an alert at a configurable dispute-rate threshold to the existing alertmanager sink. Sixth, draft the **carding incident playbook**: identify (decline surge, 402 error spike, junk-name low-value payments), refund fraudulent payments immediately, tighten velocity ceilings and CAPTCHA, notify Stripe support, never retry cards that produced fraud declines (mirrors Stripe Smart Retries semantics) [3].

**Acceptance criteria.** A test mode simulation (Stripe test keys) proves velocity ceilings and CAPTCHA gating without touching production funds; dispute webhook creates an audit record and dashboard row; `que.payments.dispute_rate` metric exists and alerts. **Definition of done:** payment flow produces `payment_intent` with IP/email/name/billing metadata visible in Stripe test dashboard; `tests/carding-velocity.test.ts` green.

## 6. Phase 17 — Account Takeover and Invite-Safety Hardening

**Why:** the cal.com ATO chain — org-scoped validation substituting for global validation on invite signup, silent password overwrite, no alert — is the exact pattern to pre-empt [2].

**Deliverables.** First, audit every invite, signup, password-reset, and email-change flow and enforce **global** email-existence validation before any org-scoped action; where an email already exists anywhere on the platform, the invite acceptance must fail with a logged security event and a non-revealing user message. Second, introduce **step-up reauthentication** for sensitive writes: changing a password, adding an org member, disconnecting a calendar integration, and modifying billing require a fresh authentication confirmation (re-enter password or MFA code within the last 15 minutes), recorded in the session layer. Third, ship **security-event alerts**: password reset on an account with an active session in another region/device class, org membership change, and API-key creation all emit to the audit log and the alertmanager sink. Fourth, add **invite token hygiene**: single-use tokens, expiry (72 hours default, configurable), revocation on member removal, and per-org daily issuance ceilings. Fifth, implement **session management**: concurrent session listing and revocation, absolute session TTL, and MFA enforcement toggle for org admins.

**Acceptance criteria.** Vitest reproduces the cal.com ATO chain against QUE and asserts it fails at invite acceptance with no password change; step-up flows enforce re-auth and degrade gracefully; alertmanager sink receives simulated security events end-to-end (per the existing webhook-sink mock in the repo). **Definition of done:** `tests/invite-ato-proof.test.ts` green; session-management page ships in `/account/security`.

## 7. Phase 18 — Disaster Recovery: RPO/RTO Targets, WAL Archiving, Restore Drills

**Why:** backups exist (`backup.functions.ts`) but without RPO/RTO targets, continuous WAL archiving, and scheduled restore drills they are an unproven assumption [6].

**Deliverables.** First, adopt workload tiers in `SYSTEM.md` section 9: **Tier 1** (bookings, customers, payments, domain configs) RPO ≤ 15 minutes, RTO ≤ 1 hour; **Tier 2** (notifications sent, audit log, analytics aggregates) RPO ≤ 1 hour, RTO ≤ 4 hours; **Tier 3** (marketing content, public SEO) RPO ≤ 24 hours, RTO ≤ 24 hours. Second, build the three-layer stack for self-hosted Postgres: daily full base backup (pg_dump or pg_basebackup, encrypted) to object storage, continuous WAL archiving via `archive_mode = on` with WAL-G or pgBackRest to the same durable store, and scripted restore orchestration to a timestamp. Third, write the **restore runbook** versioned in the repo: declare severity and recovery target (latest vs point-in-time), provision a known-good Postgres, recover base and replay WAL, run post-restore validation (row counts on Tier 1 tables, key booking queries, app health checks), cut traffic, and post-mortem — executable by an on-call engineer at 2 a.m. [6]. Fourth, implement the drill cadence and track it: weekly backup + WAL continuity verification (automated cron + report page), monthly full restore into an isolated environment (scripted, timed), quarterly full DR drill measured against the RTO target; every measured restore time is recorded in a `drill_results` table and surfaced on the admin page. Fifth, extend `backup.functions.ts` with RPO/RTO dashboards: last successful backup age vs RPO, last verified restore vs RTO, WAL gap detection alerts.

**Acceptance criteria.** A real restore of production-shaped data completes within RTO in an isolated container, validated by the runbook's post-restore checks; `que.dr.backup_age_seconds` and `que.dr.last_verified_restore_age_seconds` metrics exist; drill results table shows at least one monthly restore on the record. **Definition of done:** runbook README in `docs/disaster-recovery-runbook.md`, cron jobs live, drill page renders.

## 8. Phase 19 — Embedding Product: Versioned SDK, Widget Suite, Origin Allowlist, Anti-Abuse

**Why:** the existing `embed.js` is an internal-grade iframe pointer; Calendly's embed product is a trust surface that must be hardened before customers put it on their sites [5].

**Deliverables.** First, promote `embed.js` to a **versioned embed SDK** (`https://que.qubickle.com/embed/que-embed.v1.js`, semver-stable, immutable versions, changelog in docs): inline, popup-text, and floating-widget modes, theme parameters (accent color, label text, dark mode), pre-filled customer data support for logged-in site visitors, and a `QueEmbed` JS API for programmatic open/close/listen (booking-created events posted to the parent via postMessage with origin validation). Second, implement the **embed origin allowlist**: each domain configuration and each booking link may declare permitted embedder origins; the booking page rendered with `embed=1` refuses to render outside an allowed origin (frame-buster + origin check), and the allowlist is managed in the existing custom-domain dashboard. Third, harden the widget: sandboxed iframe attributes (`allow-scripts` only, no `allow-same-origin`), CSP on the booking route that permits only allowed embedder frames, and the rate-limit tier from phase 14 applied to embed script fetches per origin. Fourth, ship **embed analytics**: view, start, and completion counts per embedder domain per booking link, rendered in the booking-link dashboard. Fifth, write embed documentation (`docs/embedding.md`) plus a copy-paste snippet generator in the dashboard matching Calendly's "select your embed style" UX.

**Acceptance criteria.** A demo page embedding the widget in an allowed origin works; the same snippet on an unlisted origin renders the refusal state; postMessage listeners reject unlisted origins; analytics counters increment only for real interactions. **Definition of done:** embed works inline / popup / floating at 390/768/1024/1440 inside a real HTML page; `tests/embed-origin.test.ts` green.

## 9. Phase 20 — Custom Domains Completion and Isolation Hardening

**Why:** the plumbing exists (request / verify / status / recheck crons) but completion plus tenant-isolation verification is the gap.

**Deliverables.** First, complete DNS verification with a deterministic TXT record (e.g., `que-verification=<token>`), CNAME apex handling, and a status machine (`pending → verifying → verified → failed → revoked`) with the existing audit log. Second, automate certificate issuance/renewal for verified domains (ACME scope in `SYSTEM.md` section 10; document the cert path in the deploy runbook). Third, enforce **tenant isolation in domain serving**: a verified domain may only ever serve its owning tenant's booking surfaces; add tests asserting that tenant A's verified domain cannot render tenant B's content, metadata, or robots/sitemap; extend the per-tenant `robots.txt` and sitemap already present. Fourth, complete the admin recheck cron with automatic revocation of domains whose verification record is removed, and add the domain health dashboard (verification age, cert expiry, last failed check) to `/admin/security`. Fifth, add rate limiting and abuse controls to the domain request flow itself (phase 14 tier) so domain requests cannot be spammed.

**Acceptance criteria.** Full lifecycle test from request to verified serving on a test domain; cross-tenant domain rendering returns a refusal page with no tenant information leaked; revocation on DNS removal completes within the recheck window. **Definition of done:** `tests/custom-domains-isolation.test.ts` green; cert automation documented in the runbook.

## 10. Phase 21 — Public API v1: Scoped Keys, Ownership, Docs

**Why:** cal.com's MCP and embed products are thin shells over API v2 [7]; QUE has no public API at all, which blocks SDK, MCP, and third-party integration value.

**Deliverables.** First, design the key model: `api_keys` table scoped to an organization, with per-key scopes (`bookings:read|write`, `customers:read|write`, `event_types:read|write`, `schedules:read|write`, `availability:read`, `webhooks:manage`), prefixes (`que_live_`, `que_test_`), last-used telemetry, and revocation. Second, implement the public REST surface under `/api/v1` mirroring the cal.com tool surface [7]: bookings (list with filters / get / create / reschedule / cancel / confirm), event types (CRUD), schedules (CRUD), availability (slots / busy), customers, and webhooks (outbound subscriptions). Every endpoint enforces the phase 13 ownership check and the phase 14 `api` rate tier (per-key ceiling, e.g., 1,000 req/min default, configurable). Third, sign outbound webhooks with the same `t=,v1=` scheme as inbound, and implement retry with backoff and dead-letter visibility. Fourth, publish developer documentation (`docs/api-v1.md` + reference page on the site under `/developers`), with test/live key distinction and scope matrix. Fifth, ship an API dashboard (`/account/developers`) for key creation, scope selection, usage charts, and audit log of key actions.

**Acceptance criteria.** An external client script authenticates with a scoped key and performs the full booking lifecycle; an over-scoped key cannot read another tenant's data (phase 13 suite extended); docs page renders; usage metrics (`que.api.requests_by_key`) exist. **Definition of done:** `tests/api-v1.test.ts` green against the live preview server.

## 11. Phase 22 — SDK and Developer Experience

**Why:** APIs without SDKs get used incorrectly; incorrect usage is the most common source of integration abuse.

**Deliverables.** First, publish `@que/sdk` — a typed TypeScript client (Node and browser-compatible) covering the phase 21 surface with per-scope typed methods, automatic retry on 429 with `Retry-After` respect, and explicit error types for rate-limit, unauthorized, forbidden, and conflict. Second, add framework helpers: a Next.js/Vanilla React embed helper (renders the widget with pre-fill), and a server-side helper that verifies inbound webhooks using the existing `x-que-signature` scheme. Third, ship a developer portal section on the site (`/developers`) with quickstarts (book your first appointment via API, add the widget, receive booking webhooks), an interactive API reference, and the snippet generator (phase 19). Fourth, establish a **developer abuse pipeline**: keys that repeatedly hit 429/403 patterns enter a review queue, owners get notified, and repeat offenders get keys suspended with a reactivation path.

**Acceptance criteria.** `@que/sdk` installs from the workspace and passes its own vitest suite; a sample integration project builds against it; 429-handling test proves backoff. **Definition of done:** SDK published to the registry workflow; portal pages live.

## 12. Phase 23 — Outbound Customer Webhooks as a Product

**Why:** the internal integration registry exists, but customers cannot subscribe to their own booking events; cal.com treats webhooks as a first-class product [4].

**Deliverables.** First, webhook subscriptions per org: event types (`booking.created`, `booking.rescheduled`, `booking.cancelled`, `booking.confirmed`, `booking.no_show`, `payment.succeeded`, `payment.failed`, `customer.created`), endpoint registration with secret, enable/disable, and per-endpoint delivery logs with status codes and latency. Second, delivery engine: signed payloads (`t=,v1=`), retry with exponential backoff (5 attempts), dead-letter queue visible in the dashboard, and per-endpoint disable on sustained 5xx failure with reactivation. Third, an outbound webhook simulator in the dashboard (re-deliver last event, send test event). Fourth, extend the phase 14 admin page with a platform webhook-health view.

**Acceptance criteria.** End-to-end: booking creation → signed payload received by a test sink → retried on 5xx → dead-lettered after exhaustion → reactivation redelivers; simulator produces a valid signature verifiable by the phase 22 SDK helper. **Definition of done:** `tests/outbound-webhooks.test.ts` green.

## 13. Phase 24 — MCP Server (Future Plan, Built on API v1)

**Why:** cal.com's MCP surface is 34 tools mirroring API v2 over Streamable HTTP with OAuth 2.1 (hosted) or stdio with an API key (self-hosted) [7]; because phase 21 builds API v1 first, this phase is mechanical.

**Deliverables.** First, implement `apps/mcp-server` with **Streamable HTTP transport** for the hosted route (`mcp.que.qubickle.com`-style endpoint) with OAuth 2.1 client authorization, and a **stdio transport** keyed by `que_live_` API key for self-hosted use. Second, expose tool categories mirroring the cal.com surface [7]: user profile (get/update me), event types (CRUD), bookings (list/create/reschedule/cancel/confirm/mark absent/attendees), schedules (CRUD), availability (slots/busy), and org memberships — each tool delegating to API v1 with the caller's key scopes. Third, per-tool rate limiting inherited from the key's tier, and an audit log entry for every tool invocation. Fourth, MCP docs (`docs/mcp.md`) with client configuration snippets (Claude Desktop, Cursor, VS Code) for both transports.

**Acceptance criteria.** A local stdio client performs get_bookings / create_booking / get_availability end-to-end with a scoped key; hosted transport accepts an OAuth-authorized client; tool calls on a read-only key that attempts a write are refused. **Definition of done:** `tests/mcp-server.test.ts` green.

## 14. Phase 25 — Integration Platform Completion: Registry, Secrets, Testing, Sync

**Why:** `integrations.functions.ts` already has status/save/secrets/test/sync; this phase hardens it to a durable integration platform rather than dashboard functions.

**Deliverables.** First, encryption-at-rest for all stored third-party secrets (column-level encryption key rotated per `SYSTEM.md` section 10 scope), with secret redaction in logs and API responses. Second, an integration health subsystem: per-credential connectivity polling, degradation classification (auth expired / rate limited / upstream outage), user-facing banners, and guided reconnection flows. Third, webhook callback hardening for CalDAV/Microsoft/OAuth integrations: signature verification where the upstream supports it, replay protection, and the fail-closed contract on unknown states. Fourth, an **integration marketplace page** (internal first): documented, versioned connectors with capability matrices (calendars, payments, telephony readiness from `SYSTEM.md` section 8, CRM). Fifth, per-integration rate limits and backoff so one misbehaving upstream cannot saturate the platform (circuit breakers per upstream).

**Acceptance criteria.** Secret encryption verified by a storage test; an upstream outage is classified and surfaced without degrading booking creation; circuit breaker trips and recovers under simulated upstream 5xx storms. **Definition of done:** integration health page live; `tests/integration-hardening.test.ts` green.

## 15. Phase 26 — Resilience to Real-World Operational Scenarios

**Why:** "foolproof" means the system behaves sanely when dependencies misbehave, not just when they work.

**Deliverables.** First, the **Redis-failure matrix** (SYSTEM.md section 5 already declares fail-closed): simulate Redis unreachable and assert rate limiting denies, sessions survive via DB-backed fallback (graceful degradation path documented), queue jobs pause with a backlog drain on recovery, and no booking is lost. Second, the **Supabase-outage matrix**: booking creation with the DB unreachable returns a clear maintenance response with no partial state, queued retries with idempotency keys, and read-mostly surfaces degrade to cached responses. Third, the **email/telephony provider failure** mode: notification failures degrade to in-app notifications + a retry queue, never to silent drops; a missed-reminder compensation sweep runs after provider recovery. Fourth, **clock/timezone chaos tests**: booking at DST boundaries, host and booker in different zones, booking-link availability computed under the host's tz — assert no double-bookings and no impossible slots (extend existing timezone suites). Fifth, **load realism**: a scripted peak load (10× normal booking-link traffic) completes with p95 under the phase 11 SLO, queue depth bounded, and no data corruption. Sixth, document all matrices in `docs/failure-matrices.md` as the living complement to SYSTEM.md section 5.

**Acceptance criteria.** Each matrix has an automated simulation script that runs against the preview environment; the Redis and Supabase matrices' fail-closed assertions pass. **Definition of done:** failure-matrix document complete; simulation scripts in `scripts/failure-*`.

## 16. Phase 27 — Auth Depth: MFA, Session Management, SSO Readiness

**Deliverables.** TOTP-based MFA for all users with org-enforced toggle; backup recovery codes; step-up reauth (phase 17) consuming MFA; concurrent session listing and revocation; absolute session TTL; and an **SSO readiness** track (SAML 2.0 / OIDC configuration model in the schema, documented but gated behind the enterprise tier) so enterprise orgs can be onboarded without schema churn.

**Acceptance criteria.** MFA enrollment and login flows green in E2E; org-enforced MFA refuses non-MFA logins; session revocation propagates within one request round-trip. **Definition of done:** E2E auth suite green; SSO schema migration landed.

## 17. Phase 28 — Security Operations: Audit Log, Alerting, Incident Playbooks

**Deliverables.** First, a durable `security_events` audit log (phase 13/15/17 sources) with retention policy and tamper-evident hashing (chain hash per tenant). Second, alert rules on the existing Prometheus/Alertmanager/Grafana stack (`SYSTEM.md` section 4): fail-closed rate-limit events, dispute-rate threshold, cross-tenant attempt clusters, invite-ATO patterns, backup age vs RPO, restore drill overdue, webhook delivery failure clusters. Third, incident playbooks in `docs/incident-playbooks.md`: severity definitions (SEV1 platform down / data risk → SEV4 cosmetic), first-response checklists, communication templates, escalation path, and a post-incident review template; every drill produces a measurable outcome recorded in `drill_results`. Fourth, an admin **security overview page** consolidating blocklist queue, API-key anomalies, dispute rate, backup age, and open alerts.

**Acceptance criteria.** Each alert rule fires against a simulated metric and lands in Alertmanager; playbooks are exercised in the quarterly DR drill (phase 18). **Definition of done:** security overview page live; alert rules committed with unit tests against metric fixtures.

## 18. Phase 29 — Trust and Compliance Surface

**Deliverables.** First, a **compliance evidence pack**: RLS policy inventory, encryption scopes, secret rotation procedure results, DR drill results, and security-event samples, assembled from the artifacts this program produces. Second, extend the existing security page with concrete claims (tenant isolation verified, signed webhooks, RPO/RTO targets, dispute handling) — only what the evidence pack supports, per the truthful-claims ledger rule. Third, data-retention and deletion workflows (GDPR-style erasure across bookings, customers, audit-masked records) with a deletion confirmation path. Fourth, an updated `SECURITY.md` with the vulnerability disclosure process and scope.

**Acceptance criteria.** Evidence pack renders as a navigable doc set; security page claims match pack contents one-to-one; erasure test proves no residual customer PII in Tier 1 tables. **Definition of done:** compliance docs published under `/docs/security`.

## 19. Phase 30 — End-to-End Hardening Test Harness (The Release Gate)

**Why:** hardening is only as credible as its continuous proof.

**Deliverables.** A single gate suite, `tests/hardening-gate.test.ts`, composed of the phase 13–29 suites: cross-tenant isolation, rate-limit tiers (Redis healthy and killed), blocklist silent rejection, pending gate, velocity ceilings, invite-ATO proof, domain isolation, API v1 scope enforcement, webhook signature round-trip, failure matrices. It runs in CI on every PR to `main`; no merge permitted while it is red. A companion `scripts/abuse-war-game.sh` runs the most adversarial scenarios end-to-end against the preview environment and writes a scored report.

**Acceptance criteria.** Gate green on main; war-game report produced for at least one full run. **Definition of done:** CI workflow `hardening-gate` present and required.

## 20. Phase 31 — Full E2E, Visual QA, and Production Launch Gate (Supersedes TODO.md Phase 12 Gaps)

**Deliverables.** The outstanding phase-12 items are consolidated here with hardening context: authenticated E2E across dashboard, admin, and tenant contexts; the RLS / cross-tenant suites from phase 13; Redis-failure behavior from phase 26; webhook SSRF canary tests; restore rehearsal from phase 18; production observability baselines; and the visual QA pass at 390/430/768/1024/1440 across all flagship pages. Launch gate = all phase suites green + smoke test green + DR drill passed within 30 days + war-game report acceptable.

**Acceptance criteria.** As stated; no exceptions. **Definition of done:** launch gate report committed.

## 21. Phase 32 — MCP Ecosystem and Partner Program (Horizon)

**Deliverables.** A partner onboarding flow (API key + OAuth app registration), a webhook event catalog publication, partner abuse controls (per-partner quotas, anomaly review queue), and an app-directory surface (internal). This horizon phase reuses phases 21–24 wholesale and is only entered after phase 30's gate is stable.

**Acceptance criteria.** One external partner completes onboarding end-to-end in a staged environment. **Definition of done:** partner docs published; staged onboarding recorded.

---

## Appendix A — Sequencing Rationale

The order is deliberate: isolation (13) is the prerequisite for everything; rate limiting (14) and abuse defense (15) stop the bleeding that any public surface would attract; carding defense (16) protects the money path before payments scale; ATO hardening (17) secures identity; DR (18) makes the rest survivable; embedding (19) and custom domains (20) complete the customer-facing trust surfaces; the API (21) and SDK (22) create the platform value; webhooks (23) and MCP (24) extend it; integrations (25), operational resilience (26), auth depth (27), and SecOps (28) mature it; compliance (29), the release gate (30–31), and the partner horizon (32) close the loop.

## Appendix B — Reference Sources

[1]: https://cal.com/help/security/blocklist "Cal.com Help — Blocklist (email/domain blocking, report flow, silent rejection)"
[2]: https://www.esecurityplanet.com/threats/cal-com-access-control-flaws-expose-millions-of-bookings/ "eSecurity Planet — Cal.com Access Control Flaws Expose Millions of Bookings (2026-01, Gecko Security)"
[3]: https://docs.stripe.com/disputes/prevention/card-testing "Stripe Docs — Protect yourself from card testing"
[4]: https://cal.com/blog/requires-confirmation-feature-calcom "Cal.com Blog — Requires Confirmation feature to prevent spam"
[5]: https://calendly.com/help/embed-options-overview "Calendly Help — Embed options overview"
[6]: https://vela.simplyblock.io/articles/postgresql-disaster-recovery-guide-rpo-rto-pitr-restore-testing/ "Vela — PostgreSQL Disaster Recovery Guide: RPO, RTO, PITR, and Restore Testing (2026-02)"
[7]: https://cal.com/docs/mcp-server "Cal.com Docs — MCP server (transports, OAuth 2.1, tool catalog)"
[8]: https://cal.com/security "Cal.com — Security (ISO 27001, SOC 2, HIPAA, GDPR)"

- [1] [Cal.com Help — Blocklist][1]
- [2] [eSecurity Planet — Cal.com Access Control Flaws][2]
- [3] [Stripe Docs — Card testing prevention][3]
- [4] [Cal.com Blog — Requires Confirmation][4]
- [5] [Calendly Help — Embed options][5]
- [6] [Vela — PostgreSQL DR Guide][6]
- [7] [Cal.com Docs — MCP server][7]
- [8] [Cal.com — Security compliance][8]
