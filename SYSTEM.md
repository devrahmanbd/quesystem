# QUE System Constitution

**Version:** 14.0.0 — integrated reminder orchestration, productivity layer, and telephony readiness (R15)
**Product:** QUE — a trust-first, self-hosted booking-led SaaS platform for platform operators, service-business teams, and booking customers.
**Repository:** [github.com/devrahmanbd/quesystem2](https://github.com/devrahmanbd/quesystem2)

This document is the single written constitution for QUE. It exists because the codebase is governed by versioned contracts (`*_CONTRACT_VERSION` constants that pin closed sets at build time), and this file records the design system, architecture, and infrastructure decisions that those contracts enforce. Every claim below is traceable to a versioned module in `src/lib/` or an artifact in `ops/` and `tests/`. When this document disagrees with source code, the source code wins — update this file in the same commit.

## 1. Design System

The design system is governed by two versioned sources of truth: `BRAND_CONTRACT_VERSION 2.1.0` in `src/lib/brand.ts` (color) and `CONTRACT_VERSION 2.2.0` in `src/lib/typography.ts` (type roles). Together they enforce one principle: **a color means one thing, and a type role means one thing, on every product surface.** A semantic audit fails the build whenever a new hue enters the stylesheet or a declared token goes unimplemented (`tests/unit/brand.test.ts`).

| Axis | Decision | Contract |
|---|---|---|
| Color | One frozen hue palette with an identical state tier set on every axis, a machine-readable approval set for every hex literal, and a global `--que-*` semantic alias block in `styles.css` inherited by both the landing and the workspace. Signal semantics (attention/risk/handled/live) map only to their governing axes. | `src/lib/brand.ts` 2.1.0 |
| Typography | Display hierarchy uses **Sora** (page titles, object titles, section headings); interface reading uses **Manrope** (body copy, labels, buttons, forms); mono roles use JetBrains Mono. One closed type-role registry — no ad-hoc font usage may compile. | `src/lib/typography.ts` 2.2.0 |
| Identity assets | The canonical mark (`public/que-logo.svg`) and favicon chain are the single sources of truth; every surface renders through the frozen `QueLogo` component; dark-mode-aware favicon parity is verified against the SVG by audit. | `ASSET_POLICY_VERSION 2.3.0` |
| Icons | Every product icon routes through one typed adapter (`ICON_ADAPTER_VERSION 2.4.0`): Hugeicons Stroke Rounded, a closed ~100-role policy set, a single size-derived stroke scale clamped to the 1.8–2.0 band, and decorative-by-default rendering with an explicit label contract for icon-only controls. Direct `lucide-react` imports and icon fonts fail the build. | `src/lib/icon-policy.ts` 2.4.0 |
| Motion | All decorative entrances are governed tokens that go silent under reduced motion without losing information; only two legitimately kept spins (`workspace-spin`, `workspace-workline-spin`) survive. Perceived speed is treated as a feature (`PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0`). | `REDUCED_MOTION_TOKENS`, `perceived-speed.ts` |
| Accessibility | WCAG 2.1 AA contrast floor (4.5:1 normal / 3:1 large) computed by the exact sRGB formula, never by eye; semantic states require a second channel beyond color; focus guards return focus to the trigger; a single live region coalesces identical announcements. | `ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0` |
| Public narrative | A six-term official message, exactly one sanctioned primary conversion label (`Start with QUE`), closed scanner rejecting invented claims, a `PROVEN_CLAIMS` ledger that only permits provable claims, and (v3.3.0) a `FROZEN_CONTENT_CLAIMS` ledger banning undelivered content-platform capabilities from public copy until the TODO.md step 200 release gate. | `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.3.0`, `PUBLIC_SEO_CONTRACT_VERSION 4.0.0` |
| Page builder | One closed widget vocabulary derived from the locked block registry (arbitrary-HTML/script widgets prohibited), §U4 breakpoints (desktop / tablet ≤1024 / mobile ≤767), a closed inspector-section set, and builder runtime constants (autosave 3s, 256KB payload cap, 50-step undo). | `PAGE_BUILDER_CONTRACT_VERSION 1.0.0` |
| Content editor | Editor statuses and transitions mirror the governed publishing RPCs exactly (no direct draft→publish; review mandatory), a closed classic-editor toolbar command set, and editor runtime constants (autosave 3s, reading WPM, excerpt cap, public/unlisted visibility). | `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0` |
| SEO suite | Closed analyzer check-group set (must stay equal to `src/lib/seo/analyzer.ts`), §U6 SERP pixel/char budgets, closed schema.org output types, redirect status codes (301/302/410), and the 0–100 score scale. The public web surface remains governed by `PUBLIC_SEO_CONTRACT_VERSION`. | `SEO_SUITE_CONTRACT_VERSION 1.0.0` |

The finished experience must be **fast without feeling bare, expressive without being distracting, and playful without taking operational work lightly**.

## 2. Product Architecture

QUE has three authority domains that must be obvious in both the route tree and the visual composition. A person may hold more than one role, but the active interface always represents **one authority context at a time** (`PRISM_SHELL_CONTRACT_VERSION 4.1.0`).

| Domain | Route | Shell | Authorization |
|---|---|---|---|
| Platform operations | `/root/*` | `RootShell` | Platform super-admin only, verified at route and server-function layers. Must not import tenant shell components. |
| Subscriber team management | `/dashboard/*` | `TeamShell` | Company owner and staff; navigation filtered from explicit operational capabilities. |
| Customer account | `/account/*` | `CustomerShell` | Authenticated consumer identity and customer-record ownership. |
| Public booking | `/u/:slug/*` | Tenant public site | Tenant visibility and booking eligibility validated server-side. |

The platform console (`/root`) is a **control room**, not a tenant dashboard: a narrow dark rail, a compact top status band, high-legibility data tables, an explicit environment badge, and an operations pulse strip showing deployment health, queue lag, and backup freshness. Its navigation groups — Command center, Tenants, Revenue, Governance, Operations — answer five recurring operator questions (is the platform safe, which tenant needs intervention, are the economics correct, who can do what, can the service recover).

The workspace rebuilds operational homes around **decisions, not metrics**: the Decision Deck (`DECISION_DECK_CONTRACT_VERSION 5.1.0`) shows what must be decided next, the Flow View (`FLOW_VIEW_CONTRACT_VERSION 5.2.0`) walks daily work in one ordered stream, and the Interaction Contract (`INTERACTION_CONTRACT_VERSION 5.3.0` in `src/lib/interaction-contract.ts`) pins how every surface commits, acknowledges, and recovers from actions. Execution routes (`EXECUTION_ROUTES_CONTRACT_VERSION 6.2.0`) make bookings, calendar, inbox, meetings, staff, and availability consistently fast to scan and act on. State integrity (`STATE_INTEGRITY_CONTRACT_VERSION 6.1.0`) governs what may be written and when.

### 2.1 Content authorization map (Phase B, 2026-09-04)

The content platform's authority chain — route → capability → server authority → audit — is the reference for every content surface added in this program. Guard: `requireCapability` (`src/lib/require-capability.server.ts`), resolving roles through the Phase B matrix (`content-authority.server.ts`, mirrored by migration `20260904090001`). Postgres RLS and the security-definer RPCs remain authoritative; the guard denies earlier with a generic message.

| Route / surface | Capability | Server authority | Audit record |
| --- | --- | --- | --- |
| `/dashboard/pages` (list, drafts, editor) | `pages.read` / `pages.edit` | governed RPCs `create_page_draft_for_editor`, `save_page_draft_for_editor` | `page_lifecycle_events` (DB, append-only) |
| Publish / schedule / revert transitions | `pages.publish` | RPC `transition_page_for_governed_publication` + `requireCapability` + rate limit `content.publish` (fail-closed) | `page_lifecycle_events` (before/after versions) |
| Page version history drawer | `pages.read`; revert requires `pages.edit` | `listGovernedPageVersions`, `revertGovernedPageVersion` | new version note "Reverted to vN" in `page_versions` + lifecycle event |
| `/dashboard/cms` posts | `cms.manage` (super_admin/owner via `can_edit_cms`) | `cms.functions` + `cms_post_audit_trigger` | `cms_post_versions` snapshots + `audit_log` (trigger) |
| Publish/unpublish/delete posts | explicit `can_edit_cms` re-assertion (step 20) | `adminUpsertPost`, `adminDeletePost` with `operationId` replay ledger | `audit_log` (actor, before/after) + `cms_operation_events` (append-only, replay-safe) |
| Media register / delete | `media.upload` / `media.delete` | `media.functions` + storage RLS + `media.upload` rate limit | `audit_log` (`content.media_register` / `content.media_delete`, fail-closed) |
| Per-object SEO meta | `pages.edit` OR `posts.edit` (step 18 split) | `saveSeoMeta` + `seo.audit` rate limit | `audit_log` (`content.seo_update`) |
| Global SEO (settings, redirects) | `seo.manage` | `saveSeoSettings`, `saveSeoRedirect` | `audit_log` (`content.seo_update`) |
| Content roles (grant/change/revoke) | owner/admin only | `company_members` + Phase B role matrix | `company_member_role_history` (append-only, trigger) |

**Audit retention owner:** `audit_log`, `page_lifecycle_events`, `cms_operation_events`, and `company_member_role_history` are append-only ledgers owned by platform operations (the `/root` console). Rows are never updated or deleted by application code; retention follows the platform backup/DR tiers (TODO-HARDENING Phase 18) and purge decisions belong to the platform super-admin via a reviewed procedure, never ad-hoc deletion.

## 3. Infrastructure Architecture — Self-Hosted-Only

QUE is self-hosted-first. Every dependency runs on the operator's machine; no managed SaaS is required at runtime. Infrastructure is delivered through three compose profiles and an idempotent installer (`scripts/ops/install-ops-stack.sh`).

| Service | Role | Exposure class | Image policy |
|---|---|---|---|
| edge (OpenResty + lua-resty-acme) | **The single public ingress** (80/443): TLS, rate limiting, micro-cache | `public` | Locally built from `ops/edge` |
| app (TanStack Start) | QUE application, server + client shells | `private_services` | Locally built, `que-*` namespace |
| supabase (Postgres, kong, auth, storage, realtime, supavisor) | App data plane | `loopback` | Pinned via installer + override locking kong to 127.0.0.1 |
| redis | Rate-limit buckets, edge TLS cert state, cache | `loopback` | Fixed tag per profile (`redis:7.4-alpine` production, `redis:7.2.7-alpine` observability) |
| prometheus | Metric collection — scrapes `/api/public/metrics` with bearer auth | `loopback` | Official pinned tag |
| alertmanager | Alert routing, grouping, inhibition, notification | `loopback` | Official pinned tag |
| loki | Log aggregation | `loopback` | Official pinned tag |
| promtail | Log shipper (docker socket + nginx logs) | `daemon` | Official pinned tag |
| grafana | Provisioned dashboards — prometheus/loki/sentry datasources | `loopback` | Official pinned tag |
| sentry (getsentry/self-hosted) | Error ingestion and UI | `loopback` | Pinned self-hosted tag |

Three governing rules, all mechanically audited by `scripts/ops/validate-observability-infra.py` with a sealed verdict artifact at `tests/.artifacts/observability-infrastructure.json`:

1. **Singular ingress.** Across a whole fleet exactly one service may have `public` exposure — the edge. Everything else is loopback-bound or lives on the private Docker network (`que-private-services` / `que-ops`).
2. **Pinned images.** Every externally sourced image carries a fixed tag in the closed registry `OBSERVABILITY_SERVICES` (`imageFamily` suffix `:` or `/`); `:latest` is impossible to compose legally.
3. **Hardened containers.** App-tier services run `read_only` with tmpfs mounts; edge and app carry memory and PID limits; all non-public ports bind to 127.0.0.1 in every profile.

Secrets live in `ops/selfhost/.env.selfhost` (ownership root, chmod 0600), never committed; the example template documents the required values including `REDIS_PASSWORD`, `METRICS_TOKEN`, and `GRAFANA_ADMIN_PASSWORD`.

## 4. Observability Contracts

Observability is instrumented from within the application and collected entirely inside the fleet. The governing module is `src/lib/observability-stack.ts` (`OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0`).

**Metrics.** `/api/public/metrics` emits the closed sanctioned name set in `OBSERVABILITY_METRIC_NAMES`: canonical `que_errors_total`, `que_bookings_total`, `que_companies_total`, `que_analytics_events_total`, `que_observability_prune_last_run_timestamp_seconds`, `que_rate_limit_hits_total`, `que_cache_operations_total`, `que_supabase_rpc_duration_seconds`, plus the pinned §9.1 legacy `app_*` family. The namespace rule `que_` is the canonical prefix; every exposition line is auditable per-line by `sanitizeMetricLine`. Prometheus scrapes over bearer auth with the token stored server-side and persisted in `platform_observability.prometheus_scrape_token`; the endpoint is fail-closed — with no token configured it refuses every request with 401. The scrape token is never shipped to clients.

**Alerts.** The closed alert set `ALERTMANAGER_RULES` has eleven members (`QueAppDown`, `QueHealthzFailing`, `QueHighErrorRate5xx`, `QueHighBookingFailureRate`, `QueRedisUnreachable`, `QueSupabaseDown`, `QuePrometheusTargetDown`, `QueLokiUnhealthy`, `QueDiskLow`, `QueContainerRestartLoop`, `QueHostMemoryPressure`), each typed critical or warning with a `for` duration. Alertmanager groups warning routes in five minutes, dispatches critical immediately, and carries an inhibition rule anchored on `QueAppDown` so a dead edge cannot page redundantly. Alert delivery sinks are null, a local webhook into the app, and email; no third-party notifier is configured by default.

**Errors.** Client errors report through `src/lib/sentry-init.ts` to the configured `VITE_SENTRY_DSN` — the `VITE_` prefix means the client DSN is build-time public configuration by deliberate design, while the server keeps its own private `SENTRY_DSN`. Server errors report through `src/lib/observability-report.server.ts`, which speaks the Sentry envelope protocol directly (never importing @sentry/node): `reportServerError` builds a three-part envelope (`que-server@11.0.0`, platform `javascript`), retries with linear backoff and an eight-second timeout, coalesces identical in-flight payloads, and is **fail-open for availability but fail-closed for correctness** — an unset DSN logs to console and never throws, while a malformed DSN or a malformed release identifier (`SENTRY_RELEASE_RE`) drops the event with a stated reason. Grafana's Sentry datasource points at the fleet's own self-hosted Sentry (`http://sentry:9000/api/0`, org `que` by default) — never at sentry.io.

**Alert sink.** Alertmanager's `webhook-local` receiver posts to `/api/public/webhook/alertmanager` (`ALERTMANAGER_WEBHOOK_CONTRACT_VERSION 12.0.0` in `src/lib/alertmanager-webhook.ts`, implemented in `src/routes/api/public/webhook.alertmanager.ts`). The receiver is fail-closed: with no `ALERTMANAGER_WEBHOOK_SECRET` set, every POST is refused with 401. A configured secret gates acceptance through a constant-time comparison of the `X-Alertmanager-Secret` header; wrong, missing, or malformed payloads are refused with 403 and counted in `que_alertmanager_webhook_rejections_total`, while accepted payloads are classified (`firing`/`resolved`/`unknown`), redacted of forbidden customer-data shapes through `redactCustomerValue`, and counted in `que_alertmanager_webhooks_total`. Payloads cap at 200 alerts, matching alertmanager.yml's `max_alerts`. The receiver is a sink: it never dispatches or forwards anything — Alertmanager remains the only notifier in the fleet.

**Context redaction.** Both server reporting and artifact scanning refuse the same closed forbidden-key set: `authToken`, `accessToken`, `serviceRoleKey`, `password`, `secret`, `apiKey`, `supabaseKey`, `email`, `phone`. The redactor walks objects recursively under an eight-level budget and replaces values with `[REDACTED]` — it never throws on pathological payloads.

**Log aggregation.** Promtail ships the docker socket and nginx logs to Loki on :3100 loopback; Grafana dashboards are provisioned from JSON with the three datasources declared by `ops/grafana/datasources.yml`. Retention and WAL configuration are pinned in the observability profile's Loki service block.

## 5. Failure Model

QUE fails closed at the boundaries that protect customers and fails open at the boundaries that protect availability. Redis failure makes rate limiting deny rather than allow; an unreachable Supabase makes booking reads return typed errors rather than stale data; a missing alertmanager receiver degrades to the webhook sink rather than silence. The Node SSR jsxDEV transform defect — a 500 at runtime under `NODE_ENV=production` with the dev jsxDEV transform — was a pre-existing upstream defect, not a product decision; it is recorded in `KNOWN_UPSTREAM_DEFECTS` and **closed at Phase 14** by aliasing `react/jsx-dev-runtime` to `src/lib/jsx-dev-runtime-shim.ts` (zero `jsxDEV` references remain in the production SSR bundle). A companion runtime-env defect was closed in the same phase: inlined SSR serverFn loaders read `process.env.SUPABASE_PUBLISHABLE_KEY` with no `VITE_` fallback, so the runtime env must export the non-VITE publishable key alongside the build-time one. The release pipeline classifies every failure into a closed three-mode set (`halt`/`warn`/`skip`), with five halt stages (`typecheck`, `unitTests`, `productionBuild`, `diffCheck`, `releaseEvidence`) that cannot be skipped; warn-stage failures never fail a release, and halt-stage failures always do.

## 6. Data and Privacy

Row-level security governs tenant isolation in Postgres: every query runs under the tenant's JWT role, and the app service layer never assumes authorization that the database did not verify. Customer-identifying data — `email`, `name`, `phone`, `address`, `bookingCustomerIdentity` — plus the technical secrets set above are the closed forbidden customer-data keys; they are case-insensitively refused from release evidence artifacts, redacted from error contexts, and must never reach public artifacts or screenshots. The seed harness re-issues tenant fixtures with obviously-fake redacted placeholders (`[<label>-redacted]`), and the capture pipeline only runs against the seeded non-production tenant. A seeded run is the only lawful evidence source (`EVIDENCE_MANIFEST_VERSION 3.2.0`): every published product visual must carry a manifest entry with route, persona, viewport, source environment, seed revision, capture date, exposure class, and human approval before publishing.

## 7. Delivery Constitution

Development proceeds in phased contracts; each phase emits a versioned module, a test audit added to the default suite, and a TODO.md checklist item with the matching `(R<n> —` attribution. The delivery table in TODO.md §10 records every release from R0 upward, newest first. The full sequence is governed by `RELEASE_SEQUENCE_CONTRACT_VERSION 9.3.0` (eleven stages, halt semantics), assembled into a final seal by `RELEASE_READINESS_CONTRACT_VERSION 10.0.0` (23-entry phase registry, six release doors), with the current infrastructure constitution at `OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0`. Each phase's R-item in TODO.md must carry the full delivery evidence once checked off, as the §15 completion text now demonstrates.

| Phase | Contract | Module |
|---|---|---|
| §2 Brand & identity | `BRAND_CONTRACT_VERSION 2.1.0`, typography 2.2.0, asset policy 2.3.0, icon policy 2.4.0 | `brand.ts`, `typography.ts`, `icon-policy.ts` |
| §3 Public site | `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`, evidence manifest 3.2.0, landing architecture 3.3.0, public SEO 3.4.0 | `public-narrative.ts`, `evidence-manifest.ts`, `public-seo.ts` |
| §4 Operating shell | `PRISM_SHELL_CONTRACT_VERSION 4.1.0`, workline signature 4.2.0 | `prism-shell.ts`, `workline-signature.ts` |
| §5 Operational homes | `DECISION_DECK_CONTRACT_VERSION 5.1.0`, flow view 5.2.0, interaction contract 5.3.0 | `decision-deck.ts`, `flow-view.ts`, `interaction-contract.ts` |
| §6 Execution routes | `STATE_INTEGRITY_CONTRACT_VERSION 6.1.0`, execution routes 6.2.0 | `state-integrity.ts`, `execution-routes.ts` |
| §7 Performance | `PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0`, measured performance 7.2.0 | `perceived-speed.ts`, `measured-performance.ts` |
| §8 Accessibility | `ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0` | `accessibility-trust.ts` |
| §9 QA & release | `TEST_ENVIRONMENT_CONTRACT_VERSION 9.1.0`, capture matrix 9.2.0, release sequence 9.3.0 | `test-environment.ts`, `capture-matrix.ts`, `release-sequence.ts` |
| §10 Release assembly | `RELEASE_READINESS_CONTRACT_VERSION 10.0.0` | `release-readiness.ts` |
| §12 Operations runbooks | `ALERTMANAGER_WEBHOOK_CONTRACT_VERSION 12.0.0` | `alertmanager-webhook.ts`, `webhook.alertmanager.ts` |
| §11 Observability & infra | `OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0` | `observability-stack.ts`, `observability-report.server.ts` |
| §14 SSR fix & Node path | `jsxDEV` shim (`react/jsx-dev-runtime` alias), publishable-key runtime contract | `jsx-dev-runtime-shim.ts`, `vite.config.ts` |
| §15 Reminders, productivity & telephony readiness | `TELEPHONY_PROVIDER_CONTRACT_VERSION 1.0.0`, `SMS_GATEWAY_CONTRACT_VERSION 1.0.0`, `PHONE_REGISTRY_CONTRACT_VERSION 1.0.0`, `REMINDER_ORCHESTRATION_CONTRACT_VERSION 1.0.0`, `NOSHOW_RISK_CONTRACT_VERSION 1.0.0`, `FOLLOWUP_TASKS_CONTRACT_VERSION 1.0.0`, `OPS_BRIEFING_CONTRACT_VERSION 1.0.0` | `telephony-provider.ts`, `sms-gateway.ts`, `phone-registry.ts`, `reminder-orchestration.ts`, `noshow-risk.ts`, `followup-tasks.ts`, `ops-briefing.ts` (contract) + `routes/api/public/ops-briefing.ts` (route) |

## 8. Reminder Orchestration, Productivity, and Telephony Readiness

Phase 15 delivers one integrated reminder and productivity orchestration — not a set of thin senders — with a telephony slot that stays honest about what ships today. **Nothing voice-related runs and nothing is promised today**: the `voice` channel exists as a forward-compatibility seat for the separate future `qbx.qubickle.com` voice project, and internal call/chat/conference is future readiness only. What ships now is real, production-grade product: scheduled multi-role reminders with idempotent dispatch, an automatic follow-up task queue, and a deterministic daily ops briefing.

### 8.1 Six versioned contracts (all `1.0.0`)

| Contract | Module | Job |
|---|---|---|
| `TELEPHONY_PROVIDER_CONTRACT_VERSION` | `src/lib/telephony-provider.ts` | E.164 normalization (`normalizeE164` with trunk-zero stripping), closed `CALL_STATUSES`/`CALL_INTENTS`, the `TelephonyProvider` interface with an honest `none` default (never claims capability it lacks) and a registry slot for the future qbx adapter |
| `SMS_GATEWAY_CONTRACT_VERSION` | `src/lib/sms-gateway.ts` | `selectSmsAdapter` resolves twilio → ultramsg per channel with null meaning "degrade to email/in-app, never error"; `checkSmsConsent` enforces the only compliant answer to A2P 10DLC — company enablement AND per-contact consent |
| `PHONE_REGISTRY_CONTRACT_VERSION` | `src/lib/phone-registry.ts` | One canonical E.164 number per (company, owner type, owner) with explicit `consent_sms`/`consent_voice` flags; closed `PHONE_OWNER_TYPES` reject misfiled owners loudly |
| `REMINDER_ORCHESTRATION_CONTRACT_VERSION` | `src/lib/reminder-orchestration.ts` | `planReminderWaves` plans the closed wave set (`booking_created`, `day_before`, `two_hours`) × the closed role set (customer, appointee, employee) × the closed channel set (sms, whatsapp, email, in_app, voice seat) with `idempotency_key` upserts and honest `suppressed` records; `dispatchDueReminders` sends due rows with 3-attempt exponential retry/backoff, a 20/SMS-per-minute burst cap, and per-minute rate limiting; `renderReminderBody` shares the `{{variable}}` grammar with the notification system |
| `NOSHOW_RISK_CONTRACT_VERSION` | `src/lib/noshow-risk.ts` | Pure deterministic `computeNoShowRisk` — weighted explainable factors (prior no-show rate 0.40, declined confirmation 0.25, short lead time 0.15, and so on), clamped score in [0,1], buckets at 0.35/0.65, zero machine learning; `bucketForScore` and `RISK_BUCKETS` are pinned |
| `FOLLOWUP_TASKS_CONTRACT_VERSION` | `src/lib/followup-tasks.ts` | Closed six-kind task set with kind-prioritized defaults (`noshow_recovery` urgent → `first_visit_welcome` goodwill-low), `taskUniqKey` enforces exactly one open task per (company, kind, booking); `generateFollowUpsForBooking` generates from events idempotently |

The ops briefing (`OPS_BRIEFING_CONTRACT_VERSION 1.0.0`, `src/lib/ops-briefing.ts` + route `src/routes/api/public/ops-briefing.ts`) answers **Now / Next / At risk** for the operator: today's confirmed and pending schedule, the upcoming 48 hours, at-risk bookings scored through the no-show model, and open follow-up tasks — with `briefingWindow` anchoring to UTC today/tomorrow.

### 8.2 Wiring points

The cron route (`/api/public/cron/reminders`, `NOTIFICATIONS_CRON_SECRET`) now runs the full orchestration: it plans waves for every booking that lacks planned rows and dispatches everything due, preserving the legacy thin dispatch for backward compatibility, and returns the honest outcome counters (`dispatched`, `failed`, `suppressed`, `rateLimited`). Booking creation plans the wave set immediately after confirmation (non-fatal — the cron sweep is the idempotent safety net). Booking status transitions feed the task queue: `no_show` files `noshow_recovery` (and `rebook_declined` when a confirmation was declined); a first `completed` booking files `first_visit_welcome`. All of these degrade gracefully: an orchestration failure never rolls back the booking or the status update.

### 8.3 Data plane and future voice seam

Migration `20260816100000_phase15_reminders_productivity.sql` adds `phone_numbers`, `appointees`, `reminders` (with the `idempotency_key UNIQUE` constraint), `followup_tasks` (with the `followup_task_uniq_key` unique index on (company_id, kind, ref_booking_id)), and `voice_call_schedules` (schema-only, no runtime), plus the `companies` columns `reminder_sms_enabled`, `reminder_employee_enabled`, `reminder_appointee_enabled`, and `telephony_enabled`. When qbx.qubickle.com ships its voice adapter, the integration is a single registry registration against the existing `TelephonyProvider` interface — no QUE rework required.

## 9. Deployment Runbooks

QUE runs self-hosted on the operator's machine. **The primary production build is `npm run build:node`, which emits a self-hosted Node server under `.output/server/`; the release runs as `node .output/server/index.mjs` with the full fleet environment sourced.** The Cloudflare preset build (`npm run build`) remains available but serves only as a static CSR bundle — it is not the production path for this deployment. The populated environment lives at `/opt/que/.env.selfhost` with ownership `root:root` and mode `0600`, assembled from the template `ops/selfhost/.env.selfhost.example`; the populated file is never committed and never placed in any `VITE_` variable. Every command below assumes that file has been sourced by the installer or is passed through docker `--env-file`.

### 9.1 Fresh fleet bring-up

The idempotent installer (`scripts/ops/install-ops-stack.sh`) sequences the platform: base dependencies, the app build, the production compose profile (`ops/selfhost/docker-compose.production.yml` — app, edge, redis, the self-hosted Supabase stack), then the observability profile (`ops/selfhost/docker-compose.observability.yml` — prometheus, alertmanager, loki, promtail, grafana, and the Sentry self-hosted stack via its own installer). The full stack boots with:

```bash
./scripts/ops/install-ops-stack.sh          # idempotent, wants-based
sudo docker compose -f ops/selfhost/docker-compose.production.yml --profile production up -d
sudo docker compose -f ops/selfhost/docker-compose.observability.yml --profile observability up -d
```

Bring-up order matters because of hard dependencies: Redis before the edge (ACME cert state), the app before Prometheus (its scrape target), and the observability profile before Alertmanager's egress sinks. The singular ingress rule guarantees the edge is the only public surface at every step.

### 9.2 Health verification

After bring-up, verify each tier in dependency order. The table gives the real loopback port for each verification target.

| Tier | Probe | Expectation |
|---|---|---|
| Redis | `redis-cli -a $REDIS_PASSWORD ping` | `PONG` |
| Supabase (kong) | `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health` | `200` |
| App | `curl -s http://127.0.0.1:3000/api/healthz` | healthy body |
| Metrics | `curl -s -H "Authorization: Bearer $METRICS_TOKEN" http://127.0.0.1:3000/api/public/metrics` | exposition lines, every name sanctioned |
| Alert webhook | `curl -s -o /dev/null -w "%{http_code}" -X POST http://127.0.0.1:3000/api/public/webhook/alertmanager` | `401` (fail-closed until secret set) |
| Prometheus | `curl -s http://127.0.0.1:9090/api/v1/targets` | all targets `"health": "up"` |
| Alertmanager | `curl -s http://127.0.0.1:9093/api/v2/status` | `200` |
| Loki | `curl -s http://127.0.0.1:3100/ready` | `ready` |
| Grafana | `curl -s -u admin:$GRAFANA_ADMIN_PASSWORD http://127.0.0.1:3001/api/health` | `{"database":"ok"}` |
| Sentry | `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:9000/_health/` | `200` |

The fleet-wide machine audit (`scripts/ops/validate-observability-infra.py`) and the runtime composition probe (`tests/scripts/validate-observability-stack.ts`) are the automated equivalents and must both report a sealed verdict; their artifacts land in `tests/.artifacts/`.

### 9.3 TLS and domain onboarding

The edge obtains certificates on demand via lua-resty-acme against the Let's Encrypt directory (`ACME_DIRECTORY_URL`; `ACME_STAGING=1` for non-production). Allowed domains are gated by the Redis-backed allow list at `EDGE_ALLOWED_DOMAINS_KEY` — a domain not present in that set is refused before any ACME call, so the fleet cannot be coerced into requesting certificates for attacker-chosen hostnames. To onboard a tenant domain: add the hostname to the allow-list value in Redis (`redis-cli -a $REDIS_PASSWORD set tls:allowed_domains …`), confirm the tenant's public route responds, then watch `/var/log/edge` for the ACME issuance line.

### 9.4 Recovery playbooks

**App down (QueAppDown firing).** Confirm with `curl http://127.0.0.1:3000/api/healthz`. If the healthz probe fails, cycle the container (`docker compose -f ops/selfhost/docker-compose.production.yml --profile production restart app`); if it succeeds while the edge returns 502, the edge-to-app upstream is broken — check `APP_UPSTREAM` in the edge env and the `que-private-services` network membership. Restart loops trigger `QueContainerRestartLoop`; investigate logs via Grafana's Loki datasource (`{container="app"}`) before forcing anything.

**Redis unreachable (QueRedisUnreachable).** Rate limiting fails closed, so bookings slow down but are never unprotected. Restore with the same compose restart, then re-run the fleet health table. The edge's ACME cert cache survives a Redis gap only for its in-memory window — a prolonged Redis outage forces ACME re-validation, which is why Redis order is first in bring-up.

**Supabase down (QueSupabaseDown).** Booking reads fail closed with typed errors, never stale data. Restart the Supabase stack in the production profile; verify kong's health endpoint before considering the recovery done, because RLS-dependent queries only work when the whole stack (kong, auth, storage, realtime, supavisor, Postgres) is up.

**Alertmanager unreachable (QuePrometheusTargetDown).** No alerts dispatch until restored, but Loki still collects logs and Grafana dashboards still read them — loss of alerting never means loss of record. Restore the alertmanager container and re-verify `/api/v2/status`.

**Disk low (QueDiskLow).** Loki retention and the three named volumes (`prom-data`, `alertmanager-data`, `loki-data`, plus `grafana-data`, `redis-data`) are the growth surfaces. Prune Loki via its retention config before deleting anything by hand; the `observability_prune_log` table records the last automated prune, visible in the metrics endpoint.

**Sentry not ingesting.** Verify the self-hosted stack's health endpoint, then confirm `SENTRY_DSN` resolves against `http://sentry:9000` (server) and `VITE_SENTRY_DSN` against the public hostname (client). The server envelope reporter logs every drop with a stated reason — a silent ingestion gap is always findable in the app logs.

## 10. Secret Rotation Procedures

Secrets rotate on a fixed cadence — every credential below has a maximum age of ninety days, with rotation treated as a normal deploy rather than an incident. The ordering rules exist because several secrets are read by more than one service; rotating out of order is the most common self-hosted outage, so each procedure states exactly what must be updated and in which order.

| Secret | Location | Max age | Rotation scope |
|---|---|---|---|
| `REDIS_PASSWORD` | `/opt/que/.env.selfhost` + app/edge env | 90 days | env file, app, edge, Supabase stack, then containers restart in that order |
| `METRICS_TOKEN` | env file + `platform_observability.prometheus_scrape_token` (app DB) | 90 days | DB row first, then Prometheus `scrape_configs` bearer_token, then restart prometheus |
| `GRAFANA_ADMIN_PASSWORD` | env file + Grafana DB | 90 days | rotate via Grafana UI or admin API after updating the env file |
| `ALERTMANAGER_WEBHOOK_SECRET` | env file + (if egress moves) alertmanager.yml | 90 days | receiver reads it live from env; one container restart |
| `SENTRY_AUTH_TOKEN` | env file (Grafana provisioning) | 90 days | Grafana provisioning hot-reloads on datasource restart |
| `SUPABASE_SERVICE_ROLE_KEY` | env file (server-only) | 30 days | env file + app restart; the publishable key rotates separately with no app restart |
| `SUPABASE_PUBLISHABLE_KEY` | env file (runtime — SSR loaders read the non-VITE name directly) | with the anon key | must be exported at runtime alongside `VITE_SUPABASE_PUBLISHABLE_KEY`; the SSR bundle's inlined serverFn loaders call `process.env.SUPABASE_PUBLISHABLE_KEY` with no `VITE_` fallback, so omitting it renders every root-matched route as 500 |
| `ACME_ACCOUNT_EMAIL` / ACME state | env file + Redis | yearly | re-issuance is automatic; only the account email changes rarely |
| Stripe keys | env file | per Stripe policy | webhook secret must be re-registered in the Stripe dashboard |

**Redis password rotation.** Regenerate with `openssl rand -base64 48`, write it to the env file, run `docker compose --profile production up -d` so the app, edge, and Supabase stack pick up the new credential, then verify each tier with `redis-cli -a $REDIS_PASSWORD ping` before cleaning the old value out of any shell history. Redis retains no data encrypted under the old password, so no data migration is required — only the connection credentials.

**Metrics token rotation.** Write a new token to `platform_observability.prometheus_scrape_token` via the admin console, update `METRICS_TOKEN` in the env file, update the bearer token in `ops/prometheus/prometheus.yml`, and reload Prometheus (`curl -X POST http://127.0.0.1:9090/-/reload`). The scrape never falls silent mid-rotation because Prometheus keeps the old bearer token until the reload completes.

**Grafana admin rotation.** Set the new password through the Grafana admin API (`/api/admin/users/1/password`) while logged in; the provisioned `GF_SECURITY_ADMIN_PASSWORD` applies only on first boot, which is why the API path is the canonical procedure. Alertmanager's email receiver inherits SMTP credentials from the same env file and rotates with it.

**Supabase service role rotation.** Generate a new JWT secret in the Supabase stack, which re-issues the service role key; update `SUPABASE_SERVICE_ROLE_KEY` in the env file and restart the app. Row-level security is unaffected — RLS rules live in Postgres policies, not in the service role. The publishable (anon) key rotates without any server restart because clients refetch it at build time.

**Alertmanager webhook secret rotation.** Set the new value in the env file and restart the app container; the receiver is fail-closed during the restart window, which is the safe posture — a brief alert-sink gap is preferable to an open webhook. If alertmanager ever gains an egress path outside the fleet, the same value must be copied into its receiver config atomically with the app-side change.

Every rotation is recorded in the release evidence trail: the runner re-seals with a new commit, and `tests/.artifacts/release-readiness.json` carries the post-rotation state. A fleet that cannot rotate a credential without downtime has a design defect — all nine scopes above are hot-rotatable within a single container restart or none at all.

## 12. Content Platform & Web Authoring Contracts

The content platform (Phases D through L) delivers a WordPress/Elementor/RankMath-grade publishing engine governed by strict versioned contracts, fail-closed security, and multi-tenant RLS isolation.

### 12.1 Versioned Content Contracts

| Contract | Version | Module | Enforced Invariants |
|---|---|---|---|
| `PAGE_BUILDER_CONTRACT_VERSION` | `1.0.0` | `src/lib/builder-contract.ts` | 14 closed widget types (`hero`, `heading`, `text`, `button`, `image`, `video`, `container`, `grid`, `form`, `booking_embed`, `divider`, `spacer`, `accordion`, `icon`), 3 responsive breakpoints (desktop, tablet ≤1024, mobile ≤767), 256 KB JSON payload cap (`PAYLOAD_CAP_BYTES = 262144`), 3s autosave debounce, 50-step undo/redo stack. Arbitrary script/HTML execution strictly prohibited. |
| `CONTENT_EDITOR_CONTRACT_VERSION` | `1.0.0` | `src/lib/content-editor-contract.ts` | Tiptap-backed rich text engine, closed formatting mark/node vocabulary, 12/12 OWASP XSS vector dropping by schema, state machine mirroring server RPCs (`draft` ↔ `review` ↔ `scheduled` ↔ `published` ↔ `trash`), 500-char excerpt limits, reading time calculation (200 WPM), and revision restore with full audit logging. |
| `SEO_SUITE_CONTRACT_VERSION` | `1.0.0` | `src/lib/seo-suite-contract.ts` | Closed 8-group checklist analyzer (`basic`, `title`, `description`, `content`, `media`, `schema`, `technical`, `modern`), SERP pixel budgets (title: 580px desktop / 560px mobile, description: 990px desktop / 680px mobile), 6 validated schema.org types (`Article`, `Service`, `LocalBusiness`, `FAQPage`, `HowTo`, `BreadcrumbList`), dynamic per-tenant XML sitemap & robots.txt, and 301/302/410 redirects manager with 404 hit monitoring. |
| `PUBLIC_SEO_CONTRACT_VERSION` | `4.0.0` | `src/lib/public-seo.ts` | Bumped from 3.4.0 to 4.0.0 to incorporate per-object SEO fields (`focusKeyword`, `schemaType`, `twitterCard`, `twitterImage`), 5-tier social image fallback hierarchy, SSR-only JSON-LD emission (guarded against hydration duplication per AGENTS lesson #2), and per-route canonical link isolation (preventing root canonical overrides per AGENTS lesson #3). |

### 12.2 Media Library & Asset Security (§U7)

- **Sanitization Pipeline:** `src/lib/media/svg-sanitizer.ts` executes rigorous DOMPurify sanitization on all SVG uploads, stripping `<script>`, `<foreignObject>`, `<use>`, inline event handlers (`onload`, `onclick`, etc.), URI schemes (`javascript:`, `data:`), and billion-laughs XML entity bombs.
- **Client-Side Image Processing:** `src/lib/media/image-processor.ts` generates standardized WebP presets (`thumbnail` 150×150 crop, `medium` 600px, `large` 1200px, `full`) via HTML5 Canvas before upload while preserving storage-backed originals.
- **Interactive Focal Reticle:** Normalized `[0, 1]` coordinates persisted to `media_assets.focal_point` for CSS `object-position` background rendering.
- **Multi-Tenant Storage RLS:** Company-prefixed storage buckets with fail-closed directory traversal rejection (`Forbidden: Cross-tenant media access denied`) and signed private asset URLs.

### 12.3 Disaster Recovery Tiering (Step 196)

All 23 new content tables (`pages`, `page_versions`, `published_pages`, `builder_documents`, `builder_versions`, `builder_sites`, `posts`, `post_revisions`, `categories`, `tags`, `post_categories`, `post_tags`, `media_assets`, `media_folders`, `nav_menus`, `nav_menu_items`, `content_settings`, `seo_meta`, `seo_redirects`, `seo_settings`, `cms_posts`, `marketing_leads`, `newsletter_subscribers`) are registered under `WORKLOAD_TIERS.tier_3` in `src/lib/disaster-recovery.server.ts` with 24-hour RPO and 24-hour RTO compliance guarantees, automated WAL archiving tracking, and documented migration rollback procedures (`docs/disaster-recovery-runbook.md`).

## 13. Definition of Done

A phase is done when, and only when, all of the following hold: zero TypeScript errors in strict mode; the phase's audit tests pass in the default suite and nothing regresses; both production builds (Cloudflare and Node) are green; ESLint is clean on changed files; TODO.md carries the phase's checklist item with attribution and a delivery-table row in §10; the phase's contract module is versioned, frozen, and rejects invented tokens by positive probe; and the runner artifact lands in `tests/.artifacts/` with an honest verdict — a verdict is never upgraded from `partial` to `sealed` to make a report look better.

QUE is ready to present as a modern technology startup when the public site and subscriber workspace behave like one product; the canonical logo, favicon, typography, colors, icons, motion, and copy follow one documented contract; the owner and staff see distinct real priorities; every visible action is connected to an authorized backend behavior; all screenshots come from a traceable non-production authenticated environment; and the entire fleet — data plane, cache, metrics, logs, alerts, dashboards, and error ingestion — runs self-hosted on the operator's own machine with a singular public ingress and a sealed infrastructure audit.
