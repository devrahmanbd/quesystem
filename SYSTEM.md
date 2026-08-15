# QUE System Constitution

**Version:** 11.0.0 — self-hosted observability and infrastructure constitution (R11)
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
| Public narrative | A six-term official message, exactly one sanctioned primary conversion label (`Start with QUE`), closed scanner rejecting twelve classes of invented claim, and a `PROVEN_CLAIMS` ledger that only permits provable claims. | `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`, `PUBLIC_SEO_CONTRACT_VERSION 3.4.0` |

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

## 3. Infrastructure Architecture — Self-Hosted-Only

QUE is self-hosted-first. Every dependency runs on the operator's machine; no managed SaaS is required at runtime. Infrastructure is delivered through three compose profiles and an idempotent installer (`scripts/ops/install-ops-stack.sh`).

| Service | Role | Exposure class | Image policy |
|---|---|---|---|
| edge (OpenResty + lua-resty-acme) | **The single public ingress** (80/443): TLS, rate limiting, micro-cache | `public` | Locally built from `ops/edge` |
| app (TanStack Start) | QUE application, server + client shells | `private_services` | Locally built, `que-*` namespace |
| supabase (Postgres, kong, auth, storage, realtime, supavisor) | App data plane | `loopback` | Pinned via installer + override locking kong to 127.0.0.1 |
| redis | Rate-limit buckets, edge TLS cert state, cache | `loopback` | Fixed tag (`redis:7-alpine`) |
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

**Metrics.** `/api/public/metrics` emits the closed sanctioned name set in `OBSERVABILITY_METRIC_NAMES`: canonical `que_errors_total`, `que_bookings_total`, `que_companies_total`, `que_analytics_events_total`, `que_observability_prune_last_run_timestamp_seconds`, `que_rate_limit_hits_total`, `que_cache_operations_total`, `que_supabase_rpc_duration_seconds`, plus the pinned §9.1 legacy `app_*` family. The namespace rule `que_` is the canonical prefix; every exposition line is auditable per-line by `sanitizeMetricLine`. Prometheus scrapes over bearer auth with the token stored server-side (`METRICS_TOKEN`), never shipped to clients.

**Alerts.** The closed alert set `ALERTMANAGER_RULES` has eleven members (`QueAppDown`, `QueHealthzFailing`, `QueHighErrorRate5xx`, `QueHighBookingFailureRate`, `QueRedisUnreachable`, `QueSupabaseDown`, `QuePrometheusTargetDown`, `QueLokiUnhealthy`, `QueDiskLow`, `QueContainerRestartLoop`, `QueHostMemoryPressure`), each typed critical or warning with a `for` duration. Alertmanager groups warning routes in five minutes, dispatches critical immediately, and carries an inhibition rule anchored on `QueAppDown` so a dead edge cannot page redundantly. Alert delivery sinks are null, a local webhook into the app, and email; no third-party notifier is configured by default.

**Errors.** Client errors report through `src/lib/sentry-init.ts` to the configured `SENTRY_DSN`. Server errors report through `src/lib/observability-report.server.ts`, which speaks the Sentry envelope protocol directly (never importing @sentry/node): `reportServerError` builds a three-part envelope (`que-server@11.0.0`, platform `javascript`), retries with linear backoff and an eight-second timeout, coalesces identical in-flight payloads, and is **fail-open for availability but fail-closed for correctness** — an unset DSN logs to console and never throws, while a malformed DSN or a malformed release identifier (`SENTRY_RELEASE_RE`) drops the event with a stated reason.

**Context redaction.** Both server reporting and artifact scanning refuse the same closed forbidden-key set: `authToken`, `accessToken`, `serviceRoleKey`, `password`, `secret`, `apiKey`, `supabaseKey`, `email`, `phone`. The redactor walks objects recursively under an eight-level budget and replaces values with `[REDACTED]` — it never throws on pathological payloads.

**Log aggregation.** Promtail ships the docker socket and nginx logs to Loki on :3100 loopback; Grafana dashboards are provisioned from JSON with the three datasources declared by `ops/grafana/datasources.yml`. Retention and WAL configuration are pinned in the observability profile's Loki service block.

## 5. Failure Model

QUE fails closed at the boundaries that protect customers and fails open at the boundaries that protect availability. Redis failure makes rate limiting deny rather than allow; an unreachable Supabase makes booking reads return typed errors rather than stale data; a missing alertmanager receiver degrades to the webhook sink rather than silence. The Node SSR jsxDEV transform defect — a 500 at runtime under `NODE_ENV=production` with the dev jsxDEV transform — is recorded explicitly in `KNOWN_UPSTREAM_DEFECTS` rather than papered over; it is a pre-existing upstream defect, not a product decision. The release pipeline classifies every failure into a closed three-mode set (`halt`/`warn`/`skip`), with five halt stages (`typecheck`, `unitTests`, `productionBuild`, `diffCheck`, `releaseEvidence`) that cannot be skipped; warn-stage failures never fail a release, and halt-stage failures always do.

## 6. Data and Privacy

Row-level security governs tenant isolation in Postgres: every query runs under the tenant's JWT role, and the app service layer never assumes authorization that the database did not verify. Customer-identifying data — `email`, `name`, `phone`, `address`, `bookingCustomerIdentity` — plus the technical secrets set above are the closed forbidden customer-data keys; they are case-insensitively refused from release evidence artifacts, redacted from error contexts, and must never reach public artifacts or screenshots. The seed harness re-issues tenant fixtures with obviously-fake redacted placeholders (`[<label>-redacted]`), and the capture pipeline only runs against the seeded non-production tenant. A seeded run is the only lawful evidence source (`EVIDENCE_MANIFEST_VERSION 3.2.0`): every published product visual must carry a manifest entry with route, persona, viewport, source environment, seed revision, capture date, exposure class, and human approval before publishing.

## 7. Delivery Constitution

Development proceeds in phased contracts; each phase emits a versioned module, a test audit added to the default suite, and a TODO.md checklist item with the matching `(R<n> —` attribution. The delivery table in TODO.md §10 records every release from R0 upward, newest first. The full sequence is governed by `RELEASE_SEQUENCE_CONTRACT_VERSION 9.3.0` (eleven stages, halt semantics), assembled into a final seal by `RELEASE_READINESS_CONTRACT_VERSION 10.0.0` (23-entry phase registry, six release doors), with the current infrastructure constitution at `OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0`.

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
| §11 Observability & infra | `OBSERVABILITY_STACK_CONTRACT_VERSION 11.0.0` | `observability-stack.ts`, `observability-report.server.ts` |

## 8. Definition of Done

A phase is done when, and only when, all of the following hold: zero TypeScript errors in strict mode; the phase's audit tests pass in the default suite and nothing regresses; both production builds (Cloudflare and Node) are green; ESLint is clean on changed files; TODO.md carries the phase's checklist item with attribution and a delivery-table row in §10; the phase's contract module is versioned, frozen, and rejects invented tokens by positive probe; and the runner artifact lands in `tests/.artifacts/` with an honest verdict — a verdict is never upgraded from `partial` to `sealed` to make a report look better.

QUE is ready to present as a modern technology startup when the public site and subscriber workspace behave like one product; the canonical logo, favicon, typography, colors, icons, motion, and copy follow one documented contract; the owner and staff see distinct real priorities; every visible action is connected to an authorized backend behavior; all screenshots come from a traceable non-production authenticated environment; and the entire fleet — data plane, cache, metrics, logs, alerts, dashboards, and error ingestion — runs self-hosted on the operator's own machine with a singular public ingress and a sealed infrastructure audit.
