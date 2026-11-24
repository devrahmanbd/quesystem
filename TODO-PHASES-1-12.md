# QUE — 12-Phase Product, Marketing, Security, and Production Roadmap

> **Historical engineering program.** Original IDs, checks and evidence are preserved below. For current product scope see [PRODUCT-PHASES.md](PRODUCT-PHASES.md) and the [product phase crosswalk](docs/product-phase-crosswalk.md).

**Document status:** Rebuilt 2026-08-17
**Owner:** QUE product, engineering, design, content, security, and operations
**Repository:** `devrahmanbd/quesystem2`
**Live deployment:** [https://que.qubickle.com/](https://que.qubickle.com/)
**Release posture:** **Not production-ready for high-audience traffic.** The repository contains meaningful product and security foundations, but the live deployment is currently serving an older build and the promised long-form marketing program is not complete.

> **Product thesis:** QUE is a booking-led operating system for service teams. It should reduce the mental work around availability, customers, staff, resources, payment, reminders, follow-up, and recovery—not merely provide another calendar.

> **Execution rule:** No checkbox means “done” because a file, registry, route, or mock exists. A deliverable is complete only when it is wired to a canonical route, backed by truthful data or clearly labeled content, tested at the required breakpoints, observed in the deployed environment, and supported by an owner and rollback path.

---

## Enterprise execution reset — 2026-08-26

> **Delivery standard:** QUE must operate as a tenant-safe booking system under normal load, partial dependency failure, operator error, recovery work, and a declared incident. A dashboard screen, migration, runbook, mock, or passing static contract alone is not an enterprise capability. Each work item requires a deployable implementation, accountable owner, measurable service objective, alert or detection path, tested failure behavior, rollback or recovery path, and a production-candidate evidence record.

### E0 — Delivery truth, release ownership, and operational evidence

- [ ] Establish one deployable repository and revision ledger for every release; record the GitHub SHA, deployment artifact, migration set, environment target, change owner, rollback revision, and verification result before production deployment.
- [ ] Replace phase-only completion claims with a delivery ledger that links each completed item to its UI or API surface, authority layer, database migration or policy, automated tests, browser or integration evidence, incident owner, and remote commit SHA.
- [ ] Define severity classification, acknowledgement targets, escalation owner, customer-communication owner, and incident-command handoff for SEV-1 through SEV-4 booking, privacy, security, and availability incidents.
- [ ] Create a production-candidate release checklist that blocks deployment on unknown migration state, failing tenant-isolation evidence, absent rollback instructions, unresolved high-severity defects, or missing on-call ownership.

### E0.1 — PLAN.md execution governance

- [ ] Reconcile every uncompleted PLAN.md capability into a dependency-ordered delivery ledger that identifies the deployable surface, server authority, RLS or policy object, durable-runtime dependency, accountable owner, SLI/SLO, alert, rollback/recovery path, test scenario, and required GitHub SHA.
- [ ] Consolidate the legacy QUE `roadmap*.md` corpus and QUEsystem2 `ROADMAP.md`/`PLAN.md` into one authoritative, evidence-classified rebuild roadmap; explicitly sequence dashboard exposure of CMS, pages, posts, permalinks, forms, booking embeds, newsletter, controlled messaging/calling, RBAC, API/SDK/MCP, and their required authority, abuse, operational, and release gates.
- [ ] Classify PLAN.md work as deployed and evidenced, implemented but lacking deployment-candidate evidence, foundation only, gated dependency, or not implemented; no document, route, migration, or test can be counted as a complete enterprise capability without all required evidence.
- [ ] Publish PLAN.md work only as small, independently reversible increments. Each increment must retain an explicit list of deferred capabilities and unmet production prerequisites rather than implying full-system completion.
- [ ] Keep customer-impacting automation, outbound calling, provider replay, restore, deletion, migration, tenant suspension, webhook delivery, and credential operations disabled or read-only until their approval, audit, idempotency, operational observability, recovery, and rehearsal gates are demonstrated.

### E1 — Booking continuity and appointment recovery

- [ ] Define and enforce booking-state transition invariants, idempotency keys, retry semantics, audit events, and operator-visible reconciliation for create, confirm, cancel, no-show, and reschedule workflows.
- [ ] Add a durable outbox/inbox or equivalent idempotent delivery pattern for booking notifications, reminders, webhooks, and recovery actions so retrying a failed job cannot duplicate an external side effect.
- [ ] Build a governed recovery queue with authoritative availability, conflict detection, recovery reason, customer-contact consent state, escalation path, and immutable operator/action timeline; no AI or PBX mutation may bypass these controls.
- [ ] Add automated reconciliation that identifies bookings whose payment, notification, provider-calendar, or voice-agent state diverges from the authoritative booking lifecycle and presents a human-safe repair path.
- [ ] Exercise failure scenarios for duplicate client requests, worker retry, delayed webhook, provider timeout, calendar conflict, DST boundary, partial database failure, and message-provider outage using disposable environments.

### E2 — Tenant authority, privacy, and data protection

- [x] Land the Phase 1 versioned capability registry for dashboard route discovery: preserve the actual persisted-role vocabulary separately from target roles, classify route lifecycle/discovery/authority status, deny unregistered protected namespaces in the client guard, preserve the server `isSuperAdmin` envelope, and keep source-visible CMS/pages/forms/newsletter/embed/domain modules lifecycle-gated. Evidence: `docs/phase-1-capability-registry-verification-2026-08-27.md`; this is not a server-mutation authorization completion.
- [ ] Map persisted roles, custom-role grants, and membership states to reviewed server-side capability checks; prove stale-role, direct-route, direct-mutation, and cross-tenant denials with deployed-equivalent RLS evidence before releasing another governed module.
- [ ] Complete deployed-equivalent RLS and cross-tenant denial evidence for every booking, CMS, page, newsletter, form, file, integration, webhook, audit, and administrative mutation surface.
- [ ] Implement retention, export, correction, deletion, legal-hold, and tenant offboarding workflows with approval, audit trail, asynchronous progress, failure handling, and recovery safeguards.
- [ ] Add encrypted secret lifecycle controls for provider credentials, API keys, webhook signing keys, rotation, revocation, scoped access, audit events, and emergency disablement.
- [ ] Define and test backup frequency, encrypted backup custody, restoration time objective, restoration point objective, data-integrity verification, and an isolated restored-copy rehearsal; do not treat a backup file as recovery proof.

### E2.1 — Phase 2 booking-operations vertical slice

> **Completion rule:** This is one coherent booking-operations capability, not a route, component, fixture, or document. It is complete only when its data contract, tenant authority, state machine, durable side-effect boundary, canonical operator workflow, degraded/recovery states, role/direct-mutation tests, and release evidence exist together. The work must not expose call, SMS, email, webhook, SDK, MCP, or autonomous-agent actions.

- [ ] Establish the Phase 2 booking state contract from the actual schema: canonical statuses, permitted transitions, actor/tenant scope, version or idempotency semantics, audit event shape, and conflict/error codes. Do not write a migration until its rollout, backfill, rollback, RLS impact, and disposable-environment rehearsal are reviewed.
- [ ] Build one tenant-scoped server query boundary for the operator queue and one server command boundary for the selected safe state transition; require authenticated caller, company resolution, specific capability, booking ownership, input validation, bounded pagination, structured failure results, and audit event creation. Every mutation must remain independently enforced from dashboard discovery.
- [ ] Preserve the safe command boundary under duplicate request, stale version, double-click, concurrent operator, tenant mismatch, unavailable dependency, and partial audit-write failure; no external notification, provider retry, queue replay, call, SMS, email, or calendar write is permitted in this slice.
- [ ] Wire the canonical `/dashboard/bookings` workflow to real server query/command envelopes with concise operational states: loading, empty, permission denied, tenant unavailable, conflict, command success, and retryable failure. Avoid a second dashboard shell, mocked completion claims, or a client-only authority path.
- [ ] Keep navigation and direct-route behavior registry-led while adding function-level capability checks; verify owner, permitted staff/custom-role, denied staff, unlinked user, stale grant, and direct URL behavior separately from the UI hiding behavior.
- [ ] Add focused tests at the domain/server/query/UI boundary plus disposable-target integration and browser evidence. Required cases include cross-tenant denial, direct mutation denial, invalid transition, idempotency/replay, concurrency conflict, audit creation, response redaction, mobile and desktop workflow, and truthful degradation.
- [ ] Publish a Phase 2 verification record with changed routes/APIs, authority checks, schema/RLS decision, test evidence, GitHub SHA, operational prerequisites, rollback point, and explicit deferred outbound/automation blockers before claiming delivery.
- [ ] Provide DevOps with the Phase 2 booking lifecycle deployment runbook: ordered migration preflight, backup/restore point, build gate, application-versus-database sequencing, database function and RLS verification, post-deploy smoke checks, safe rollback boundary, monitoring queries, and explicit prohibition on executing the rollback-only authority fixture against production.

### E2.2 — Phase 3 shared availability authority

> **Completion rule:** Phase 3 completes the existing shared availability foundation across its database evaluator, public booking slot reader, version-aware client envelope, API v1 response, final booking admission, privacy boundary, local authority rehearsal, and browser recovery evidence. It does not add external calendar synchronization, notification delivery, rescheduling automation, webhooks, SDK/MCP, queues, or QBX action authority.

- [x] Reconcile `20260825190000_p3_authoritative_availability.sql` with generated Supabase types and the actual source callers. Keep one authoritative slot predicate and generator for public booking, API v1, and final serialized booking admission; do not duplicate availability evaluation in React or a server function. Evidence: `docs/phase-3-shared-availability-verification-2026-08-27.md`.
- [x] Return a strict availability envelope with schedule-version metadata from `getAvailableSlots`, validate a true local `YYYY-MM-DD` calendar date at each public/API boundary, and update the public booking route and API v1 availability route to preserve the same bounded slot contract without disclosing calendar titles, feed metadata, customer data, or conflict rows.
- [x] Add version-aware UI recovery: clear a stale selected slot and explain the retry path when the schedule version changes or final booking admission rejects a now-unavailable time. Preserve accessible status messaging, loading/empty/error states, and mobile flow without introducing an alternate booking shell.
- [ ] Keep token rescheduling explicitly deferred until its token scope, customer privacy, and authoritative-evaluator parity are independently reviewed; do not let it rely on an older divergent evaluator.
- [ ] Run focused domain/API/public-booking contracts, a disposable-only authority rehearsal for tenant isolation, malformed feed failure, DST, time-off, holidays, capacity, final-admission parity, schedule invalidation, and response redaction, plus isolated responsive browser evidence. Document the rehearsal prerequisite and rollback point; do not run authority fixtures against production.

### E2.3 — Phase 4 controlled lifecycle operations

> **Completion rule:** Phase 4 builds one carefully bounded authorized-operator cancellation action and its durable, truthful post-commit handling. It must not present token-based customer cancellation as an operator action; it must not expose rescheduling, provider-retry, email/SMS/calling, webhooks, calendars, queues, or AI/QBX actions until their separate authority and compensation contracts pass review.

- [x] Define the authorized-operator cancellation contract: allowed persisted states, company and booking scope, `bookings.cancel` capability, expected optimistic version, idempotency/replay key, immutable event/audit shape, minimum response data, retention decision, and conflict/forbidden/error taxonomy.
- [x] Add a migration-source atomic database RPC and RLS policy that separately enforce authenticated workspace membership, named capability, tenant ownership, valid transition, version comparison, operation-ID replay consistency, and lifecycle event insert. Reject direct table cancellation writes and cross-tenant requests; preserve the isolated customer-token cancellation path unchanged. Its database authority must still be rehearsed on an approved target.
- [x] Create a durable post-commit work record for cancellation compensation with no provider delivery in the transaction. It represents pending, intentionally skipped, failed, and completed handling truthfully; work creation is idempotent, tenant-scoped, auditable, and safely suppressible by a locked-down disabled control before calendar or notification execution is introduced.
- [x] Build the canonical `/dashboard/bookings` authorized-operator cancellation workflow from the server envelope, with explicit selection/confirmation, valid-action disclosure, inaccessible-action prevention, optimistic-version conflict recovery, idempotent retry behavior, cancellation reason validation/redaction, and loading/denied/error/empty/recovery states. Desktop and mobile DEV fixture coverage passed without enabling mutation.
- [x] Add domain, server, migration/RLS, and isolated browser contracts for the bounded cancellation path, including denied staff, tenant mismatch, invalid state, stale version, replay/op-ID collision, duplicate click, audit/work records, direct table-write denial, and customer-token path isolation.
- [ ] Run the executable cancellation database authority suite only on an approved disposable/restored loopback target and retain its transaction output. The runner currently refuses without `P4_LOCAL_DATABASE_URL`; no approved target has been supplied.
- [x] Draft the Phase 4 verification record and DevOps handoff covering changed route/API/RPC/table/policy, authority and RLS decision, audit/retention boundaries, side-effect and kill-switch status, test evidence, migration/rehearsal order, rollback boundary, and deferred rescheduling/provider/communication/QBX work.
- [x] Record the normal GitHub-published SHA in the Phase 4 verification record: `310f1504738d6912bf559315ea3a085c6f511528` was verified against `origin/main` after a normal push.
- [ ] Obtain the controlled DevOps rehearsal and deployment evidence before claiming operational release readiness.

### E2.4 — Phase 5 governed content and demand operations

> **Completion rule:** Phase 5 begins with one tenant-authorized page review and publication lifecycle. It must not use the presence of legacy CMS, forms, subscriber, newsletter, embedding, or navigation source files as proof that those product capabilities are available. Outbound newsletter delivery, standalone form embedding, subscriber acquisition, redirects, and public-distribution automation remain explicitly deferred.

- [x] Define the first bounded vertical slice in `docs/phase-5-governed-page-publishing-scope-2026-08-27.md`: separate `pages.edit` and `pages.publish` authority; draft/review/publish transitions; immutable version and lifecycle-event rules; typed-block and public-separation protections; idempotency/version requirements; and release evidence.
- [x] Replace direct tenant-member page mutations in migration source with capability-scoped, atomic page review/publication persistence, audit events, optimistic versioning, and replay safety. Preserve published-page reads through the narrow published-version view while denying unauthorized draft/review access and direct browser writes. Database proof remains required.
- [x] Wire `/dashboard/pages` to authoritative server envelopes with editor/publisher/owner/built-in-staff discovery states, loading/empty/conflict/retry, keyboard, and responsive evidence. A development-only fixture verifies presentation only; it grants no authority and does not mutate.
- [x] Add source contracts and a rollback-only disposable-target authority fixture for typed-block rejection, preview/published separation, permission matrix, cross-tenant denial, stale version, replay collision, direct-write denial, and immutable audit events.
- [ ] Run `pnpm run test:security:governed-page-publishing-local` successfully against an approved disposable/restored loopback target; the current guarded runner properly refuses with no supplied target.
- [x] Create the Phase 5 verification record and DevOps handoff. Keep subscriber consent/suppression, newsletter delivery, public form anti-spam/origin controls, standalone embeds, redirects/canonical metadata, and external side effects as separately governed follow-on work.
- [x] Record the published GitHub SHA: `29545579ab472452ce01a09a5a36cc982c22f337` was verified against `origin/main` after a normal push.
- [ ] Obtain controlled DevOps rehearsal and deployment proof before claiming Phase 5 operational release readiness.

### E2.5 — Phase 6 governed booking-embed distribution

> **Completion rule:** Phase 6 begins with one safe booking-embed publication lifecycle. Legacy `embed=1`, member-only origin mutations, wildcard/default-allow behavior, and analytics collection do not constitute a public distribution authority model. Custom-form embedding and domain lifecycle remain separate scopes.

- [x] Define the first bounded embed slice in `docs/phase-6-governed-booking-embed-scope-2026-08-27.md`: `embeds.manage` authority; opaque publication IDs; exact HTTPS origins; browser frame-ancestor policy; version/replay/revocation; accessible fallback; and explicit side-effect/data-collection deferrals.
- [x] Replace legacy allowlist/default-allow and member-only mutation paths in migration source with `embeds.manage` publication/origin lifecycle persistence, immutable events, direct-write revocation, and legacy anonymous analytics disabling. Database proof remains required.
- [x] Require a resolved active publication for embedded booking rendering, emit a fail-closed `frame-ancestors` policy, and update the optional loader to use constrained cross-window messages without `*`. Normal top-level booking links remain available.
- [x] Wire `/dashboard/embed` to bounded authoritative envelopes with create, copy, origin rotation, revocation, denied/loading/empty/conflict/recovery, accessible confirmation, and responsive development-fixture evidence. A copied snippet is not represented as externally live.
- [x] Add source contracts and a rollback-only disposable authority runner for tenant/capability/isolation denial, exact-origin validation, frame-policy resolution, stale/replay/collision behavior, revocation, public fallback, direct-write rejection, and disabled legacy anonymous analytics.
- [x] Create the Phase 6 verification record and DevOps handoff. Keep custom-form embeds, custom domains/DNS ownership, analytics, quotas/load-abuse proof, CDN behavior, newsletter/form delivery, and external integrations explicitly deferred.
- [ ] Run `pnpm run test:security:governed-booking-embed-local` successfully against an approved disposable/restored loopback target. The guarded runner currently refuses before connection when `P6_LOCAL_DATABASE_URL` is absent; it has not been run against a database.
- [ ] Obtain controlled DevOps migration, CSP-header, browser-frame/fallback, and rollback-rehearsal proof before claiming Phase 6 operational release readiness.

### E2.6 — Phase 7 governed booking communications (first durable-intent slice)

- [x] Record the bounded Phase 7.1 decision in `docs/phase-7-governed-communication-intents-scope-2026-08-27.md`: database-owned booking lifecycle intents and redacted operator state first; all provider delivery and customer action-link activation remain blocked.
- [x] Replace legacy best-effort notification/provider/webhook/calendar side effects in source with a durable, idempotent, tenant-scoped communication-intent lifecycle that cannot state `sent` or `delivered` without separately governed provider evidence. Database/deployment proof remains required.
- [x] Add `communications.manage` authority, RLS, immutable audit state, direct-write revocation, source-visible gated discovery, and explicit legacy notification/cron/credential-config containment. The legacy `notifications.manage` key is removed rather than retained as an authority alias.
- [x] Add canonical `/dashboard/communications` read-only redacted state with loading/empty/denied/error/recovery and development-fixture browser evidence. It exposes no sends, retries, template changes, credentials, raw recipient data, or action-token copies.
- [x] Add source and rollback-only disposable tests for owner/delegate allow, staff/unlinked/cross-tenant denial, trigger/idempotency/state integrity, direct-write denial, legacy dispatcher/cron denial, and delivery-disabled truth. Create Phase 7 verification/handoff records.
- [ ] Run `pnpm run test:security:governed-communication-intents-local` successfully against an approved disposable/restored loopback target. Without `P7_LOCAL_DATABASE_URL`, the guarded runner correctly refuses before connecting; no database has been touched.
- [ ] Obtain controlled DevOps migration, database/RLS, booking-trigger, disabled-delivery, legacy-containment, and data-preserving rollback-rehearsal proof before presenting Phase 7.1 as operationally release-ready.
- [ ] Keep customer action links, confirmation/decline/reschedule workflows, consent/opt-out, templates, reminders, queues/workers, email/SMS/WhatsApp/voice/QBX, AI, webhooks, calendar write-back, analytics, SDK/MCP, providers, and automation deferred until their dedicated authority, abuse, retention, provider-result, recovery, approval, and independent-evidence gates pass.

### E2.7 — Phase 8 governed developer keys (disabled lifecycle slice)

> **Completion rule:** Phase 8 begins with tenant-governed, test-only credential lifecycle evidence, not a usable developer platform. Public API access, webhooks, SDK/MCP, scopes, traffic, provider actions, and automation remain explicitly retired until separately governed.

- [x] Record the bounded Phase 8 decision in `docs/phase-8-governed-developer-keys-scope-2026-08-27.md`: one-time secret disclosure only during authorized issuance; persistently disabled test records; redacted normal reads; exact tenant capability; and no active endpoints.
- [x] Add database-owned governed key/event lifecycle authority with immutable evidence, one-time issuance return, versioned revoke, redacted read RPC, direct-table privilege revocation, tenant RLS, and `developer_keys.manage`. Database proof remains required.
- [x] Retire legacy API-key helpers, every `/api/v1/*` route, generic/customer webhook helpers, and the webhook cron before authentication, data access, signing, delivery, queueing, retries, or external work can occur.
- [x] Add the canonical `/dashboard/developers` console and retire the legacy `/account/developers` surface. The canonical console provides loading/no-workspace/denied/error/recovery/empty states, one-time issuance display, redacted lifecycle records, and development-fixture browser evidence.
- [x] Add source contracts, a rollback-only loopback-only authority runner, Phase 8 verification record, and DevOps handoff for authorized issuance/revocation, redaction, tenant isolation, direct-write denial, immutability, stale-version denial, no reactivation, and legacy API/webhook containment.
- [ ] Run `pnpm run test:security:governed-developer-keys-local` successfully against an approved disposable/restored loopback target. Without `SECURITY_TEST_TARGET=p8-local-disposable` and `P8_LOCAL_DATABASE_URL`, the guarded runner correctly refuses before connecting; no database has been touched.
- [ ] Obtain controlled DevOps migration, database/RLS, one-time-secret/non-recovery, API/webhook `410` containment, application, egress, and data-preserving rollback-rehearsal proof before presenting Phase 8 as operationally release-ready.
- [ ] Keep public API access, scopes, key rotation, SDK/MCP, webhooks, queues/workers, retries, cron actions, providers, calendar write-back, customer action links, email/SMS/WhatsApp/voice/QBX, AI, analytics, custom domains/DNS, and automation deferred until their dedicated authority, abuse, privacy/retention, observability, recovery, approval, and independent-evidence gates pass.

### E2.8 — Phase 9 governed disaster-recovery health (read-only evidence slice)

> **Completion rule:** Phase 9 governs visibility of redacted recovery evidence only. It does not constitute backup, restoration, drill, alerting, monitoring, automation, or production-recoverability completion.

- [x] Record the bounded reliability decision in `docs/phase-9-governed-dr-health-scope-2026-08-27.md`: aggregate and redacted health facts, explicit `current`/`stale`/`unknown` truth, dedicated authority, and no control surface.
- [x] Add database-owned governed DR-health and drill read RPCs; direct-table privilege revocation; super-admin enforcement; aggregate/redacted projections; canonical `/dashboard/reliability`; local fixture; and retirement of legacy backup/restore/drill/WAL/alert/hook surfaces.
- [x] Add source contracts, a rollback-only loopback-only authority runner, browser fixture, Phase 9 verification record, and DevOps handoff. The production build, focused reliability contracts, release contracts, and local browser fixture pass.
- [ ] Run `pnpm run test:security:governed-dr-health-local` against an approved disposable/restored loopback target only. With no `SECURITY_TEST_TARGET=p9-local-disposable` and `P9_LOCAL_DATABASE_URL`, the runner correctly refuses before connection; no database has been touched.
- [ ] Obtain controlled migration, database/RLS/redaction, legacy-operation containment, app/egress, independently approved recovery-rehearsal, and data-preserving rollback evidence before calling Phase 9 operationally ready.
- [ ] Provide an approved isolated backend target or explicit test-environment skip policy for the existing `tests/unit/domain-isolation-server.test.ts` integration suite; it currently times out rather than being weakened to make the full unit suite green.
- [ ] Keep backup creation/storage, restore execution, drills, WAL management, retention, verification workers, monitoring, alerts, notifications, providers, webhooks, queues/workers, cron, APIs/SDK/MCP, AI, customer action links, and autonomous remediation deferred pending their dedicated authority, safety, privacy/retention, observability, incident/rollback, controlled-evidence, and approval gates.

### E2.9 — Roadmap content-operations reconciliation publication

- [x] Commit and normally push `docs/roadmap-content-operations-reconciliation-2026-08-27.md`, then verify the resulting `main` SHA through GitHub before treating the content-delivery sequence as shared repository guidance. Published and GitHub API verified at `main` SHA `3d88b1ae98417beb321bdae7d82c26dd069bff78`.

### E3 — Incident management, observability, and disaster recovery

- [ ] Establish structured application, audit, security, and job-event telemetry with tenant-safe correlation IDs, request IDs, redaction, retention policy, and least-privilege operational access.
- [ ] Define service-level indicators and alert thresholds for booking admission, API availability, background-job age, error rate, queue depth, provider failures, rate-limit rejection, backup freshness, and restore-rehearsal health.
- [ ] Build an incident console and runbooks for dependency outage, database rollback, accidental deletion, bad deploy, tenant data leak, credential compromise, abusive traffic, email/SMS/voice outage, and regional unavailability.
- [ ] Implement tested operational controls for maintenance mode, feature kill switches, per-tenant suspension, webhook disablement, outbound-provider circuit breaking, queue pausing, and safe replay after recovery.
- [ ] Run tabletop and disposable-environment disaster simulations for bad migration, database restore, queue replay, provider outage, and compromised credential; attach lessons, remediation, and rerun evidence to the release ledger.

### E4 — Product surfaces and governed expansion

- [ ] Deliver the visible CMS, Posts, Pages, Newsletter, Forms, booking embed, and QBX Recovery workspaces in the deployable dashboard with direct routes, permission-filtered navigation, truthful empty/degraded states, server authority, responsive evidence, and release-boundary labels.
- [ ] Keep standalone form embeds, public newsletter expansion, customer webhooks, API keys, SDK, MCP, domains, and autonomous agent actions withheld until their corresponding authority, abuse, lifecycle, observability, accessibility, and disaster-recovery gates are evidenced.

### E4.1 — Dashboard information density and task-first hierarchy

- [ ] Audit every authenticated dashboard route for duplicate page labels, repeated shell context, decorative status copy, instructional paragraphs, and safety text that can be reduced without concealing an action, authority boundary, degraded state, or recovery requirement.
- [ ] Replace generic hero headings and long introductory prose with concise route titles, task-first primary actions, contextual empty states, and disclosure-on-demand help; retain accessible names and clear error explanations.
- [ ] Establish and test an authenticated dashboard content-density contract at desktop and phone widths so high-frequency work surfaces prioritize data and controls over repeated explanation.
- [ ] Publish the decluttering increment only after representative owner, denied, loading, empty, and degraded route states retain truthful permission and operational messaging.

### E4.2 — Minimal editorial workspace and governed customization

- [ ] Establish a restrained editorial dashboard system: a quiet shell, compact typography hierarchy, content-first lists and forms, low-chrome navigation, and a limited semantic color system that avoids decorative panel density.
- [ ] Introduce a user-scoped, reversible workspace-preference model only where the stored state has an explicit authority owner, bounded schema, accessible control, deterministic default, and failure-safe fallback; do not expose cosmetic controls that imply tenant-wide or operational authority.
- [ ] Apply the system to representative high-frequency Overview, Bookings, Content, and Recovery surfaces, preserving direct route permissions, truthful empty/loading/degraded states, and mutation boundaries.
- [ ] Validate desktop and phone visual hierarchy, keyboard operation, reduced-motion behavior, preference persistence/fallback, permission denial, and unavailable-data states before publishing any editorial redesign increment.

### E4.3 — Phase 10 content-operating-system dashboard rebuild

> **Completion rule:** Rebuild the actual shared dashboard shell and task-first home surface so governed booking and content products are discoverable without representing Phase 11–18 release-gated capabilities as active or enabling a publication, newsletter-delivery, public-form, embed, or automation path.

- [ ] Replace the dense shared authenticated navigation with a compact, route-authority-preserving structure that foregrounds Schedule, Booking, Content, Capture, and Settings work while retaining direct deep-link access.
- [ ] Rebuild the actual `/dashboard` home as a concise operator surface with booking signals and a governed product-launchpad; include Posts, Pages, SEO, Forms, Newsletter, and Booking embed entry points with truthful state labels rather than generic instructional prose.
- [ ] Establish and apply the approved Daylight Relay visual system—light neutral canvas, ink typography, one restrained blue-green action accent, low-chrome panels, compact type rhythm, accessible focus, and reduced-motion-safe interactions—to the shared shell and representative content entry view.
- [ ] Preserve truthful loading, empty, denied, unavailable, and recovery states, route guards, capability filtering, tenant boundaries, and all Phase 7–9 external-operation retirements; no redesign control may imply operational authority it does not hold.
- [ ] Add focused source and DEV-only browser evidence for desktop and 375-pixel mobile navigation, content-feature discoverability, keyboard behavior, overflow, and browser-console health. Report live-dashboard findings separately when authenticated browser evidence is unavailable.

> **Source candidate evidence — 2026-08-28:** The actual shared shell, owner Decision Deck, governed content workspace, and DEV-only inert fixture have been rebuilt and verified locally. Focused source contracts passed 60 assertions; the local Chromium fixture passed owner-home, desktop content, and 375 px keyboard-sheet scenarios; `build:production` including its SSR checks passed. See `docs/phase-10-dashboard-rebuild-verification-2026-08-28.md`. These items remain unchecked deliberately: the authenticated live dashboard still redirects to `/auth` in the available browser session, no production build has been deployed or inspected, and no source-only content capability is thereby operationally released.

---

## Release-gate remediation program — 2026-08-22

> **Gate state:** The 22 August 2026 release gate is **NO-GO**. These phases are a remediation plan only; do not mark any item complete until its focused tests and the complete release gate pass.

### RG-1 — Repair responsive public navigation

- [x] Identify and correct the shared navigation state/event path that leaves desktop mega-menu controls closed at 1440 px and mobile navigation closed at 375 px.
- [x] Preserve semantic disclosure state, keyboard operation, focus management, reduced-motion behavior, and close-on-navigation behavior while repairing the controls.
- [x] Add stable breakpoint-specific browser tests for 375, 1024, 1280, and 1440 px, then verify the local focused navigation release checks pass; live verification remains a post-deployment gate.
- [x] Trace the pointer, keyboard, escape, outside-interaction, and breakpoint-transition behavior in the current public navigation before changing the component contract.
- [x] Use one controlled disclosure model for desktop menu triggers and one controlled dialog/drawer model for mobile navigation; expose accurate `aria-expanded`, `aria-controls`, and accessible labels.
- [x] Verify tab order, Escape close, focus return, focus containment for the mobile drawer, and intentional desktop-menu close behavior with focused Playwright coverage.

### RG-2 — Restore browser and public-route gate reliability

- [x] Replace the aggregate mobile route budget with per-route diagnostics and explicit route-level timeouts, without masking slow or aborted navigations.
- [x] Correct the sitemap smoke assertion so XML is validated as XML rather than being incorrectly required to contain an HTML title.
- [x] Investigate the observed `/pricing` navigation abort, retain a regression test, and rerun the complete local public browser and smoke suites; the per-route local regression no longer reproduces the abort.
- [x] Capture document response status, final URL, elapsed navigation time, request failures, browser errors, and a route-specific diagnostic artifact for every failed public navigation.
- [x] Treat `ERR_ABORTED`, missing document responses, non-2xx/3xx documents, missing main landmarks, overflow, and client errors as independently reported failures rather than allowing retries or aggregate budgets to hide them.
- [x] Parse sitemap responses as XML, validate the sitemap document shape and expected canonical locations, and preserve a raw response excerpt whenever the XML contract fails.

### RG-3 — Reconcile release-contract and static-unit assertions

> **Atmospheric texture boundary:** Reserve the aurora for shell atmosphere, onboarding moments, and selected high-level focus areas. Do not use gradient texture inside tables, forms, destructive dialogs, or every panel.

- [x] Inventory every failed `pnpm test` and `test:release:contracts` assertion, classify it as product defect, stale assertion, stale documentation contract, or missing test environment.
- [x] Decide and implement the intended security policy for unknown public-tracking properties, including caller-controlled tenant and user fields, then test the chosen behavior end-to-end.
- [x] Reconcile SEO preload, Decision Deck/Workline, canonical dashboard, release-sequence, and TODO/signature contracts with the implemented product behavior; never weaken a security or access-control requirement only to satisfy a static test.
- [x] Define an explicit allowlist for public tracking payload fields, reject unknown/caller-controlled authority fields before storage or forwarding, and retain regression tests for field pollution and prototype-shaped input.
- [x] Reconcile first-viewport asset preload constants with the actual accessible logo/image markup; preload only assets consumed by the rendered initial shell with correct `as`, type, and fetch-priority semantics.
- [x] Separate source-contract corrections from product-code repairs, record the rationale for every updated expectation, and preserve immutable canonical booking, workspace access, and release-order safeguards.

### RG-4 — Close remaining quality and environment gates

- [x] Make lint execution bounded and deterministic, diagnose its current non-completion, and require a clean lint result in the release gate.
- [x] Provision an isolated disposable environment for authenticated role, tenant-isolation/RLS, and credentialed SDK/API mutation suites; never use production customer data for these tests.
- [ ] Run the entire unit, contract, browser, accessibility, authenticated, integration, and production-build gate against the exact deployment revision; attach the final machine-readable evidence before declaring release readiness.

### RG-5 — Reopen certification regressions discovered on 2026-08-26

- [ ] Make the production build reproducible in the release runner through its documented non-secret public Supabase build configuration; do not bypass or weaken `verify-production-build-env.mjs`, hard-code configuration, or substitute a Vite development/preview server for the Node production artifact.
- [ ] Repair and prove the real public-navigation interaction contract at 1440 px and 375 px: desktop trigger click must expose its labelled menu with truthful `aria-expanded`; mobile trigger click must expose the labelled modal dialog; keyboard, focus return, escape, outside interaction, and close-on-navigation behavior must remain covered.
- [ ] Restore a stable browser-certification runner before accepting the multi-route sweep: resolve the 98% inode-pressure condition and demonstrate that the existing page-crash checks pass without retries, ignored errors, reduced route coverage, or relaxed assertions.
- [ ] Re-run the exact-revision Node production build and complete browser gate after RG-5 repairs; attach raw machine-readable evidence and retain a NO-GO decision until every release gate is green.
- [ ] Classify and reconcile the full-suite static-contract drift revealed on 2026-08-26. Restore only evidence-backed production behaviors and their source-of-truth records; do not mark historical R4–R10 delivery rows complete, loosen assertions, or backfill claims merely to obtain a green test suite.
- [ ] Establish an auditable release-suite ownership model: each release-blocking contract must either be actively maintained with a matching implementation, intentionally retired with a documented replacement, or kept outside the release gate until its planned capability has verifiable runtime evidence.
- [ ] Audit the dashboard implemented and published from the actual GitHub-backed repository, then correct verified dashboard gaps only in that repository; do not use or present the separate bootstrap project as a dashboard implementation or preview.

---

## 0. Current Truth and Release Position

The product has three important authority surfaces: public marketing, subscriber operations under `/dashboard`, and customer/account surfaces under `/account` and tenant booking routes. These boundaries must remain explicit. Management, staff, and customer contexts must not be blended merely to simplify navigation or screenshots.

The repository contains a substantial frontend and backend foundation, typed SEO and content contracts, self-hosting documentation, Supabase and Redis integration points, security assessment artifacts, and local P0/P1 security-contract tests. The current production site does not reflect all of that work.

### Verified production gaps

| Surface                                                                    | Verified live state                                                        | Required correction                                                                                             |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/features`                                                                | Compact eight-card page, approximately 75 visible words                    | Wire and deploy a substantial product-proof page with governed long-form content.                               |
| `/pricing`                                                                 | Placeholder: `Plans are being finalized.`                                  | Publish truthful commercial structure, qualification path, FAQ, billing terms, and lead capture.                |
| `/blog`                                                                    | `No posts yet.`                                                            | Ship an editorial hub, pillar pages, supporting articles, taxonomy, author/date metadata, and internal linking. |
| `/docs`                                                                    | `No docs yet.`                                                             | Ship task-oriented public documentation with navigation, search, versioning, and failure-path guidance.         |
| `/contact`                                                                 | Three mail links only                                                      | Ship a lead-generation flow with qualification, consent, abuse controls, confirmation, and routing.             |
| `/legal/privacy`, `/legal/terms`, `/legal/refunds`                         | 404                                                                        | Publish reviewed canonical legal routes and link them globally.                                                 |
| `/why-que`, `/solutions`, `/documentation`, `/resources`, `/refund-policy` | Added locally in the latest source slice but not yet visible in production | Confirm build/deployment pipeline and verify each route after rollout.                                          |

### Current security position

Local security-contract suites pass for CSRF, anonymous tracking, and webhook signing. SCIM and webhook hardening are in progress. RLS, cross-tenant isolation, Redis failure behavior, SSRF canaries, authenticated E2E, restore rehearsal, and production observability still require a disposable self-hosted environment. These are release gates, not optional follow-up work.

### Bounded local adversarial security assessment — 2026-08-24

- [x] Inventory current authentication, authorization, tenant-isolation, resource-limit, file-access, dependency, and container-hardening controls together with their existing non-production tests.
- [x] Run non-destructive local regressions for race-sensitive authorization paths, cross-tenant access denial, resource-limit bypass resistance, upload/file-access boundaries, and unsafe execution-path safeguards using disposable fixtures only.
- [x] Run dependency and container configuration checks, classify confirmed findings by evidence and exploitability, and avoid claiming coverage for unexecuted live or malware-based attack scenarios.
- [x] Add or refine reusable `tests/e2e` security regressions for confirmed behavior, document a later non-production integration boundary for approved external security tooling, and rerun the focused suite before delivery.
- [ ] Revoke or rotate every credential represented by a redacted historical documentation value; approve and coordinate any repository-history cleanup separately from this working-tree remediation.

### Repository-controlled security remediation — 2026-08-24

- [x] Verify the current private-media proxy, edge-image hardening, and credential-redaction fixes against source and deployment configuration without touching the production service.
- [x] Strengthen the disposable tenant-isolation test path and its environment preflight so cross-tenant proof can run reproducibly only against an explicitly local or self-hosted test stack.
- [x] Run focused regression, integration-readiness, configuration, and production-build validation; document remaining external credential rotation and historical-repository actions separately.

### Browser QA release gate — Playwright

- [ ] Run Playwright browser tests against the current production candidate at desktop, tablet, and mobile viewports; capture navigation, interaction, responsive-layout, console, and network evidence.
- [ ] Fail the release gate for uncaught browser exceptions, React hydration failures, failed first-party requests, inaccessible keyboard flows, horizontal overflow, or broken interactive controls.
- [ ] Run the authenticated owner, staff, and customer flows using disposable verified test accounts in a non-production tenant; record any gaps that cannot be exercised without approved credentials.
- [ ] Fix every reproducible failure, rerun the full browser suite, and attach the final machine-readable report before deployment.

### Public-interface contrast remediation

- [x] Audit all public-page foreground/background, icon, focus, hover, disabled, and button combinations against WCAG AA contrast requirements at every responsive breakpoint.
- [x] Correct the global navigation “Start with QUE” call to action so its text, icon, and keyboard-focus treatment remain clearly legible on the lime action surface.
- [x] Consolidate approved contrast-safe action tokens and replace lower-contrast public-page usages without weakening the Signal Atlas visual system.
- [ ] Re-run contrast repairs in the browser against the production candidate after the operational Supabase environment is supplied, then include the result in the deployment release gate.

### Comprehensive accessibility release audit

- [x] Exercise keyboard-only navigation, skip links, focus order, menu disclosure behavior, modal dismissal, and CTA routing across all 21 public routes at mobile and desktop breakpoints.
- [x] Audit public-route screen-reader semantics: landmarks, headings, accessible names, form instructions, control state, errors, live regions, and page titles.
- [x] Produce a detailed contrast inventory for repaired public actions, identifying measured ratios and whether each meets WCAG AA or AAA normal-text criteria.
- [x] Audit dashboard and logged-in workspace components for low-contrast text, placeholder, focus, semantic, and keyboard-accessibility defects without accessing real customer data.
- [x] Remediate confirmed defects, rerun affected checks, and publish a traceable accessibility report before deployment.
- [ ] Run the workspace semantic and keyboard audit using a disposable owner storage state whose origin matches the production-candidate URL; complete the manual VoiceOver/NVDA release matrix before claiming full assistive-technology validation.

### Repository verification

- [x] Synchronize the working tree with `origin/main` and confirm the resulting revision.
- [x] Inspect `BUGS.md` for a recorded timestamp and timezone, then report whether its metadata is sufficiently traceable.

### Deployment blocker remediation

- [x] Replace the Bun 1.1 Docker build path with a pinned Node.js and pnpm build chain compatible with the repository lockfile and production runtime.
- [x] Eliminate or safely bypass the Rolldown/Nitro SSR circular-chunk failure on clean Docker builds, without relying on a stale Docker cache.
- [x] Add a clean, cache-free Docker build and container-start validation path that fails clearly if the first SSR request cannot complete.
- [x] Document server-local time as `Europe/Berlin` and operating/log-review time as `Asia/Dhaka`, including ISO-8601 timestamps with numeric offsets.
- [x] Update `BUGS.md` from open blockers to verified fixes only after a clean build and runtime validation succeeds.
- [ ] On the Germany host, execute `docker compose build --no-cache`, start the configured container with real Supabase variables, and record the first `healthz` response before closing DPL-001 and DPL-002 completely.
- [x] Reproduce the reported deployment failure through an actual clean local container build and first HTTP request; preserve the exact failure output.
- [x] Fix the verified container failure and rerun a clean container build, container start, and first-request check before reporting the deployment path as working.

### Dashboard workspace resolution follow-up

- [x] Reproduce the authenticated dashboard workspace-resolution failure with a disposable account and capture the failing API/data-contract path without accessing customer workspace data.
- [x] Repair the root cause so a valid member resolves its assigned workspace and an unassigned account receives a truthful, recoverable state without masking backend faults.
- [x] Eliminate actionable dashboard console failures, including invalid analytics tracking responses and unnecessary logo preloads, then rerun the authenticated responsive browser gate.
- [ ] Trace the reported production signed-in account’s unlinked-workspace state and repair the verified data-link or authorization-resolution defect without exposing tenant records.
- [ ] Restore the signed-in live dashboard’s sidebar navigation and booking/management workflows after capturing the exact authenticated production failure and its access-state cause.
- [x] Write and approve an owner-first dashboard UX brainstorm covering individual, team, and enterprise workspace models before implementation.
- [x] Implement first-run owner workspace creation so a newly registered account can create and manage its own booking workspace without an external account-owner assignment.
- [ ] Rebuild the role-aware dashboard and responsive navigation around distinct individual, team, and enterprise operating contexts, with tested empty, loading, recovery, and management states.
- [ ] Capture the authenticated owner dashboard overview failure with Playwright, preserving failing request and browser-error evidence without exposing tenant data.
- [x] Trace and repair the owner workspace-pulse query or dependency that produces the “Your workspace overview could not load” recovery state.
- [x] Ensure workspace booking addresses render as the canonical `https://que.qubickle.com/<username>` path unless an approved custom domain is configured.
- [x] Bound authenticated workspace access and permissions queries so an unavailable upstream dependency resolves to an accessible retry state rather than an indefinite dashboard skeleton.

### Workspace sidebar redesign — 2026-08-23

- [x] Audit the authenticated sidebar’s route model, permission filtering, loading/recovery states, and existing shared UI primitives before changing its structure.
- [x] Implement a responsive component-library sidebar with a stable desktop rail, a keyboard-safe mobile drawer, clear active-state hierarchy, and protected-route affordances that do not imply unauthorized access.
- [ ] Validate desktop, tablet, and mobile navigation; keyboard focus and Escape behavior; role-boundary presentation; and client hydration before marking the redesign complete.

### Collapsed rail and workspace color correction — 2026-08-23

- [x] Diagnose and repair the collapsed desktop rail so icon navigation, active state, tooltip behavior, and accessible labels remain functional at the compact width.
- [x] Replace the lime-led workspace primary color with a calmer focus-oriented accent across workspace action, active, focus, and status-adjacent tokens without reducing text contrast.
- [x] Re-run focused navigation contracts, the workspace contrast audit, and a production build after the collapsed-rail and color-system correction.

### Owner dashboard and account shell audit — 2026-08-23

- [x] Inventory the owner-visible dashboard, nested dashboard, and authenticated account routes with non-destructive audit coverage and explicit permission-boundary handling.
- [ ] Test route hydration, shell geometry, navigation links, responsive breakpoints, and browser-console errors across the authorized owner dashboard and account views. Live revalidation must run after the current source repair is deployed; several owner links are intentional permission boundaries for the authorized account.
- [ ] Diagnose and repair confirmed nested-shell or account-layout defects, then re-run the affected browser and source-level regression checks. Source contracts, focused lint, contrast audit, and production build pass; a populated Locations visual fixture and post-deploy browser sweep remain outstanding.

### Workspace sidebar rebuild and animated accent correction — 2026-08-23

- [x] Inspect and document the current desktop expanded, desktop collapsed, tablet, and mobile sidebar failures with browser evidence instead of relying on source assumptions.
- [x] Rebuild the workspace navigation rail, compact icon state, accessible labels/tooltips, mobile drawer, and daily dock as one coherent responsive navigation system.
- [x] Replace every lime-led workspace action/active/focus treatment with a calm cobalt animation system that respects reduced-motion and preserves accessible contrast.
- [x] Validate every sidebar state and primary navigation link at 375, 768, 1280, and 1536px with browser interaction and focused regression checks. Local populated-fixture Playwright contract passed; workspace contrast audit reports 44 pairs and zero normal-text failures; focused lint and production Node build passed.

### Complete workspace navigation replacement — 2026-08-23

- [x] Define and document a new component-library-led sidebar composition instead of retaining the legacy workspace rail structure.
- [x] Replace the desktop rail with a newly structured shadcn-style sidebar: branded header, searchable or command-ready navigation surface, grouped routes, active-route treatment, compact icon mode, and account/workspace utility area.
- [x] Replace the tablet and mobile navigation with a deliberately composed drawer and dock that share route hierarchy, touch ergonomics, focus management, and compact visual language with the desktop system.
- [x] Rework all breakpoint-specific navigation styles and remove obsolete legacy rail styling that conflicts with the replacement hierarchy.
- [x] Validate the complete replacement through interactive browser tests, keyboard paths, reduced-motion behavior, contrast checks, and production compilation at 375, 768, 1280, and 1536px. The local populated-fixture contract passes 3 scenarios, focused lint passes, contrast audit reports 44 pairs and zero normal-text failures, `build:production` including SSR verification passes, and `git diff --check` is clean.

### From-scratch workspace navigation reset — 2026-08-23

- [x] Discard the visually similar navigation composition and define a recognizably different desktop information architecture, rather than another left-rail refinement.
- [x] Build the new workspace navigation from scratch with a different spatial model, route presentation, active-state language, utility placement, and compact behavior.
- [x] Build a corresponding mobile navigation model that is not a scaled copy of the desktop rail, while preserving direct access to daily work and the complete route tree.
- [x] Remove or replace now-obsolete replacement-sidebar markup and styles once the new model is in place; do not retain competing visual systems. The unused `WorkspaceSidebar` component was removed; the new `WorkspaceCommandBridge` is the only authenticated navigation component wired into `TeamShell`.
- [x] Validate the visual difference, keyboard paths, touch paths, reduced motion, contrast, and responsive geometry in the browser before describing the reset as complete. The local fixture browser contract passes 3 scenarios across 375, 768, 1280, and 1536px; focused lint, 44-pair contrast audit with zero normal-text failures, production Node build with SSR verification, and `git diff --check` pass.

### Reported compact sidebar alignment defect — 2026-08-23

- [ ] Identify whether the reported half-open icon column is the deployed legacy rail, an obsolete local style layer, or an active responsive breakpoint path; capture the actual rendered geometry before changing code.
- [ ] Correct true compact-state geometry so navigation icons are centered, labels are fully absent or fully present, hit targets remain aligned, and workspace content has a matching offset.
- [ ] Verify compact and expanded transitions at desktop widths plus the corresponding tablet/mobile navigation states in the browser before closing the defect.

### Deployed dashboard React #520 runtime failure — 2026-08-23

- [x] Map the deployed `index-DPrHh_x-.js` React #520 error and its non-iterable destructuring cause to the exact legacy source module and release artifact; do not attribute it to the new local navigation without evidence. The reported bundle offset resolves to Hugeicons’ iterable icon-payload destructure; the local `LoadingBox` passed `icon={null as never}` while glyph modules were resolving.
- [x] Reproduce the failure against an equivalent local route in development mode to obtain an unminified component stack, while keeping all production operations read-only.
- [x] Correct the invalid destructuring or hook return contract and add a focused regression test for the previously failing execution path. `LoadingBox` now renders a plain, labelled loading placeholder rather than passing a null descriptor to Hugeicons; the icon adapter unit regression and extension-free dashboard browser contract pass.
- [ ] Use the supplied deployed DOM evidence to repair the legacy `workspace-rail` compact-state geometry if it remains the production navigation path: a collapsed rail must hide all labels, center icons, and match its content offset.
- [x] Validate a production-target build plus authenticated local browser path without React exceptions before preparing a deployment handoff. Production Node build with SSR verification, focused lint, and the four-scenario local browser contract pass; the current live deployment remains an older release and must be updated before it can be rechecked.

### QUE visual-system redesign — 2026-08-23

- [x] Replace the fragmented visual language with **Signal Meridian**: an editorial mineral-night public surface and deep mineral workspace joined by Meridian Blue for decisive action and Signal Coral for momentum. Public and product surfaces now share typography, hue logic, icon treatment, interaction rhythm, and accessibility principles while retaining distinct narrative composition.
- [x] Correct the repeated public-site issue verified on `/` and `/features`: the flagship landing has an asymmetric image-backed product-storytelling stage, the shared navigation no longer relies on acid-lime as its default action signal, and the late stylesheet layer unifies public components without cloning one hero composition across routes.
- [x] Research the requested reference families and translate the useful principles—clear operating-story hierarchy, commercial action focus, and evidence-bearing product stages—into original QUE components and copy. Reference findings and the chosen direction are recorded in `ideas.md`.
- [x] Define a high-contrast palette that retires eye-straining lime as the primary product signal. Meridian Blue now owns decisive action, Signal Coral is reserved for forward momentum, and the dark workspace declares explicit semantic surfaces, foregrounds, borders, inputs, and native-control treatment.
- [x] Standardize icon treatment through a normalized Lucide-based facade with consistent 1.9-weight navigation strokes, clear active states, and 44px minimum workspace destination and menu targets. Motion is limited to transform/opacity state feedback, respects reduced motion, and preserves keyboard access.
- [x] Generate and use original product-storytelling visuals for the flagship hero, booking, capacity, and follow-up moments. Their durable storage paths are embedded only in the public presentation component; existing product screenshots remain limited to relevant supporting evidence.
- [x] Validate the rebuilt public and workspace foundations: flagship Playwright contract passed 8 scenarios; its two keyboard/hydration interaction cases passed in isolation; dashboard visual fixture passed 3 of 4 initial scenarios and the aborted wide case passed cleanly on isolated rerun; brand, asset, landing, and motion units passed 109 assertions; workspace contrast reported 44 pairs with 0 normal-text failures; focused lint and `git diff --check` passed; the production Node/SSR build verifier passed with inert local build arguments.

### Dashboard operating-system redesign — 2026-08-23

- [x] Create a dashboard-specific experience brief that turns the current contained sidebar, workspace canvas, decision deck, booking table, service management, and operational controls into one hierarchy of daily work, not a public-site skin applied to admin routes.
- [ ] Audit every accessible `/dashboard/*` surface family at mobile, tablet, desktop, and wide breakpoints; rank the shell, overview, bookings, calendar, inbox, services, team, locations, profile, leads, forms, analytics, billing, integrations, and empty/loading/error states by visual and operational impact.
- [ ] Replace mismatched dashboard icon treatments with one normalized semantic icon system, improving recognition, selected states, status signals, and focus visibility without introducing decorative motion that obscures operational meaning.
- [x] Establish an accessible dashboard palette and elevation model distinct from the editorial public site: deep operational surfaces, restrained blue action, coral attention, calm data colors, readable dense tables, and no lime-first controls.
- [x] Generate and integrate original dashboard-specific visual assets only where they clarify real product state, such as operational empty states, onboarding guidance, or a high-value overview moment; do not use decorative imagery in dense work flows.
- [x] Rebuild the workspace shell and the highest-impact dashboard surfaces with responsive layout, 44px controls, keyboard paths, reduced-motion support, and genuine loading/error states, then run browser, accessibility, contrast, and production-build gates before delivery.

> **Dashboard redesign local evidence — 2026-08-23:** the overview now uses a decorative, aria-hidden operational horizon; the schedule empty state uses a decorative capacity signal; the contained sidebar uses the canonical QUE mark; and the bookings workbench uses one shared icon facade. At 375px the dense desktop table is replaced by readable booking cards with exposed customer, contact, service, staff, time, and status controls; tablet and larger retain the dense table. The populated fixture passed at 375, 768, 1280, and 1536 pixels; the sidebar fixture passed desktop, mobile, tablet, and reduced-motion paths; the workspace contrast audit found 44 pairs with 0 normal-text failures; focused lint and `git diff --check` passed; and the production Node/SSR build completed with inert local validation variables. Local Vite can reload if Playwright writes artifacts inside the watched repository, so the Playwright configuration now supports an external `PLAYWRIGHT_ARTIFACTS_DIR` for reliable local visual runs. Pre-existing Vite/deprecation warnings remain outside this scoped dashboard change.

### Public WCAG and contrast audit — 2026-08-24

- [x] Establish the canonical public route inventory and distinguish public content checks from authenticated or transactional workflows.
- [x] Run read-only automated checks for structural semantics, accessible names, landmarks, keyboard focus, page language, media alternatives, and contrast-related rules across the public routes.
- [x] Inspect representative public routes at mobile and desktop widths to validate rendered foreground/background contrast, visible focus, overflow containment, and motion preferences beyond static source checks.
- [x] Triage findings by WCAG impact, reproduce contrast-critical failures against their rendered styles, and document route-specific remediation priorities without changing production data.
- [x] Deliver a concise audit report that separates verified failures, manual-review items, passing coverage, and audit limitations.

> **Audit evidence:** `docs/public-wcag-contrast-audit-2026-08-24.md` records 21 canonical public routes, 42 mobile/desktop rendered checks, no structural or initial-keyboard blockers under the implemented probes, and verified normal-text contrast failures in shared CTA/selected-control tokens. The document also records two local-candidate `/manus-storage/` 404s as deployment risks, not a claim about the current live site.

### Public contrast and motion repair — 2026-08-24

- [x] Define accessible medium-tone action and selected-control tokens that preserve the Signal Meridian palette while clearing normal-text AA contrast with an unrounded safety margin.
- [x] Replace the shared public CTA, navigation CTA, home action-chip, pricing CTA, and solution-detail selected-control contrast exceptions without altering routes, data, or transactional behavior.
- [x] Add restrained transform/opacity/color-surface motion for the repaired action system, gated by `prefers-reduced-motion` and leaving keyboard interactions immediate.
- [x] Re-run the 21-route mobile and desktop structural/contrast matrix, verify the repaired pairings, and update the audit evidence with the remaining limitations.

> **Repair evidence:** the final solid-surface control scan passed all 21 public routes at 375 × 812 and 1440 × 900 with 0 findings. The 42 route/viewport structural and initial-keyboard checks found no semantic or keyboard problems; five remaining local runtime entries are the known home-route `/manus-storage/` 404 advisories. The production Node/SSR build and SSR verifier passed with inert local validation variables. See `docs/public-wcag-contrast-audit-2026-08-24.md`.

### Public palette, gradients, and motion enhancement — 2026-08-24

- [x] Define a visible Signal Meridian color-world expansion that distinguishes canvas, elevated surface, action, focus, attention, and decorative gradients while preserving measured foreground/background contrast.
- [x] Implement shared, reusable gradient and color-motion layers for high-value public surfaces and interactive controls without applying decoration to dense reading or form areas.
- [x] Gate all non-essential color and transform motion with `prefers-reduced-motion`, preserve visible focus and immediate keyboard feedback, and avoid animated properties that trigger layout.
- [x] Validate the enhanced visual system at mobile and desktop widths, then rerun the full 21-route public control-contrast matrix and structural/keyboard checks.

> **Enhancement evidence:** desktop visual review confirmed a visible deep-horizon/sky/coral palette beyond the button layer. The final 21-route solid-control contrast scan passed at 375 × 812 and 1440 × 900 with 0 findings. The route-aware accessibility audit retained 0 structural and initial-keyboard problems; its 9 counted local advisories were the known home-route image 404 console entries, not semantic, focus, or contrast failures. The production Node/SSR build and SSR verifier passed with inert validation variables.

### Light-mineral public visual rebalance — 2026-08-24

- [x] Define a lighter mineral and porcelain base palette that removes the near-black/deep-blue dominance while retaining a calm, premium operational character and measured text contrast.
- [x] Recompose shared public hero, surface, product-frame, and call-to-action layers around sky-blue, off-white, and controlled coral accents instead of a dark-blue field.
- [x] Preserve the existing reduced-motion, keyboard-focus, and action-state rules while adapting gradients and foregrounds for the brighter rendering context.
- [x] Verify the rebalanced desktop and mobile visual hierarchy, then rerun full public-route rendered-control contrast and structural/keyboard validation.

> **Rebalance evidence:** desktop 1440 × 900 and mobile 390 × 844 review confirmed that the near-black/deep-blue dominance has been replaced by a porcelain/mineral/sky/coral hierarchy, including readable navigation and a graceful product-art fallback. A documentation-card token defect found during revalidation was corrected; the final solid-control contrast matrix returned 0 findings across all 21 public routes at 375 × 812 and 1440 × 900. The route-aware audit retained 0 semantic/initial-keyboard findings in 42 checks, and the production Node/SSR build plus SSR verifier passed with inert validation variables. The 9 local home-route 404 console advisories remain an asset-path deployment follow-up.

### Public light-mineral delivery — 2026-08-24

- [x] Review the exact scoped visual, fallback, audit-helper, roadmap, and report diff while excluding unrelated working-tree changes. Focused Prettier, ESLint, and `git diff --check` gates passed.
- [ ] Create a focused commit for the validated public light-mineral visual and accessibility update.
- [ ] Push the focused commit to `origin/main` and verify the remote reference resolves to the delivered commit.

### Dashboard visual-system redesign — 2026-08-24

- [x] Inventory the authenticated dashboard shell, representative screens, color tokens, icon sources, navigation behavior, and responsive defects without changing workspace or booking behavior. The populated fixture passed at 375, 768, 1280, and 1536 px; the baseline audit records deep-blue overuse, decorative signal density, and mobile crowding without structural regressions.
- [x] Document and select one clean premium dashboard visual direction, including semantic colors, typography, iconography, responsive hierarchy, interaction motion, and accessibility constraints. Cloud Ledger replaces the dark workspace guidance with mineral/porcelain structure, dark mineral type, Ledger Teal actions, sky context, and restrained coral attention.
- [x] Rebuild the shared dashboard foundations: sidebar, topbar, action states, card and table surfaces, status colors, and an internally coherent icon system. The shared override removes dark telemetry, assigns distinct navigation metaphors, adds a resilient authored dashboard horizon, and fixes the 375 px horizon overlap and repeated dock telemetry dots.
- [x] Apply the shared system to representative workspace, bookings, calendar, and settings routes while preserving all existing data paths and control semantics. Today and Bookings passed in four isolated fixture viewports; Calendar received the same page/status primitives and correctly retained its `calendar.view` authorization boundary under the limited fixture.
- [x] Run focused desktop/mobile visual, keyboard/focus, contrast, and behavior-regression validation before delivery. The sidebar fixture passed four desktop/tablet/mobile/reduced-motion cases; 55 authenticated UI/accessibility contracts and the production SSR build passed. All documented Cloud Ledger normal-text foregrounds now pass AA on porcelain. The smoke suite’s external sign-in fixture remains blocked at `Working…`; this is documented as an environment constraint rather than a successful route test.

### Dashboard modern-product refinement — 2026-08-24

- [x] Reassess the current Cloud Ledger dashboard against Ramp/Miro-style operational product principles and identify concrete compositional, density, hierarchy, and brand-expression deficits. The review identifies uniform framed cards, insufficient decisive hierarchy, and color substitution in place of an ownable operational composition.
- [x] Define an upgraded editorial art direction that moves beyond token changes while preserving the accessible mineral/porcelain base and responsive workspace behavior. Ledger Atlas supersedes the card-first Cloud Ledger composition with a three-field work ledger, decision-first briefing, ruled schedule paper, and ownable atlas/flag markers.
- [x] Recompose the shared dashboard shell and high-value daily-work surfaces with stronger information hierarchy, recognizable operational patterns, and clearer moments of emphasis. The shared daily dashboard now opens with a factual Atlas orientation, a singular decision field, an evidence rail, and a ruled schedule field; the desktop navigation targets remain at least 44 px and the mobile dock preserves 48 px targets.
- [x] Apply the refined system to representative populated routes and mobile states without changing booking data, workspace data, or authorization behavior. The populated booking workload now uses an open schedule-ledger plane at 1280 px and a touch-safe workload list at 375 px; all existing filters, view controls, status controls, and data paths remain intact.
- [x] Validate the final design across visual, responsive, keyboard, reduced-motion, contrast, and focused regression checks. The isolated populated fixture passed all four viewport cases after the Ledger Atlas booking pass; earlier sidebar checks cover desktop/tablet/mobile/reduced-motion behavior; focused format, lint, whitespace, and production SSR build gates passed. Remaining live-account authentication smoke constraints remain documented rather than counted as passing tests.

### Cross-surface light visionary system remediation — 2026-08-24

- [x] Build an evidence-backed code-impact map for shared style layers, visual primitives, route shells, icon registries, and test fixtures before changing global visual rules. The local Graphify code-only index contains 6,144 nodes and 12,095 edges with no import cycles; the resulting ownership boundaries and validation protocol are documented in `docs/visual-system-code-impact-map-2026-08-24.md`.
- [x] Evaluate Hallmark, Tally, Ramp, Miro, and the supplied component/motion resources as reference material; select one light, optimistic, accessible product direction rather than copying any third-party site. Daylight Relay adopts Hallmark’s macrostructure discipline and Tally’s bright document-like directness while retaining QUE-owned assets, data behavior, and accessibility guardrails.
- [ ] Define stable shared visual primitives with a documented ownership boundary so public-site and dashboard changes cannot override each other unintentionally.
- [ ] Apply the selected system to representative public and authenticated routes while retaining forms, data behavior, permissions, routing, SEO, and existing keyboard semantics.
- [ ] Run cross-surface contrast, browser-route, responsive, motion, and regression validation before any delivery or Git handoff.

> Evidence preserved: the supplied live DOM renders the legacy `workspace-rail workspace-rail--atlas` with `aria-pressed="true"` while its labels remain present, confirming a half-collapsed state. The live dashboard references `/assets/index-DPrHh_x-.js` (1,579,079 bytes); its public source-map URL returns HTTP 404, so the minified error must be mapped through bundle-offset and source comparison rather than a hosted map.
>
> Local follow-up evidence: after replacing the null glyph descriptor, the populated dashboard fixture completed its initial render and exposed the Command Bridge without React #520. Development console output still contains a separate hydration-attribute warning and pre-existing Vite externalized-module warnings; neither may be described as clean console output until individually resolved or classified.

### Daylight Relay scoped Git handoff — 2026-08-24

- [ ] Review the validated Daylight Relay files against the large unrelated worktree, stage only the public/workspace visual-system, documentation, and tested authorization repair paths, then inspect the staged diff.
- [ ] Create and push a scoped commit to `origin/main`; verify the remote SHA and leave unrelated modifications unstaged.

### Daylight Relay responsive polish — 2026-08-24

- [x] Audit the public flagship and populated workspace at desktop, tablet, and mobile widths for readable action contrast, spacing rhythm, overflow, and touch-target issues before changing the established light system.
- [x] Add a strictly scoped light glass/aurora material layer that preserves opaque text-action contrast, avoids dark-blue visual mass, and falls back cleanly where backdrop filtering is unavailable.
- [x] Apply only purposeful GSAP/CSS motion to the existing public hero and workspace decision surfaces; respect reduced motion, keyboard immediacy, and the existing booking/auth/data behavior.
- [x] Re-run visual, contrast, accessibility, responsive, and production-build validation before any scoped handoff.

### Supplied design-reference adoption — 2026-08-24

- [x] Preserve the supplied Cal.com and Notion design-document structure as reference material; extract compatible hierarchy, typography, spacing, elevation, component, and interaction principles without copying branded assets, copy, or proprietary UI.
- [x] Write a QUE source-of-truth design record that reconciles the supplied references with the existing Daylight Relay constraints: bright light canvas, decisive accessible action color, readable graphite text, original product chrome, and reduced-motion-safe interaction.
- [x] Map the approved QUE system to its public and workspace ownership roots, then validate representative responsive and accessibility behavior before any scoped handoff.

### Dashboard and auth product-surface rebuild — 2026-08-24

- [x] Map every authenticated dashboard and auth route against existing backend capabilities, permissions, and current navigation exposure; identify governed CMS, page/post/newsletter, advanced booking, API, custom-form, and embedding workflows that have no usable frontend entry point.
- [x] Replace the crowded desktop/mobile top bar and generic sidebar language with a simpler responsive shell, original expressive icon metaphors, clear route grouping, and preserved touch, focus, role, and authorization behavior.
- [x] Create minimal, governed capability entry surfaces for the verified hidden backend workflows without inventing data, bypassing permissions, or changing server/database/auth behavior. CMS, pages, forms, booking embed, and newsletter are now manager-gated **Publish** routes; the manager account menu exposes the real scoped API-key screen.
- [x] Validate local fixture and signed-out route behavior, shell responsiveness, keyboard/a11y, and the production build before a scoped handoff. Evidence: 56 static shell-contract checks, 4 serialized sidebar fixtures, signed-out `/dashboard` redirect, focused lint/diff validation, and SSR production build all passed locally; this is not a live-deployment verification.

### Capability registry and safe custom-form embed — 2026-08-24

- [ ] Introduce one typed capability registry that owns each dashboard/account route’s lifecycle status, authority domain, permission, navigation home, public-claim state, and required acceptance evidence; make the workspace navigation and documentation consume it rather than duplicate route truth.
- [ ] Add an explicit governed authorization decision for `/dashboard/domains` before exposing it as a Connect destination, including a route-level authorization test and a clear manager-facing failure state.
- [ ] Specify and implement a standalone custom-form publishing and embed lifecycle: published identity, tenant ownership, form schema freeze/versioning, generated snippet and preview, approved origins, public rate/abuse controls, completion behavior, data retention, and submission handoff to Inbox/Leads.
- [ ] Keep generic custom-form embedding unavailable in primary navigation and public claims until its standalone lifecycle, threat model, and non-production acceptance tests pass; retain the existing booking embed as a separate verified product capability.

### Legacy roadmap reconciliation — 2026-08-24

- [x] Analyze every reachable `roadmap.md` and `roadmap-*.md` record, including reachable revisions, in `devrahmanbd/que`; distinguish delivered legacy scope from deferred planning and reconcile it with the current typed capability registry before adopting any roadmap item. See `docs/legacy-roadmap-complete-analysis-2026-08-24.md`.

### Advanced booking-management frontend blueprint — 2026-08-24

- [x] Inventory the verified booking-management backend contracts, authorization, lifecycle, automation, operations, and exception paths; map them to a governed dashboard component architecture and staged frontend backlog without exposing planned-only or unsafe controls. See `docs/advanced-booking-management-frontend-blueprint-2026-08-24.md`.
- [x] Compose the verified owner/manager booking workbench: attention strip, factual queue filters, explicit existing status transitions, and contextual links to calendar sync and staff availability exceptions; preserve the existing owner, staff, and customer authority lanes. P0 implemented and locally validated; see `docs/advanced-booking-management-frontend-blueprint-2026-08-24.md`.
- [x] Define and locally test bounded, role-filtered read contracts for booking lifecycle history, reminder delivery summaries, and follow-up tasks before designing dashboards that expose those backend records. The P1 facade is limited to company owners and the currently persisted `company_members` role `owner`; generic membership and staff authority remain insufficient. The role enum has no manager/admin value, so any future manager grant requires a separate governed role-schema change.
- [x] Implement P1 as a locally validated, bounded owner-level operational read facade with explicit redaction, query limits, role denial, and empty/partial/error states; do not add reminder replay, cancellation/reschedule, bulk mutation, or cross-tenant visibility. See the P1 implementation record in `docs/advanced-booking-management-frontend-blueprint-2026-08-24.md`.
- [x] Configure an explicitly disposable, local-only database target for the P1 security suite. The guarded runner requires `SECURITY_TEST_TARGET=local` plus a Unix-socket container target and refuses any shared, staging, or production-style target.
- [x] Seed isolated direct-owner, delegated-owner, staff, foreign-owner, and non-member personas across two disposable companies, then prove only the current owner-level roles resolve the P1 authority query while staff and non-members are denied and a foreign owner remains confined to their own company.
- [x] Assert against real local RLS-backed reads that lifecycle, reminder, and follow-up aggregate inputs cannot cross company boundaries and that the constructed P1-safe aggregate remains redacted under populated records. The transaction rolls back all test rows after a passing run.
- [x] Define one authoritative, versioned schedule evaluation contract shared by public slot selection, booking admission, and the dashboard availability read surface. It combines company timezone, regular hours, date overrides, external busy blocks, service duration/buffers, capacity, recurrence, and assignment mode without returning raw calendar content; its migration still requires disposable-database execution evidence before release.
- [ ] Replace app-layer-only availability composition with bounded database functions that expose only safe slot outcomes and recheck the same authority inside serialized booking admission; do not ship an availability-policy editor until this authority is proven.
- [ ] Add disposable local P3 schedule fixtures for timezone/DST, buffers, capacity, recurrence, date overrides, calendar busy blocks, and concurrent admission. Prove public API and dashboard consumers receive the same authority result, retain tenant isolation, and document version/rollback behavior.
- [ ] Reconcile the eight analyzed legacy QUE roadmap files into the current `ROADMAP.md` as provenance-labeled principles rather than retrospective delivery claims.
- [ ] Translate the retained legacy principles into current, ordered delivery safeguards for authorization, tenant isolation, rate limits, deterministic lifecycle rules, resilient operations, governed data exposure, and public-versus-authenticated scope.
- [ ] Cross-check the consolidated roadmap against current P0/P1/P3 evidence and leave incomplete work unchecked rather than importing historical unchecked boxes as completed scope.
- [x] Create and push a focused revision for the completed P0/P1 booking-management work, P3 source preparation, and canonical roadmap reconciliation after reviewing the working tree and preserving unrelated local changes.
- [ ] Specify any manager reschedule/cancel, bulk mutation, conflict-resolution, or availability-policy control as separate audited server contracts; do not build speculative UI atop customer token flows or the simplified v1 availability endpoint.
- [x] Run the seeded local tenant-isolation/RLS proof for P1 against a disposable environment and retain role-denial, redaction, query-bound, responsive, and partial/error-state contract evidence. Time-zone/DST, mutation idempotency, and integration-compensation evidence remain P2/P3 requirements, not P1 claims.

### Focused dashboard and governance handoff — 2026-08-24

- [x] Review, commit, and push only the intended dashboard/auth rebuild, capability-governance, and booking-management blueprint paths; preserve all unrelated local modifications and untracked artifacts. Pushed as `7505986` (`feat(workspace): expose governed product capabilities`).

### Content operations and custom-form distribution blueprint — 2026-08-24

- [x] Reconcile remaining unexposed verified backend capabilities with the typed capability registry; classify each as ready to surface, partially exposed, blocked by missing governance, or explicitly future-only. See `docs/content-operations-and-custom-form-embed-blueprint-2026-08-24.md`.
- [x] Map the verified newsletter and page-management server contracts to manager-facing dashboard component structures, read/write boundaries, lifecycle states, and staged accessibility/test requirements. See `docs/content-operations-and-custom-form-embed-blueprint-2026-08-24.md`.
- [x] Draft a security-governed custom booking-form embedding API and frontend architecture that defines versioned public form identity, origin policy, abuse controls, tenant isolation, consent/data handling, preview/snippet lifecycle, and revocation before any product claim or navigation exposure. See `docs/content-operations-and-custom-form-embed-blueprint-2026-08-24.md`.

### Scoped GitHub delivery — 2026-08-23

- [x] Review the current branch, remote, and large working tree before staging; include only the verified workspace navigation, icon-crash, test, and roadmap changes required for this repair. `main` is aligned with `origin/main` before this delivery; unrelated application, migration, and security work remains intentionally unstaged.
- [x] Create a descriptive commit after confirming the staged diff and repository integrity checks. Created and amended `3494f26` with the message `fix(dashboard): repair navigation shell and icon crash`.
- [x] Push the scoped commit to the configured upstream branch and record the commit identifier and remote outcome. Pushed `9b11a31..3494f26` to `origin/main` at `https://github.com/devrahmanbd/quesystem2`.

### Command Bridge production layout regression — 2026-08-23

- [x] Treat the supplied production screenshot as a blocking regression: the `Workspace atlas` is rendered inline over dashboard content, route labels collide with cards, and the navigation cannot be retained in this form.
- [x] Trace why the Command Bridge containment styles were absent or overridden in the deployed bundle, including the exact global stylesheet and cascade path shipped to production. The prior scoped commit included the Command Bridge component and shell wiring but not the required `src/styles.css` containment layer, leaving those classes to render in normal document flow.
- [x] Remove the broken inline atlas behavior and replace it with a contained navigation model whose closed state occupies no dashboard content area. `WorkspaceSidebarV2` is fixed beside the desktop canvas; the unreferenced Command Bridge component is removed and its selector is forcibly disabled during the transition.
- [x] Add browser geometry assertions that fail when navigation text intersects workspace content or the route panel is rendered in normal document flow. The contract measures sidebar and workspace heading rectangles at 1280 and 1536px, rejects horizontal overflow, and verifies the portal-based sheet at 375 and 768px.
- [x] Verify the correction in a production-target build and local authenticated fixture before creating any corrective GitHub delivery. Four browser scenarios, focused lint, 44-pair contrast audit with zero normal-text failures, production Node build with SSR verification, and `git diff --check` pass.

> Corrective local-browser evidence: at desktop width, `WorkspaceSidebarV2` renders as a separate fixed left column, the dashboard main canvas starts to its right, all authorized routes are contained in grouped sections, and no route-atlas text overlaps the page cards. The original Command Bridge selector is explicitly disabled so it cannot render in normal document flow.

### Live dashboard route and visual-system audit — 2026-08-23

- [x] Run a non-destructive authenticated route matrix across the available `/dashboard/*` navigation surface. The audit was read-only: no production forms, writes, billing, integration, security, or account mutation controls were activated.
- [x] Classify access-denied pages separately from rendering defects. Live evidence: `/dashboard`, `/dashboard/bookings`, `/dashboard/services`, `/dashboard/staff`, `/dashboard/locations`, `/dashboard/profile`, `/dashboard/leads`, `/dashboard/forms`, and `/dashboard/analytics` rendered; `/dashboard/calendar`, `/dashboard/inbox`, `/dashboard/meetings`, `/dashboard/newsletter`, `/dashboard/billing`, and `/dashboard/integrations` returned `403` despite prior sidebar visibility.
- [x] Trace the navigation mismatch to a coarse owner/staff link filter in `TeamShell` versus fine-grained enforcement in `route-permissions.ts` and `usePermissions`. The sidebar now waits for the same permission envelope used by the route guard and displays only routable destinations.
- [x] Trace the profile, leads, and analytics contrast breach to generic semantic utilities (`bg-card`, `bg-background`, inherited foreground) retaining marketing-light tokens inside `que-workspace`. The workspace now scopes those semantic tokens to the dark mineral product palette, including native-control `color-scheme: dark`.
- [x] Correct two confirmed accessibility regressions from the browser contract: desktop sidebar destinations and the mobile open-navigation control now explicitly meet the 44px minimum target.
- [x] Verify locally: focused unit contracts passed (17 tests), contained-sidebar Playwright suite passed (4 scenarios), populated dashboard visual Playwright suite passed (4 breakpoints), workspace contrast audit reported 44 pairs with 0 normal-text failures, focused lint and `git diff --check` passed, and the production Node/SSR build verifier passed using inert local build arguments.
- [ ] Replace the dashboard icon and color combinations that fail visual coherence, readability, or interaction hierarchy with a consistent accessible system; do not alter public marketing colors unless separately requested.
- [ ] Re-run local component, browser, contrast, and production-build checks, then provide a route-by-route deployment verification handoff.

### Dashboard system rebuild

- [x] Audit existing authenticated routes, navigation, role boundaries, and high-frequency workflows before changing the dashboard shell.
- [x] Rebuild the dashboard information architecture around work queue, schedule, customers, configuration, and account contexts with a coherent responsive navigation model.
- [x] Implement the redesigned dashboard shell and priority workspace screens while preserving role enforcement, tenant isolation, loading, empty, and recovery states.
- [x] Run responsive browser validation at mobile, tablet, desktop, and wide-desktop breakpoints, including keyboard navigation and authenticated role flows where a disposable test account is available.

### Shared home and dashboard polish

- [x] Establish a documented shared visual and interaction direction informed by the approved external reference principles without copying third-party brand assets or code.
- [x] Audit the home page and authenticated dashboard for hierarchy, control-state, responsiveness, keyboard affordance, and visual-consistency gaps.
- [x] Implement the selected shared polish system across the home page and dashboard while preserving workspace access and booking-path behavior.
- [ ] Complete the authenticated dashboard portion of responsive browser validation with a local service-role configuration or disposable production-candidate fixture; public responsive, keyboard, focused regression, and contrast coverage is complete.

> **Validation boundary (2026-08-22):** the public home polish passed four viewport checks (375, 768, 1280, and 1536 pixels), keyboard skip-link focus, overflow assertions, public-control contrast, and workspace color-pair contrast. The existing owner dashboard fixture could sign in but then encountered the local server’s intentional fail-closed persona path because `SUPABASE_SERVICE_ROLE_KEY` was unavailable; no customer or tenant data was accessed and the dashboard result is not claimed as a completed local browser pass.

### Full authenticated UI component polish

- [x] Inventory every reusable authenticated component pattern, including the workspace rail, topbar, mobile dock, control groups, inputs, menus, tables, empty states, recovery states, and loading states.
- [x] Define an expanded Signal Atlas component contract informed by the approved reference principles: semantic action hierarchy, controlled density, visible state feedback, tactile interaction, keyboard affordance, and reduced-motion behavior.
- [x] Apply the contract across the sidebar, dashboard chrome, high-frequency controls, data surfaces, and mobile navigation without changing workspace access, permission, or booking-path semantics.
- [x] Add focused regression coverage for shared visual hooks and non-destructive keyboard/responsive behavior on authenticated routes where a disposable fixture can resolve.
- [x] Validate all affected surfaces at mobile, tablet, desktop, and wide-desktop widths; the established authenticated responsive suite passed after a clean local boot, with no tenant data creation or mutation.

### Dashboard visual regression and Signal QUE inspection

- [x] Inspect the active dashboard shell, high-frequency workbench markup, and shared Signal QUE token layer for component-system consistency and responsive risk.
- [x] Execute the authenticated dashboard visual-regression suite at mobile, tablet, desktop, and wide-desktop viewports without creating or mutating workspace data.
- [x] Review keyboard, focus, overflow, loading/recovery, and no-access boundaries alongside the visual checks.
- [x] Record verified visual-regression findings, any design-token inconsistencies, and environment limitations in the dashboard QA notes.
- [x] Correct the verified 375 px recovery-state message-measure defect by stacking its retry action below the explanatory copy at narrow widths, then recapture the affected viewport.

### Populated dashboard visual regression and navigation repair

- [x] Define an isolated, local-only mock workspace fixture that renders the Decision Deck and booking data views without reading, creating, or mutating tenant data.
- [x] Audit the desktop rail, mobile sheet, and mobile dock against the Signal QUE control contract, including no-access rendering, touch-target size, focus treatment, active state, scroll containment, and reduced-motion behavior.
- [x] Repair the sidebar and mobile-dock structure or styling where the audit confirms broken responsive behavior; reuse QUE’s existing access-aware shell rather than copying external library code.
- [x] Capture populated Decision Deck and booking-table visual regression evidence at mobile, tablet, desktop, and wide-desktop widths.
- [x] Add focused regression coverage for the local-only mock fixture and navigation interaction contracts, then document results and remaining scope limits.
- [x] Replace the browser-default route-heading focus rectangle with an intentional Signal QUE focus treatment while preserving programmatic route focus for assistive technology.
- [x] Increase the populated mobile dock’s opaque mineral backing so scrolling decision content does not visually compete with dock labels or selected-state feedback.

### Non-negotiable constraints

| Constraint       | Rule                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Truthful claims  | Do not publish invented customers, metrics, certifications, uptime, revenue, conversion, or security claims. Every claim belongs in the Product Truth Ledger and Evidence Ledger. |
| Self-hosting     | Supabase, Postgres/RLS, Redis, Prometheus, Grafana, Sentry, Loki, Promtail, Alertmanager, and the TLS edge remain deployable without a managed-cloud dependency.                  |
| Tenant isolation | Every tenant-scoped read, write, background job, webhook, SCIM operation, export, and public booking flow must bind to the correct tenant and role.                               |
| Security         | Fail closed on CSRF, rate-limit store failure, unsafe outbound destinations, invalid signatures, stale replays, and ambiguous authorization.                                      |
| Accessibility    | Keyboard use, focus, contrast, reduced motion, touch targets, screen-reader labels, loading states, error recovery, and no-JavaScript degradation are first-class requirements.   |
| Performance      | First paint and interaction must remain fast on mobile and degraded networks. Decorative motion must never delay the work.                                                        |
| Design integrity | Use the Signal Atlas / Prism Control direction consistently across the entire page, not only the hero. Avoid generic equal-card mosaics and unbounded glass effects.              |
| No fake proof    | Fixtures, mockups, generated images, and concept screens must be labeled as such and never shown as live product evidence.                                                        |

---

## 1. Phase 1 — Product Truth, Audience, and Information Architecture

**Objective:** Establish the decision framework before producing more copy, design, or routes.

### Deliverables

- [x] Maintain a Product Truth Ledger for supported capabilities, roadmap capabilities, unknowns, and prohibited claims.
- [x] Maintain an Evidence and Claim Ledger linking each public claim to code, a reproducible workflow, a source document, or an explicit “not yet verified” status.
- [ ] Define the primary audiences: owner/operator, staff member, implementation lead, technical evaluator, and end customer.
- [ ] Define the job-to-be-done for each audience and the decision barrier each page must remove.
- [ ] Publish one canonical information architecture for Home, Features, Why QUE, Solutions, Pricing, Documentation, Resources, Blog, Contact, Legal, and Refund Policy.
- [ ] Define canonical slugs, redirects, sitemap inclusion, breadcrumb hierarchy, and navigation ownership.
- [ ] Create a content brief for each page with search intent, reader stage, business outcome, primary CTA, secondary CTA, proof requirement, and minimum word count.
- [ ] Create the internal-link graph connecting pillar pages, supporting articles, product pages, documentation, and conversion pages.

### Acceptance criteria

A reviewer can identify the intended reader, business problem, proof standard, conversion action, canonical URL, metadata, and content owner for every public page without consulting informal chat history. No page proceeds to final design without a completed brief.

### Exit evidence

`docs/product-truth-ledger.md`, `docs/evidence-claim-ledger.md`, `docs/seo-ia-baseline.md`, and a reviewed route/content matrix committed to the repository.

---

## 2. Phase 2 — Signal Atlas Brand and Design System Upgrade — IN PROGRESS / FIXED-LOCAL

**Objective:** Make the product feel like a serious technology company with a coherent visual grammar across public, authenticated, and customer surfaces.

### Design direction

The visual language is **Signal Atlas**: mineral night, quiet working canvas, electric signal blue, restrained violet aurora, coral human-attention signals, and aqua live-state indicators. It is not a generic gray dashboard, an unbounded glassmorphism kit, or a collection of copied inspiration references.

The product should express velocity with control. Use a persistent operational thread called the **Workline** to answer: **Now**, **Next**, and **At risk**. Saturated color is scarce. Motion acknowledges meaningful state change rather than creating noise.

### Deliverables

- [x] Semantic color aliases exist for action, attention, live, risk, completion, failure, background, surface, and hairline.
- [x] Typography roles exist for display, interface reading, tabular data, IDs, time, counters, and compact status metadata.
- [ ] Produce a final component inventory: shell, header, rail, Workline, action stack, object header, timeline, table, form, empty state, error state, toast, modal, command surface, chart, and responsive navigation.
- [ ] Define spacing, radius, elevation, border, focus, motion, and density tokens with examples and anti-patterns.
- [ ] Apply the system to every public page, not only the hero.
- [ ] Apply the same brand grammar to dashboard states without destroying authority separation between owner, staff, and customer contexts.
- [ ] Replace equal-card feature mosaics with information hierarchy: proof sequence, editorial explanation, workflow diagram, evidence panel, comparison, objection handling, and CTA.
- [ ] Use generated imagery, diagrams, GSAP transitions, and animated components only when they explain product behavior and have a reduced-motion path.
- [ ] Validate font loading, contrast, keyboard focus, touch target size, and low-transparency mode.

### Acceptance criteria

The design review passes at 360px, 768px, 1280px, and 1536px. A user can distinguish primary action, operational risk, live state, completion, and destructive failure without relying on color alone. Every animated section has a static equivalent and no route is visually dependent on a hero-only treatment.

### Current implementation evidence — 2026-08-17

- [x] Added `src/lib/phase-2-design.ts` as the unified typed contract for Signal Atlas surfaces, component states, responsive composition, motion budgets, accessibility requirements, and authored-CSS marker coverage.
- [x] Added `tests/unit/phase-2-design.test.ts`; the focused design gate passes 6/6, with adjacent typography, motion, imagery, and icon policy suites passing 97/97.
- [x] TypeScript, Prettier, ESLint for the new files, and `git diff --check` pass.
- [ ] Migrate or formally scope the existing legacy palette before calling the full brand audit green.
- [ ] Complete browser visual review at all required breakpoints against the deployed build.

---

## 3. Phase 3 — Content Architecture, Voice, and SEO Contracts — IN PROGRESS / FIXED-LOCAL

**Objective:** Turn the requested neuroscience-informed sales writing into an ethical, evidence-led content system rather than unsupported persuasion.

### Content rules

Use behavioral principles responsibly: reduce cognitive load, make choices legible, use concrete language, show the next action, surface uncertainty, and make proof inspectable. Do not claim that a color guarantees trust or that urgency, scarcity, or manipulation creates sustainable conversion.

Every page must have a clear promise, a specific audience, a visible product mechanism, a business consequence, an objection response, and a next step. Long-form content must earn its length through useful explanation, decision frameworks, examples, implementation guidance, and operational detail.

### Deliverables

- [ ] Define the QUE voice: direct, calm, technically credible, operationally literate, and confident without hype.
- [ ] Define forbidden claims, unsupported superlatives, dark-pattern language, fabricated urgency, and vague “AI-powered” language.
- [ ] Define page-level metadata, canonical URL, Open Graph image, Twitter card, breadcrumbs, Article/FAQ/SoftwareApplication/Organization schemas where appropriate.
- [ ] Define the lead taxonomy: role, company type, team size, current scheduling system, urgency, self-hosting requirement, and requested workflow.
- [ ] Define content review workflow, version history, author attribution, publication dates, refresh dates, and legal review gates.
- [ ] Define a word-count checker that counts meaningful body copy while excluding navigation, labels, repeated CTAs, and boilerplate.

### Acceptance criteria

A page cannot be marked complete solely because its rendered HTML is long. The content review verifies unique business value, factual support, search intent, internal links, CTA continuity, readability, structured data, and a meaningful body-copy count.

### Current implementation evidence — 2026-08-17

- [x] Added `src/lib/phase-3-content-governance.ts` with voice rules, prohibited-copy detection, claim-status guidance, lead taxonomy, schema rules, review stages, and meaningful-word counting.
- [x] Added `tests/unit/phase-3-content-governance.test.ts`; Phase 3-focused and adjacent suites pass **69/69**.
- [x] TypeScript, Prettier, ESLint on new files, and `git diff --check` pass.
- [ ] Produce and evidence the eleven substantive 4,000+ word pages.
- [ ] Complete evidence/legal/editorial review and deployed route verification for each page.

---

## 4. Phase 4 — Home Page: The Operating System for Service Work — IN PROGRESS / FIXED-LOCAL

**Objective:** Replace a generic landing page with a product-proof narrative that makes the value of connected booking operations immediately understandable.

### Required content: 4,000+ meaningful words

The Home page must include: a direct hero promise; Workline explanation; booking lifecycle; availability and resource logic; customer handoff; staff execution; payment and deposit context; forms and consent; reminders; calendar synchronization; analytics; self-hosting posture; security boundaries; accessibility; implementation path; comparison with fragmented tools; objections; FAQ; customer journey; operator journey; technical evaluator section; and multiple contextual CTAs.

### Required design sections

- Hero with one primary action and one trust-building secondary action.
- Animated Workline product proof with static fallback.
- “From request to resolution” workflow diagram.
- Evidence-led feature sequence with real route links.
- Operator and staff perspective switch.
- Self-hosted architecture callout.
- Security and data-boundary explanation.
- Pricing/implementation CTA without fabricated pricing.
- FAQ and final conversion section.

### Acceptance criteria

The page contains at least 4,000 meaningful words, has one canonical title and description, has valid structured data, passes accessibility and responsive checks, uses no unsupported claims, and produces a measurable lead or signup event with success, failure, retry, and abuse-rate-limit states.

---

### Current implementation evidence — 2026-08-17

- [x] Wired the governed 4,889-word `docs/marketing-content/home.md` artifact into the public Home route below the flagship product interaction through `HomeContentPage`.
- [x] Added a navigable section index, proof-status marker, contextual routes, responsive long-form layout, bounded tables, keyboard-visible links, forced-colors treatment, and reduced-motion fallback.
- [x] Home content and marketing SEO suites pass 8/8; TypeScript, Prettier, ESLint on changed implementation files, and `git diff --check` pass.
- [ ] Run browser visual QA at 360px, 768px, 1280px, and 1536px against the built route.
- [ ] Verify the deployed build serves the pushed commit and confirm lead CTA success, error, retry, and rate-limit behavior in production-like infrastructure.

---

## 5. Phase 5 — Features and Why QUE: Product Proof and Differentiation — IN PROGRESS / FIXED-LOCAL

**Objective:** Explain what QUE does and why its operating model is materially different from a calendar, form builder, or collection of disconnected tools.

### Required pages: 4,000+ meaningful words each

#### `/features`

Explain booking engine, availability, buffers, staff routing, locations, resources, group events, recurring sessions, waitlists, intake forms, consent, deposits, payments, reminders, calendar sync, branded booking surfaces, domains, analytics, workflows, audit records, permissions, APIs, webhooks, self-hosting, and observability. Each capability must explain the problem, mechanism, operational consequence, edge cases, and proof path.

#### `/why-que`

Explain the cost of context reconstruction, why a calendar is not an operating system, how QUE reduces mental work, how authority boundaries improve trust, how staff and owners see different priorities, why self-hosting matters, how implementation is staged, and where QUE is deliberately not the right fit.

### Acceptance criteria

Both pages exceed 4,000 meaningful words, link to live or documented product proof, include comparison content without naming unsupported competitors as factual claims, include an objection section, include FAQ schema where appropriate, and pass a copy review for directness and non-manipulative persuasion.

---

### Current implementation evidence — 2026-08-17

- [x] Wired `/features` to `docs/marketing-content/features.md` through the reusable governed long-form renderer; artifact QA records 4,279 meaningful words.
- [x] Wired `/why-que` to `docs/marketing-content/why-que.md` through the same safe renderer; artifact QA records 4,288 meaningful words.
- [x] Preserved canonical metadata, evidence-safe copy, internal links, FAQ content, objection handling, contextual CTAs, section navigation, sanitization, and reduced-motion-safe styling.
- [x] Phase 5 content contract passes 3/3; TypeScript, Prettier, ESLint on changed implementation files, and `git diff --check` pass.
- [ ] Run browser visual QA at 360px, 768px, 1280px, and 1536px against the built/deployed routes.
- [ ] Verify production serves the pushed commit and confirm all contextual CTA routes, metadata, and structured data in the live build.

---

## 6. Phase 6 — Solutions: Industry and Workflow Narratives — IN PROGRESS / FIXED-LOCAL

**Objective:** Make the product legible to organizations with different operational shapes without creating thin industry landing pages.

### Required page families: 4,000+ meaningful words each

Create a `/solutions` hub and substantial solution pages for clinics/medspas, salons/spas, consultants/coaches, studios/classes, professional services, and multi-location operators where the product truth supports them. Each page must cover the workflow, intake, availability, staff, resources, payments, reminders, customer expectations, compliance considerations, migration path, implementation risks, success definition, and decision checklist.

Do not publish industry-specific claims that are not supported by the actual product. Where a workflow is planned rather than shipped, label it as roadmap or implementation consideration.

### Acceptance criteria

The hub resolves at `/solutions`; every canonical child route returns successfully; each page has unique 4,000+ word body copy; the navigation and breadcrumbs are consistent; solution pages link back to relevant product features, resources, docs, pricing, and contact routes; no dynamic route silently returns a 404 for a promised slug.

---

### Current implementation evidence — 2026-08-17

- [x] Canonical `/solutions` content artifact passes the existing Phase 6 contract with **4,468 words** and all required operating-pattern, evidence, accessibility, comparison, FAQ, CTA, and internal-link sections.
- [x] Supported child content is bound to the actual registry slugs: `clinics-medspas`, `studios-salons`, and `multi-location-teams`; unsupported slugs are not invented or silently mapped.
- [x] Added `src/lib/phase-6-solutions-route.ts` to govern the hub, supported child routes, canonical metadata, and public-path allowlist.
- [x] Added `tests/unit/phase-6-solutions-route.test.ts` covering hub/child coverage, metadata binding, unsupported-path rejection, and required internal links.
- [x] Existing Solutions contract: 2/2; new route contract: 4/4; TypeScript, Prettier, ESLint on changed files, and `git diff --check` pass.
- [ ] Complete 4,000+ word review for every promised child solution page or explicitly scope each child as an operating-pattern page with its own approved brief.
- [ ] Run browser visual QA and verify the live deployment serves the pushed route tree.

---

## 7. Phase 7 — Pricing, Commercial Clarity, and Lead Generation

**Objective:** Turn commercial uncertainty into a truthful decision experience rather than leaving visitors with a placeholder.

### Required content: 4,000+ meaningful words

The Pricing page must explain plan philosophy, included capabilities, limits, implementation options, self-hosting responsibilities, support boundaries, migration work, billing cadence, cancellation, refunds, data ownership, security review, enterprise evaluation, and how to choose a plan. If exact prices are not ready, say so plainly and provide a structured qualification path; never invent tiers or pretend that a placeholder is a finished pricing experience.

### Lead-generation contract

- [ ] Build a server-validated lead schema with bounded fields and generic error responses.
- [ ] Capture role, company type, team size, current tool, primary workflow, timeline, self-hosting requirement, consent, and preferred contact path.
- [ ] Add CSRF/origin checks, honeypot or equivalent abuse control, IP/identity rate limits, replay protection, correlation IDs, redacted logs, and durable delivery status.
- [ ] Route sales, support, and security requests separately with explicit ownership.
- [ ] Provide visible success, retry, validation, rate-limit, and dependency-failure states.
- [ ] Add consent and retention language reviewed for the actual deployment jurisdiction.

### Acceptance criteria

Pricing no longer contains an unexplained placeholder in production. A test lead can be created safely, a duplicate is handled predictably, abuse is rate-limited, failures are observable, and no sensitive details leak in client responses or logs.

---

## 8. Phase 8 — Documentation and Resources

**Objective:** Help technical evaluators and operators understand how to adopt, integrate, self-host, troubleshoot, and recover QUE.

### Required pages: 4,000+ meaningful words each

#### `/documentation`

Cover concepts, tenant model, roles, booking lifecycle, services, staff, locations, resources, availability, forms, payments, reminders, calendars, embeds, domains, APIs, webhooks, SCIM, security, observability, backups, recovery, upgrades, and troubleshooting. Use task-oriented navigation and code examples only when they match the repository contracts.

#### `/resources`

Provide implementation checklists, workflow mapping, migration guides, security review guides, operations playbooks, content for operators, decision frameworks, and downloadable or printable artifacts where supported.

### Acceptance criteria

The canonical routes return successfully, search and navigation work, content has owners and refresh dates, docs are linked from relevant product pages, code examples are tested or explicitly labeled illustrative, and self-hosting instructions do not depend on Cloudflare Workers or a vendor-specific runtime.

---

## 9. Phase 9 — Blog and Editorial SEO System

**Objective:** Build QUE’s own editorial system rather than shipping an empty blog shell.

### Required content

Create a Blog hub with a clear editorial promise, categories, authors, dates, reading time, featured pillar content, supporting articles, related links, search/filter behavior, RSS/sitemap integration, and structured Article metadata. Publish at least four initial pillar/supporting pieces that each meet the relevant 4,000+ meaningful-word brief where specified by the content program.

Initial editorial themes should include: reducing scheduling context switching; designing reliable booking operations; self-hosting a serious SaaS; tenant isolation and operational trust; reminders and no-show recovery; and evaluating booking software without vanity metrics.

### Acceptance criteria

`/blog` no longer says `No posts yet.`; each article has canonical metadata, author/date, readable headings, internal links, related content, an ethical CTA, and no fabricated case-study evidence. Article pages pass mobile, accessibility, structured-data, and content-quality checks.

---

## 10. Phase 10 — Contact, Legal, Refund Policy, and Trust Surfaces

**Objective:** Make the trust and escalation surfaces real before inviting a high audience to rely on the product.

### Required pages: 4,000+ meaningful words where applicable

- `/contact`: sales, implementation, support, security, partnership, and privacy paths; lead form; consent; response expectation; abuse handling; error states; and clear ownership.
- `/legal/privacy`: actual data categories, purposes, retention, processors, self-hosting responsibilities, rights process, cookies/analytics, security contact, and jurisdiction-specific review.
- `/legal/terms`: service terms, acceptable use, accounts, tenant responsibility, availability, support, intellectual property, suspension, limitation, governing law, and change process.
- `/refund-policy`: subscription cancellation, unused periods, implementation work, migration work, disputes, credits, chargebacks, taxes, and escalation. Never leave commercial terms as “to be confirmed” at launch.
- `/security`: security contact, responsible disclosure, architecture posture, credential handling, incident process, and truthful control statements.

### Acceptance criteria

All canonical routes resolve in production, are linked from the footer and relevant forms, have version/effective dates, have been reviewed by the responsible legal/business owner, and do not promise rights or guarantees that the actual business cannot honor.

---

## 11. Phase 11 — Technical SEO, Analytics, Content Operations, and Observability

**Objective:** Make the public experience discoverable, measurable, and operationally safe.

### SEO deliverables

- [ ] Validate title, description, canonical, robots, sitemap, RSS, Open Graph, Twitter cards, favicon, manifest, and image dimensions for every public route.
- [ ] Validate Organization, WebSite, SoftwareApplication, Article, FAQ, BreadcrumbList, and ContactPage structured data by page type.
- [ ] Prevent duplicate slugs, accidental noindex, stale route-tree behavior, broken internal links, and orphan pages.
- [ ] Add meaningful alt text and visible captions where imagery carries product meaning.
- [ ] Produce a content refresh cadence and change log.

### Analytics and lead quality

- [ ] Track page view, CTA intent, documentation search, article engagement, form start, validation failure, submission, success, and rate-limit outcomes.
- [ ] Keep anonymous tracking bounded, allowlisted, tenant-safe, privacy-aware, and fail-closed when its limiter store is unavailable.
- [ ] Redact emails, phone numbers, tokens, secrets, message bodies, and free-text personal data from logs and telemetry.
- [ ] Define funnel dashboards in Grafana and error/performance dashboards in Sentry/Prometheus/Loki.

### Acceptance criteria

Analytics events are documented, bounded, privacy-reviewed, and observable without exposing sensitive data. Every SEO route has an automated contract test. Alertmanager receives a live mock alert and the metric increment is visible in the self-hosted observability stack.

---

## 12. Phase 12 — Security, E2E, Visual QA, Deployment, and Launch Gate

**Objective:** Prove that the rebuilt experience is safe, usable, resilient, and actually deployed before a high-audience launch.

### Security completion gates

- [ ] CSRF allowlist-only behavior verified through the production proxy.
- [ ] Anonymous tracking malformed, oversized, sensitive, replayed, and rate-limit-failure cases verified.
- [ ] Webhook SSRF, private/link-local/loopback rejection, DNS rebinding, redirect rejection, timeout, response limit, signature, replay, duplicate, retry, and tenant-binding tests pass.
- [ ] SCIM authentication, token-to-tenant binding, role allowlist, rollback, duplicate request, and provider-failure tests pass.
- [ ] Supabase RLS and RBAC cross-tenant suites pass with at least two isolated tenants and owner/staff/customer identities.
- [ ] Public API boundaries reject injection, path traversal, unsafe serialization, forged tenant identifiers, unauthorized exports, and privilege escalation.
- [ ] Secrets are rotated and absent from Git history, bundles, logs, screenshots, and process arguments.

### E2E and visual gates

- [ ] Public smoke suite covers Home, Features, Why QUE, Solutions, Pricing, Documentation, Resources, Blog, Contact, Legal, Refund, Security, sitemap, RSS, and error routes.
- [ ] Authenticated suite covers onboarding, owner dashboard, staff workflows, customer account, booking, payments, reminders, forms, integrations, settings, admin, and support.
- [ ] Responsive suite covers 360px, 768px, 1280px, and 1536px.
- [ ] Keyboard-only, screen-reader landmarks, focus, contrast, reduced-motion, low-transparency, offline/degraded dependency, loading, empty, and error states pass.
- [ ] Visual snapshots are reviewed for hierarchy, clipping, overflow, typography, motion, asset quality, and dark/light consistency.
- [ ] No screenshot or preview is presented as live evidence unless it was produced from the deployed build and labeled with route, commit, viewport, and timestamp.

### Self-hosted production gates

- [ ] Supabase/Postgres migrations, RLS, backups, restore rehearsal, and connection limits are verified.
- [ ] Redis rate limiting, queues, cache invalidation, persistence, failover, and unavailable-store behavior are verified.
- [ ] Prometheus, Grafana, Sentry, Loki, Promtail, Alertmanager, and TLS edge data flow is visible and redacted.
- [ ] Deployment uses a reproducible build, pinned runtime/dependency policy, health checks, migration order, rollback procedure, and explicit environment variables.
- [ ] RPO/RTO are documented and demonstrated with a restore rehearsal.
- [ ] On-call ownership, incident severity, escalation, alert routing, and communication templates are tested.

### Final release gate

QUE may launch to a high audience only when all P0 findings are closed with dated evidence, all mandatory P1 findings are closed or risk-accepted by named owners, there are zero cross-tenant failures, no mandatory test is skipped, all canonical public routes resolve in production, all 11 page briefs meet their content requirements, the production build commit matches the verified repository commit, observability is receiving real signals, a restore rehearsal has passed, and rollback has been tested.

## Definition of Done

A phase is complete only when its implementation is integrated into its canonical route or boundary, its intended accessibility and failure behavior are covered by focused tests, relevant documentation and release evidence are current, and no required validation is silently skipped. A release is complete only when every mandatory gate above has passed against the exact deployed commit; a local pass, a pushed commit, or a screenshot alone is not production evidence.

---

## Cross-Phase Engineering Standards

Every server boundary must validate input with a strict schema, authorize against the authenticated tenant and role, bound body size and execution time, return generic safe errors, emit a correlation ID, and log only redacted operational metadata. Retries must be bounded and idempotent. Background jobs must be replay-safe. Outbound requests must use purpose-specific SSRF policy, manual redirect handling, timeouts, response limits, and protected headers.

Every frontend route must define loading, empty, error, unauthorized, unavailable, and success states. Every mutation must provide optimistic behavior only when rollback is correct. Every motion effect must have a reduced-motion path. Every public claim must be traceable to evidence or labeled as a proposal.

### Required validation commands

```bash
pnpm exec prettier --check .
pnpm exec tsc --noEmit
pnpm exec eslint .
pnpm exec vitest run tests/unit
pnpm run test:e2e:release-smoke
pnpm run test:e2e:security
git diff --check
```

The full repository suite must not be declared green when known environment-dependent tests are skipped. Blocked tests must name the required self-hosted service, environment variables, fixture setup, and owner for resolution.

### Required delivery record per phase

Each phase must commit: implementation files, tests, content/design evidence, updated status, known blockers, migration notes, screenshots or route evidence where relevant, and rollback instructions. Push only after local validation passes. The deployment must then be verified against the pushed commit; a successful Git push is not evidence of a successful production rollout.

---

## Appendix A — Canonical public route inventory

| Route              | Page type              |                  Minimum content | Primary outcome                       |
| ------------------ | ---------------------- | -------------------------------: | ------------------------------------- |
| `/`                | Home                   |                      4,000 words | Signup or qualified conversation      |
| `/features`        | Product                |                      4,000 words | Understand capability fit             |
| `/why-que`         | Differentiation        |                      4,000 words | Trust and evaluation                  |
| `/solutions`       | Hub                    |                      4,000 words | Choose a relevant workflow            |
| `/solutions/:slug` | Industry/workflow      |                 4,000 words each | Self-identification and qualification |
| `/pricing`         | Commercial             |                      4,000 words | Choose plan or request guidance       |
| `/documentation`   | Technical/product docs |                      4,000 words | Successful evaluation/implementation  |
| `/resources`       | Educational hub        |                      4,000 words | Return visit and qualified intent     |
| `/blog`            | Editorial hub          |                      4,000 words | Organic discovery and trust           |
| `/blog/:slug`      | Article                | 4,000 words where brief requires | Educate and convert ethically         |
| `/contact`         | Lead generation        |                      4,000 words | Structured inbound request            |
| `/legal/privacy`   | Legal                  |         Complete reviewed policy | Trust and compliance                  |
| `/legal/terms`     | Legal                  |         Complete reviewed policy | Trust and commercial clarity          |
| `/refund-policy`   | Commercial legal       |         Complete reviewed policy | Billing clarity                       |
| `/security`        | Trust/security         |        Complete reviewed posture | Technical confidence                  |

---

## Appendix B — Status vocabulary

- **PLANNED:** Specified but not started.
- **IN PROGRESS:** Work exists, but one or more acceptance gates remain open.
- **FIXED-LOCAL:** Local code/tests pass; deployment or infrastructure evidence remains open.
- **BLOCKED-ENV:** Cannot be closed without a named self-hosted service, credential, fixture, or deployment capability.
- **READY-STAGING:** Complete in source and suitable for isolated staging verification.
- **READY-PRODUCTION:** All required tests, observability, rollback, legal, content, and deployment gates are green.
- **DONE:** Released, verified against the intended production commit, and owned operationally.

> Current overall status: **IN PROGRESS / BLOCKED-ENV**. The roadmap is now rebuilt to make that status explicit rather than implying that planning artifacts equal completed product work.
