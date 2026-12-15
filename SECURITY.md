# Security Policy & Vulnerability Disclosure

**Product:** QUE (SaaS Platform by QUBICKLE)  
**Security Contact:** security@qubickle.com  
**Last Updated:** 2026-12-07

---

## 1. Vulnerability Disclosure Process

We take security seriously and appreciate the security research community's efforts to help keep QUE and our customers safe. If you discover a vulnerability, please report it promptly through our responsible disclosure process:

1. **Submit Report:** Send an email to `security@qubickle.com` detailing the vulnerability, reproduction steps, and potential impact.
2. **Acknowledgment:** Our team will acknowledge receipt of your report within 24 hours.
3. **Investigation & Triage:** We evaluate severity and blast radius using the CVSS 3.1 scoring framework.
4. **Remediation & Patching:** High and critical severity issues are prioritized for rapid remediation within 72 hours.
5. **Safe Harbor:** We will not take legal action against researchers acting in good faith following our disclosure guidelines.

---

## 2. Scope

### In-Scope Assets
- **Web Applications:** `que.qubickle.com`, `/u/:slug/*` public booking journeys, and `/dashboard/*` management workspace.
- **API & Webhooks:** `/api/public/*` and `/api/public/webhook/*`. (API v1 is retired — its routes return 410; see `docs/api-v1.md`.)
- **Infrastructure Services:** OpenResty Edge ingress, Kong API Gateway, and self-hosted Supabase containers.

### Out-of-Scope
- Denial of Service (DoS/DDoS) attacks against physical infrastructure.
- Social engineering, phishing, or physical attacks against employees.
- Third-party services (Stripe, Twilio, Resend) outside our application integration boundaries.

---

## 3. Severity Classification

| Severity | Definition | SLA Target |
|---|---|---|
| **Critical** | Remote code execution, SQL injection, cross-tenant RLS bypass, authentication bypass. | 24 hours |
| **High** | Stored XSS, privilege escalation, unauthenticated SSRF, sensitive data exposure. | 72 hours |
| **Medium** | CSRF, sensitive error disclosure, missing security headers with measurable risk. | 7 days |
| **Low** | Informational leaks, theoretical vulnerabilities without exploitable proof-of-concept. | 30 days |
