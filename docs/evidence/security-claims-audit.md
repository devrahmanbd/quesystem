# Security-page claims audit

Manual audit of the claims on the rendered `/security` page
(`docs/marketing-content/security.md`, rendered by
`src/routes/security.tsx`). Audited 2026-11-18 during 17.3 §4 from
code reads, the staging probes on record (1.2, 10.3, 17.2, §5), and
the launch-gate state. The page is headed "pending legal and
security approval" and is not an operative commitment — but it is
live and rendered, so its claims are audited as published statements.

Rules: one verdict line per claim, in the format the launch gate
parses (`- [CLAIM-ID] VERDICT: evidence`). A claim graduates to PASS
only with an evidence pointer. CONTRADICTED means current evidence
refutes the claim. UNVERIFIED means no evidence was found either
way. The gate fails while any claim is CONTRADICTED or UNVERIFIED.

## Verdicts

- [RLS-STORAGE] PASS: RLS binds reads/writes to the resolved tenant — 1.2 staging probes (P1 isolation) + 300 RLS policies in the applied chain.
- [TENANT-SERVICE] PASS: tenant resolution is server-side from authenticated context — 1.2 P1–P4 probes + 10.3 RLS probes (member/non-member/super-admin) + requireSupabaseAuth guards on console functions.
- [ISOLATION-GATE] CONTRADICTED: "Cross-tenant leak tests are run as part of the release gate... the build does not release if any of those attempts succeed." The e2e-cross-tenant gate has never executed (skipped in every gate run through 17.3 §3).
- [AUTHZ-SUITES] CONTRADICTED: "Authorization tests on every data boundary" and "role and permission suites verify that each identity sees only the projection its role is allowed." No RBAC/authorization suite exists (17.3 §4 discovery: zero describe matches); composed Gate 5 covers invite-ATO hygiene only.
- [BACKUP-SCHEDULED] CONTRADICTED: "Incremental and full backups are scheduled with documented retention windows." No backup cron exists (17.2 discovery: pg_cron has 4 jobs, none backup-related; backup_runs empty on staging; no DR tables in production). Restore verification exists for staging drills only, unscheduled.
- [SECRETS-NEVER-COMMITTED] CONTRADICTED: "Secrets are injected through the deployment's secret management, never committed to source." `.env` and `database.backup` are git-tracked; the hardcoded OpenRouter key remains in git history; DEPLOYMNT_MAP.md holds plaintext credentials. Rotation is deferred to production by owner decision; the claim is false today.
- [ERASURE-PACK] CONTRADICTED: "The erasure pipeline is documented in the compliance evidence pack." No compliance evidence pack exists (§8 deliverable).
- [DISPUTE-PACK] CONTRADICTED: "The dispute rate, velocity configuration, and carding thresholds are all documented in the compliance evidence pack." No compliance evidence pack exists (§8 deliverable).
- [AUDIT-CHAIN] PASS: `security_events` tamper-evident chain (SHA-256 chain_hash, per-tenant) — implementation in `security-events.server.ts` + `security-ops.test.ts` (chainNext, fingerprints, retention constants) + `security-events.test.ts`. Live chain verification is code-level evidence, not production-observed.
- [ERASURE-PIPELINE] PASS: tier-1/tier-2 erasure pipeline (confirmation token, PII masking, audit logging) — `erasure.server.ts` + `compliance-erasure.test.ts` (TIER_1/TIER_2 tables, retention config, maskPii). Code-level evidence; live erasure execution is unverified.
- [WEBHOOK-SIGNING] CONTRADICTED: "The signature header is verified before any delivery side effect is applied." `verifyWebhookSignature` returns `false` unconditionally and `fanoutBookingEvent` returns zeros — the webhook delivery/verification path is a contract stub. HMAC signing helpers exist in the catalog, but no verified delivery executes.
- [RETENTION-JOB] UNVERIFIED: "Booking records older than 365 days are pruned by the retention job." No retention job was observed in pg_cron or the codebase during 17.2/17.3 discovery.
- [DISCLOSURE-RESPONSE] UNVERIFIED: "The security route is answered by a person who can actually route the question, within one business day on monitored routes." Operational claim; not verifiable from code or recorded evidence.
- [RATE-LIMIT-FORMS] UNVERIFIED: "Rate limiting is enforced both client-side and server-side on every public form." One bucket is verified (conversation.message, 30 turns/600s, 1.6). Exhaustive coverage of every public form was not verified.
- [DISPUTE-RATE] UNVERIFIED: "A dispute rate above 10% triggers an alert" and "repeated rapid declines... trigger a CAPTCHA gate." Dispute webhook handlers exist (1.4 discovery) and carding-velocity code exists (composed Gate 4), but the specific 10% alert rule and CAPTCHA trigger were not verified.
- [SELF-HOST-STACK] PASS: self-hosting component list (TanStack app, Supabase-compatible Postgres, Redis-compatible coordination, Grafana/Prometheus/Loki/Sentry/Alertmanager observability) — the observability-stack validator seals (registry + provisioning audit + Sentry probe, 17.3 §4 execution) and the host inventory confirms the components.

## History

- 2026-11-18: initial audit, 16 claims (5 PASS, 7 CONTRADICTED, 4 UNVERIFIED).
