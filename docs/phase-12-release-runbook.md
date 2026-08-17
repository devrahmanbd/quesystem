# Phase 12 — Self-Hosted Release and Recovery Runbook

**Owner:** Release Engineering  
**Supporting owners:** Platform Engineering, Database Operations, Security Engineering, Quality Engineering, Product Operations  
**Status:** Procedure template; live evidence required before launch  
**Last reviewed:** 2026-08-17  
**Evidence manifest:** `docs/release-evidence/phase-12.json`

## Release principle

A green local build is not proof that the production deployment is current, observable, isolated, recoverable, or ready for a high audience. Phase 12 separates deterministic repository checks from deployment-only evidence. The release candidate is not launch-ready while any mandatory evidence item is pending, failed, skipped, unowned, or tied to a different commit.

## Required release sequence

First, freeze the candidate commit and record the exact Git SHA. Run formatting, focused release contracts, TypeScript, targeted lint, production build, and whitespace checks in a clean checkout. The build artifact is named or tagged with the candidate SHA; no mutable `latest` artifact is accepted as the only release identifier.

Second, run the security suites. CSRF tests must exercise allowed and rejected origins through the production proxy. Anonymous tracking tests cover malformed, oversized, sensitive, replayed, and limiter-failure requests. Webhook tests cover private-address and DNS-rebinding rejection, redirects, timeouts, response limits, signatures, replays, duplicates, retries, and tenant binding. SCIM tests cover authentication, tenant binding, role allowlists, rollback, duplicate requests, and provider failures. Supabase/Postgres suites use at least two isolated tenants and owner/staff/customer identities to verify RLS and RBAC. No test is marked passed because the route merely returned a generic success response.

Third, run the public and authenticated smoke suites against the deployed URL. Public checks cover canonical marketing, documentation, resource, editorial, contact, legal, refund, security, sitemap, RSS, and error routes. Authenticated checks cover onboarding, owner, staff, customer, admin, booking, payment, reminder, integration, settings, support, and authorization boundaries. Each result records route, HTTP status, browser, viewport, deployed SHA, and UTC timestamp.

Fourth, run the responsive and accessibility matrix at 360, 768, 1280, and 1536 pixels. Verify landmarks, keyboard reachability, visible focus, contrast, reduced motion, low-transparency behavior, loading, empty, degraded-dependency, offline, and error states. Visual snapshots are evidence only when they identify the deployed route, SHA, viewport, and capture time. Local snapshots are regression aids, not production proof.

## Data recovery rehearsal

The self-hosted Supabase/Postgres rehearsal begins with a known backup and an isolated restore target. Record backup age, schema migration level, row counts for security-sensitive tables, RLS policy hashes, restore start and end time, validation queries, and cleanup completion. The target recovery point objective is **15 minutes** for committed data, subject to the actual backup and replication design; the target recovery time objective is **60 minutes** for service restoration. These are operating targets, not guarantees, and must be replaced with measured values after rehearsal.

Redis recovery is tested separately. Verify persistence mode, queue durability, rate-limit behavior after restart, cache invalidation, idempotent job replay, and unavailable-store fail-closed behavior. A restored Redis instance must not be allowed to reintroduce stale authorization or tenant-binding state.

## Rollback rehearsal

Rollback starts by selecting the previous known-good immutable artifact and confirming schema compatibility. Stop or drain background workers that could replay incompatible jobs, apply the documented migration rollback or forward-compatible path, switch traffic, verify health checks, test authentication and one representative tenant flow, then resume workers. Record detection-to-decision time, decision-to-traffic-switch time, database compatibility, error rate after rollback, and any user communication.

A rollback that restores web traffic but leaves workers, queues, database schema, or observability on an incompatible version is a failed rollback. The evidence manifest must record the artifact, SHA, operator, timestamps, and validation outcome.

## Observability verification

Prometheus must receive low-cardinality application and dependency metrics. Grafana must show public reliability, public funnel, and content-operations panels. Sentry must receive a controlled test exception with redacted context. Loki and Promtail must ingest a correlation-ID-bearing structured event without request bodies, credentials, emails, phone numbers, tenant secrets, or raw form messages. Alertmanager must receive a signed or authenticated mock alert through the configured webhook sink and increment the expected metric. TLS edge access logs must preserve status and latency while applying the same redaction policy.

Evidence is captured as dashboard export, query output, or signed test report. A screenshot without route, SHA, timestamp, and environment label is not sufficient.

## Incident severity and escalation

| Severity | Example                                                                          | Initial owner                   | Target acknowledgement |
| -------- | -------------------------------------------------------------------------------- | ------------------------------- | ---------------------: |
| SEV-0    | Cross-tenant data exposure, credential compromise, destructive corruption        | Security and Incident Commander |             15 minutes |
| SEV-1    | Public outage, failed rollback, unavailable lead boundary, critical auth failure | On-call Platform                |             30 minutes |
| SEV-2    | Degraded integration, elevated error rate, delayed queue, broken public route    | Service owner                   |                4 hours |
| SEV-3    | Cosmetic issue, documentation drift, non-blocking analytics loss                 | Product owner                   |        2 business days |

The first notification states what is known, what is not known, the affected surface, the last verified SHA, containment action, and the next update time. Do not include personal data, secrets, speculative root causes, or unsupported customer-impact claims.

## Environment and secret controls

Production secrets are injected through the self-hosted deployment environment and never committed to Git, `.env` files, browser bundles, screenshots, logs, command arguments, or release artifacts. Rotation records identify the secret class, owner, old-secret revocation time, new-secret activation time, dependent services, and verification result. A deployment is blocked when a secret is present in repository history or a build artifact, even if the current runtime variable has been rotated.

## Final approval

The named release approver signs the evidence manifest only after every mandatory P0 item is closed, mandatory P1 items are closed or explicitly risk-accepted, cross-tenant suites are clean, the deployed SHA matches the candidate SHA, observability receives real redacted signals, the restore rehearsal has passed, and rollback has been tested. Until then, the Phase 12 gate must remain visibly blocked or review-required.
