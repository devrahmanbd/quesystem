# QUE Compliance Evidence Pack

**Version:** 1.0.0 | **Audited:** August 2026 | **Owner:** QUE Security and Operations

This document is the compliance evidence pack for QUE — a product of QUBICKLE. It assembles the artifacts produced by the hardening program (Phases 13–29) into a navigable reference for auditors, customers, and the operations team. Every claim on the public security page traces to a specific artifact in this pack. No claim is published unless it is verifiable against the evidence below.

---

## 1. Tenant Isolation (Row-Level Security)

**Artifact:** `docs/rls-policy-inventory.md`
**Verification:** Phase 13 cross-tenant E2E suites (tests/e2e/cross-tenant-isolation.test.ts)
**Status:** Verified and enforced at the database layer

QUE enforces multi-tenant isolation at the PostgreSQL layer through row-level security (RLS). Every query executes under the tenant's JWT role, and the application service layer never assumes authorization the database did not verify. The `is_company_member(company_id, user_id)` helper function gates all member access, and the `security_events` table is super-admin-only to prevent audit trail tampering by compromised tenant owners.

The inventory covers: transactional tables (bookings, appointments), organizational tables (companies, members), resources (services, locations, staff), security/audit tables (security_events — super-admin only), and system tables (observability — super-admin only).

---

## 2. Encryption Scopes

**Artifact:** `src/lib/secret-encryption.server.ts`
**Algorithm:** AES-256-GCM with random 12-byte nonce
**Scope:** All integration secrets, API key hashes, and webhook signing secrets stored at rest

QUE encrypts all secrets at rest using AES-256-GCM. The encryption key is derived from the deployment's `ENCRYPTION_KEY` environment variable (never committed to source). Each encryption operation generates a fresh random nonce, ensuring semantic security. Secrets are decrypted only at the point of use and never stored in plaintext anywhere in the application layer.

---

## 3. Secret Rotation Procedure

**Artifact:** `docs/disaster-recovery-runbook.md` (Secret Rotation section)
**Procedure:** Five-stage rotation (inventory → stage → validate → rollback → revoke)
**Frequency:** Quarterly, or immediately upon suspected exposure

The rotation procedure is a staged pipeline:
1. **Inventory** — identify all credentials of the target type
2. **Stage** — generate the replacement value in the secret store
3. **Validate** — confirm the new value works against all consumers
4. **Rollback** — revert to the old value if validation fails
5. **Revoke** — remove the old value from all consumers and the store

Production and non-production environments use separate credentials. Suspected exposure triggers immediate rotation regardless of whether misuse has been observed.

---

## 4. Disaster Recovery Drill Results

**Artifact:** `docs/disaster-recovery-runbook.md` + `drill_results` table
**RPO:** 24 hours (backup age threshold)
**RTO:** 4 hours (target restore time)
**Drill cadence:** Quarterly (90-day maximum interval)
**Verification:** Phase 18 DR drill lifecycle (startDrill, completeDrill, listDrillResults)

QUE runs quarterly restore drills that verify the full recovery path: backup freshness, WAL gap detection, restore execution, and data integrity validation. Each drill produces a measurable outcome recorded in the `drill_results` table. The admin DR dashboard surfaces drill status and backup health.

---

## 5. Tamper-Evident Audit Trail

**Artifact:** `src/lib/security-events.server.ts` (chain hash implementation)
**Mechanism:** Per-tenant SHA-256 chain hash on every security event
**Retention:** INFO=30d, WARNING=90d, HIGH/CRITICAL=365d/5yr

Every security event written to `security_events` carries a `chain_hash` computed as `SHA-256(prev_chain_hash + event_fingerprint)`. The chain is per-tenant, meaning each tenant's audit trail is independently verifiable. Any tampering with a historical record breaks the chain and is detected by the `verifyChainIntegrity()` function.

---

## 6. Alert Rules and Monitoring

**Artifact:** `ops/prometheus/alerts.yml` + `src/lib/observability-stack.ts`
**Stack:** Prometheus, Alertmanager, Grafana (self-hosted)
**Alert count:** 20 rules (11 base + 9 Phase 28)

Alert rules cover: rate-limit fail-closed events, dispute rate thresholds, cross-tenant attempt clusters, invite-ATO patterns, backup age vs RPO, restore drill overdue, webhook delivery failure clusters, audit chain integrity, and audit chain backfill staleness.

---

## 7. GDPR Data Erasure

**Artifact:** `src/lib/erasure.server.ts`
**Article 17 compliance:** Request → Confirm → Execute pipeline
**Tier 1 tables:** bookings, customers, staff_members, event_types
**Tier 2 tables (masked):** security_events, webhook_delivery_attempts
**Retention:** Booking records pruned at 365 days; customer eligibility at 180 days of inactivity

The erasure pipeline requires double-confirmation (request with token, then confirm with token) before execution. Tier 1 records are deleted; Tier 2 audit records are preserved but PII is masked with SHA-256 pseudonymization. Every erasure is logged to security_events with the chain hash.

---

## 8. Incident Response

**Artifact:** `docs/incident-playbooks.md`
**Severity levels:** SEV1 (platform down/data risk), SEV2 (partial outage), SEV3 (degraded), SEV4 (cosmetic)
**Escalation:** L1 → L2 → L3 → L4
**Post-incident review:** Required for all SEV1/SEV2 with MTTA/MTTR metrics

---

## Claim-to-Evidence Mapping

| Public Claim | Evidence Artifact | Verification Method |
|--------------|-------------------|---------------------|
| Tenant isolation enforced at database | `docs/rls-policy-inventory.md` | Cross-tenant E2E test suite |
| Secrets encrypted at rest (AES-256-GCM) | `src/lib/secret-encryption.server.ts` | Unit tests in integration-platform test suite |
| Quarterly DR drills with RPO/RTO targets | `docs/disaster-recovery-runbook.md` | `drill_results` table records |
| Tamper-evident audit trail | `src/lib/security-events.server.ts` | `verifyChainIntegrity()` function |
| 20 Prometheus alert rules | `ops/prometheus/alerts.yml` | Alertmanager webhook sink tests |
| GDPR Article 17 erasure pipeline | `src/lib/erasure.server.ts` | Erasure unit tests |
| Incident playbooks SEV1-SEV4 | `docs/incident-playbooks.md` | Playbook document review |

---

## Revision History

| Date | Version | Change |
|------|---------|--------|
| 2026-08-19 | 1.0.0 | Initial compliance evidence pack (Phases 13–29) |
