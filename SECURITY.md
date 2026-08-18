# Security Policy

**Product:** QUE — a booking-led SaaS platform by QUBICKLE
**Last updated:** August 2026
**Contact:** security@qubickle.com (or the `/contact` security route on que.qubickle.com)

---

## Supported Versions

| Version | Supported |
|---------|-----------|
| Current production (main branch) | ✅ Yes |
| Previous major release | ✅ Yes (security patches only) |
| Anything older | ❌ No — please upgrade |

QUE follows a rolling-release model. The production deployment always runs the latest stable commit on `main`. Security patches are backported to the previous major release line where feasible.

---

## Reporting a Vulnerability

We take security seriously and appreciate responsible disclosure. If you believe you have found a security vulnerability in QUE, please report it as soon as possible.

### How to Report

1. **Email:** Send a detailed report to security@qubickle.com, or use the security route on the [contact page](https://que.qubickle.com/contact).
2. **Include:** A description of the vulnerability, reproduction steps (non-destructive), affected version, and your contact information.
3. **Do NOT include:** Live secrets, customer data, or anything that would create harm in order to demonstrate harm.

### What Happens Next

| Step | Timeline | Action |
|------|----------|--------|
| Acknowledgement | Within 1 business day | You receive a correlation identifier and confirmation that the report was received. |
| Triage | Within 3 business days | The report is assessed for severity and validity. High-severity reports are escalated immediately. |
| Validation | Within 7 business days | The issue is reproduced in an isolated environment using safe, non-destructive steps. |
| Fix | Severity-dependent | Critical: within 72 hours. High: within 7 days. Medium: next release cycle. Low: scheduled. |
| Disclosure | After fix is shipped | We coordinate with the reporter on responsible disclosure timing. |

### Severity Classification

| Severity | Definition | Response Time |
|----------|-----------|---------------|
| **Critical** | Remote code execution, data breach across tenants, authentication bypass | 72 hours |
| **High** | Tenant isolation bypass, privilege escalation, SQL injection | 7 days |
| **Medium** | XSS, CSRF, rate-limit bypass | Next release cycle |
| **Low** | Information disclosure, minor misconfiguration | Scheduled |

---

## Scope

### In Scope

- The QUE web application (que.qubickle.com)
- The public API (api/v1 endpoints)
- The embedding SDK (que-embed.v1.js)
- Webhook delivery and signature verification
- Tenant isolation (RLS policies)
- Authentication and authorization flows
- Admin dashboard access controls
- Rate limiting and abuse prevention

### Out of Scope

- Third-party integrations (Stripe, Supabase hosting, Redis hosting)
- Self-hosted deployments where the operator controls infrastructure
- Social engineering (phishing, vishing, etc.)
- Denial of service attacks (DDoS)
- Bugs in outdated versions
- Issues requiring physical access

---

## Security Measures

QUE implements the following security controls:

| Control | Implementation |
|---------|---------------|
| Tenant isolation | PostgreSQL Row-Level Security (RLS) enforced on every query |
| Encryption at rest | AES-256-GCM for secrets; TLS in transit |
| Tamper-evident audit trail | Per-tenant SHA-256 chain hash on all security events |
| Rate limiting | Tiered (anonymous/authenticated/API/internal) with fail-closed contract |
| Webhook signatures | HMAC-SHA256 per-endpoint signing |
| API key scoping | Explicit scope enforcement on every API call |
| MFA support | TOTP (RFC 6238) with recovery codes |
| Session management | Step-up reauthentication for sensitive actions |
| Backup and DR | Quarterly restore drills, 24h RPO, 4h RTO target |
| Monitoring | Prometheus + Alertmanager + Grafana with 20 alert rules |

---

## Disclosure Policy

We follow responsible disclosure principles:

- We do not require NDAs as a condition of acknowledgement.
- We do not threaten reporters acting in good faith.
- We do not demand that a vulnerability remain unpatched for marketing purposes.
- We coordinate disclosure timing with the reporter after a fix is verified and shipped.
- Reporters are credited where appropriate and desired.

---

## Compliance

QUE maintains alignment with the following frameworks and standards:

- **GDPR:** Data erasure pipeline (Article 17), retention policy, consent management
- **SOC 2 Type II:** In progress — controls mapped to Trust Service Criteria
- **ISO 27001:** Roadmap shared on request
- **HIPAA:** BAA conversations available for qualifying customers

A detailed compliance evidence pack is maintained internally and available to qualified customers under NDA.

---

## Security Changelog

| Date | Change |
|------|--------|
| 2026-08 | Added tamper-evident audit chain hashing (Phase 28) |
| 2026-08 | Added GDPR erasure pipeline (Phase 29) |
| 2026-08 | Added 20 Prometheus alert rules (Phase 28) |
| 2026-08 | Added incident playbooks SEV1-SEV4 (Phase 28) |
| 2026-08 | Added TOTP MFA enrollment (Phase 27) |
| 2026-08 | Added integration platform with secret encryption (Phase 25) |
| 2026-08 | Added public API v1 with scoped keys (Phase 21) |
| 2026-08 | Added carding and payment fraud defense (Phase 16) |
| 2026-08 | Added account takeover prevention (Phase 17) |
| 2026-08 | Added disaster recovery drill lifecycle (Phase 18) |
| 2026-08 | Added tenant isolation proof (Phase 13) |

---

## Contact

For security questions, vulnerability reports, or compliance inquiries:

- **Email:** security@qubickle.com
- **Web:** [Contact page — Security route](https://que.qubickle.com/contact)
- **Product:** [que.qubickle.com](https://que.qubickle.com)

---

*This document is maintained by the QUE Security team at QUBICKLE.*
