# Incident Playbooks — QUE Platform Security Operations

> QUE is a product of QUBICKLE. This document defines the severity taxonomy,
> first-response checklists, communication templates, escalation path, and
> post-incident review process for all security and reliability incidents on
> the QUE platform. It is the operational companion to `disaster-recovery-runbook.md`
> and the Prometheus alert rules in `ops/prometheus/alerts.yml`.

---

## 1. Severity Definitions

| Severity | Name | Trigger | Response Time |
|----------|------|---------|---------------|
| **SEV1** | Critical | Platform down, data breach, cross-tenant leak, audit-chain tampering | **5 min** |
| **SEV2** | High | Partial outage, payment fraud spike, backup age exceeds RPO | **15 min** |
| **SEV3** | Medium | Degraded performance, elevated error rate, webhook delivery cluster | **1 hour** |
| **SEV4** | Low | Cosmetic issues, minor config drift, non-blocking alert | **Next business day** |

### SEV1 — Critical

The platform is unreachable, customer data is at risk, or a tenant-isolation
boundary has been violated. Fire immediately on any of:

- `QueAppDown` — the app is not scrapable
- `QueCrossTenantAttemptCluster` — cross-tenant read/write attempts rising
- `QueAuditChainBroken` — tamper evidence in `security_events`
- Confirmed data breach, credential leak, or RCE exploit
- Stripe dispute ratio > 30% in a single hour

### SEV2 — High

A major subsystem is degraded but the platform is still serving traffic. Fire on:

- `QueRateLimitFailClosed` — every request is being rejected by fail-closed rate limiting
- `QueDisputeRateHigh` — dispute ratio > 10%
- `QueBackupAgeVsRPO` — backup age exceeds the 24h RPO target
- `QueInviteATOCluster` — account-takeover pattern detected
- Any single tenant reporting data loss

### SEV3 — Medium

The platform works but quality is visibly degraded:

- `QueWebhookDeliveryFailureCluster` — > 100 webhook failures in an hour
- p95 latency > 1s sustained for 10m
- `QueRestoreDrillOverdue` — quarterly drill is past due (scheduled, not emergent)
- Redis or Supabase RPC degradation (partial, not total)

### SEV4 — Low

Non-blocking issues that do not affect user-facing behavior:

- Grafana dashboard misconfiguration
- Stale Prometheus target (exporter restart)
- Pre-chain events pending backfill
- Minor UI rendering issue on admin pages

---

## 2. First-Response Checklists

### SEV1 — Critical Response

```
[ ] 0–2 min: Acknowledge the alert in the #incidents channel. Assign an incident lead.
[ ] 2–5 min: Pull the incident lead into a dedicated voice/video room.
[ ] 2–5 min: Check https://que.qubickle.com/api/public/healthz for platform status.
[ ] 5–10 min: Open the Grafana dashboard for que-app and que-infra. Identify the failing component.
[ ] 5–10 min: If cross-tenant or tamper alert: run `verifySecurityEventChain()` on the flagged event ID.
[ ] 5–10 min: If platform down: check Redis, Supabase, and nginx health. Restart affected containers.
[ ] 10–15 min: If data breach suspected: freeze all write access, revoke all active sessions.
[ ] 10–15 min: Notify QUBICKLE leadership via the escalation path (Section 4).
[ ] 15–30 min: Deploy hotfix or failover to the DR runbook's secondary procedures.
[ ] 30–60 min: Send customer-facing status update (Section 3).
[ ] 60 min+: Begin post-incident review (Section 5).
```

### SEV2 — High Response

```
[ ] 0–5 min: Acknowledge in #incidents. Assign an owner.
[ ] 5–15 min: Pull Grafana metrics for the affected subsystem.
[ ] 5–15 min: If fail-closed: check Redis connectivity. If Redis is down, restart or failover.
[ ] 5–15 min: If dispute rate high: check payment_attempts for velocity spikes. Gate bookings behind CAPTCHA if needed.
[ ] 10–20 min: If backup age exceeds RPO: run backup_health check. Verify pg_dump cron. Trigger manual backup.
[ ] 10–20 min: If ATO cluster: enable MFA enforcement toggle. Check lock-trigger events.
[ ] 20–30 min: Send internal update to the team.
[ ] 30–60 min: Document the root cause and resolution.
```

### SEV3 — Medium Response

```
[ ] 0–15 min: Acknowledge the alert. Assign an owner (can be non-emergency rotation).
[ ] 15–30 min: Check the affected subsystem's health dashboard.
[ ] 15–30 min: If webhook failures: check dead-letter queue. Verify endpoint signatures. Auto-disable threshold may engage.
[ ] 30–60 min: Deploy fix or adjust threshold.
[ ] 60 min: Log the incident and resolution.
```

### SEV4 — Low Response

```
[ ] Next business day: Review the alert. Confirm it is not a false positive.
[ ] Next business day: Fix or adjust the configuration.
[ ] End of week: Log the resolution in the incident log.
```

---

## 3. Communication Templates

### Internal Acknowledgment (Slack/Discord)

```
**[SEV{n}] Incident Acknowledged**
- Alert: {alert_name}
- Time: {timestamp}
- Lead: @{handle}
- Summary: {one-line description}
- Next update: {time}
```

### Customer-Facing Status Update (for SEV1/SEV2)

```
We are currently investigating an issue affecting {service}. Our team is
actively working on a resolution. We will provide updates every 30 minutes
until resolved. We apologize for any inconvenience.

— QUE Platform Team (a product of QUBICKLE)
```

### Customer-Facing Resolution (for SEV1/SEV2)

```
The issue affecting {service} has been resolved. All systems are now
operational. We have completed a post-incident review and implemented
additional safeguards to prevent recurrence. Thank you for your patience.

— QUE Platform Team (a product of QUBICKLE)
```

### Post-Incident Internal Summary

```
**[SEV{n}] Incident Resolved**
- Duration: {start} → {end} ({total})
- Root cause: {description}
- Resolution: {what was done}
- Preventive measures: {list}
- Follow-up actions: {owners + deadlines}
```

---

## 4. Escalation Path

| Level | Role | Trigger |
|-------|------|---------|
| L1 | On-call engineer | All alerts fire to L1 first |
| L2 | Senior engineer / platform lead | SEV1 or SEV2 not resolved within 30 min |
| L3 | QUBICKLE CTO / VP Engineering | SEV1 with data breach or > 1h outage |
| L4 | QUBICKLE CEO / Legal | Confirmed data breach affecting customer PII |

**Escalation rules:**

- L1 → L2 if no resolution path identified within 30 minutes.
- L2 → L3 if the incident is SEV1 and exceeds 1 hour, or if customer data is confirmed compromised.
- L3 → L4 if the incident requires legal notification (GDPR/CCPA breach disclosure) or executive communication.
- All escalations must be logged in the #incidents channel with timestamps.

---

## 5. Post-Incident Review Template

Every SEV1 and SEV2 incident requires a written post-incident review (PIR)
within 5 business days of resolution.

### PIR Structure

```markdown
# Post-Incident Review: {incident_name}

## Summary
- Date: {date}
- Severity: SEV{n}
- Duration: {start} → {end} ({total})
- Impact: {customers affected, revenue impact, data impact}

## Timeline
| Time | Event |
|------|-------|
| {t} | {what happened} |

## Root Cause
{Technical description of the root cause. Include diagrams if relevant.}

## Contributing Factors
{What made the incident worse or harder to detect?}

## What Went Well
{What worked during the incident response?}

## What Went Wrong
{What failed or was slow?}

## Action Items
| Action | Owner | Deadline |
|--------|-------|----------|
| {action} | @{handle} | {date} |

## Metrics
- MTTA (mean time to acknowledge): {minutes}
- MTTR (mean time to resolve): {minutes}
- Customer complaints: {count}
```

---

## 6. Drill Cadence and Playbook Testing

The incident playbooks in this document are exercised through the quarterly
disaster recovery drill defined in `disaster-recovery-runbook.md`. Each drill
must:

1. Simulate at least one SEV1 scenario (e.g., full platform outage, cross-tenant
   attempt cluster, audit-chain tampering).
2. Walk through the first-response checklist end-to-end.
3. Test the escalation path by actually paging L2 and L3.
4. Send a test customer-facing communication using the templates above.
5. Record the drill outcome in `drill_results` with status `success` or `failed`.
6. Update this playbook if any checklist step was unclear or missing.

Drill results are tracked in the `drill_results` table and surfaced on the
admin DR dashboard (`/admin/dr`). The `QueRestoreDrillOverdue` alert fires if
no drill has been completed within 90 days.

---

## 7. Alert-to-Playbook Mapping

| Alert | Severity | Playbook Section |
|-------|----------|------------------|
| `QueAppDown` | SEV1 | §2 SEV1 checklist |
| `QueCrossTenantAttemptCluster` | SEV1 | §2 SEV1 checklist (chain verification) |
| `QueAuditChainBroken` | SEV1 | §2 SEV1 checklist (chain verification) |
| `QueRateLimitFailClosed` | SEV2 | §2 SEV2 checklist (Redis/fail-closed) |
| `QueDisputeRateHigh` | SEV2 | §2 SEV2 checklist (payment fraud) |
| `QueBackupAgeVsRPO` | SEV2 | §2 SEV2 checklist (backup health) |
| `QueInviteATOCluster` | SEV2 | §2 SEV2 checklist (MFA enforcement) |
| `QueWebhookDeliveryFailureCluster` | SEV3 | §2 SEV3 checklist (dead-letter queue) |
| `QueRestoreDrillOverdue` | SEV3 | §2 SEV3 checklist (schedule drill) |
| `QueAuditChainBackfillStale` | SEV4 | §2 SEV4 checklist (run backfill) |
