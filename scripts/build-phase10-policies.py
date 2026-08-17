from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "docs" / "marketing-content"
legal = (CONTENT / "legal.md").read_text()
refund = (CONTENT / "refund-policy.md").read_text()
contact = (CONTENT / "contact.md").read_text()

review = """
\n## Publication and review status

This document is a controlled public review surface. It is not a substitute for the operative agreement, a data-processing addendum, a signed order form, professional legal advice, or a support decision. Before a production policy is published as binding, the responsible business owner and qualified legal reviewer must confirm the entity, effective date, jurisdiction, definitions, notice channel, applicable deployment model, processor list, retention schedule, and conflict rules. The owner records the review in the release change log and does not silently change a policy by editing marketing copy.

**Document owner:** QUE Product, Operations, and Legal Review. **Review cadence:** at launch, after a material product or provider change, and at least annually. **Current status:** public operating guidance pending applicable agreement-level confirmation. **Effective date:** 17 August 2026 for this information surface; the applicable signed or presented agreement controls where terms conflict.
"""

privacy = """# QUE Privacy Notice\n\nThis privacy notice explains the categories of information that QUE may receive, why the information is used, how self-hosted deployments change responsibility, and how a person can ask a privacy question. It is written for public visitors, customer organizations, appointees, staff, and operators. It does not create a promise that every deployment has the same configuration. The applicable customer agreement, deployment configuration, data-processing addendum, and local law control the final position.\n""" + review + """

## What this notice covers

The notice covers the public QUE website, lead forms, documentation and editorial surfaces, and the QUE booking product where Qubickle, Inc. or an authorized customer organization operates the service. A customer may configure its own fields, retention rules, identity providers, integrations, and infrastructure. A self-hosted customer is responsible for the deployment, network boundary, credentials, backups, logs, sub-processors it selects, and the legal notices it presents to its users. QUE does not convert a public marketing statement into a universal compliance certification.

## Information categories

Depending on the route and configuration, the system may receive contact identity and professional information, booking and availability information, account and tenant identifiers, operational event records, device and browser metadata, support correspondence, consent choices, security reports, and billing or transaction references. Public forms should not receive passwords, payment-card numbers, private keys, confidential customer records, or sensitive data that is not needed to route a question. The contact experience provides this instruction before submission.

## Purposes and boundaries

Information is used to provide and secure the requested service, respond to a lead or support question, operate booking workflows, prevent abuse, troubleshoot failures, measure consented public-site events, satisfy accounting or legal obligations, and investigate security incidents. Analytics events should contain event names and bounded route context rather than free-form form text. A purpose that is not documented or technically necessary must go through product and privacy review before it is introduced.

## Cookies, analytics, and consent

Necessary cookies or equivalent storage may support authentication, security, preferences, and reliable operation. Optional analytics or marketing measurement must be separated from necessary operation and governed by the consent mechanism appropriate to the visitor’s jurisdiction. A person can ask QUE to explain a recorded consent choice through the privacy contact path. Disabling optional measurement should not be represented as disabling the core product where the product does not depend on that measurement.

## Providers and self-hosting

Provider categories may include hosting, database, cache, email, observability, error reporting, payment, identity, and communication services selected for the deployment. The authoritative provider and subprocessor list belongs in the applicable agreement or deployment documentation. Self-hosting can reduce dependency on a managed provider, but it moves operational responsibility to the deploying organization; it does not remove the need for access control, encryption, patching, backup testing, log minimization, incident response, or lawful notices.

## Retention and deletion

Retention is purpose- and configuration-dependent. Public lead records should be retained only long enough to route, respond, protect the service, measure accountable operations, and meet documented obligations. Product data retention depends on the customer’s workflow and deployment settings. A deletion request must identify the person, organization, relevant tenant or record, and the requested scope; QUE will verify authority before acting and will explain any legal, security, backup, or audit limitation that prevents immediate deletion.

## Rights and requests

A person may ask for access, correction, deletion, restriction, portability, objection, or an explanation of a processing purpose where those rights apply. Requests should use the monitored privacy path and should not include secrets. QUE may request reasonable verification, coordinate with the customer organization that controls the business purpose, or explain when the request is governed by a self-hosted administrator. The response process is documented rather than promised as an unconditional outcome or universal deadline.

## Security and incidents

Security controls are described on `/security` and in applicable technical documentation. No public page should be read as a guarantee of security or availability. When a suspected incident is reported, QUE triages the report, limits access to the information needed for investigation, preserves relevant evidence, coordinates with the affected operator, and follows the notice obligations that apply to the deployment and jurisdiction. A person should not submit exploit details or credentials through a general lead form.

## Privacy FAQ

### Does QUE sell personal information?
The public policy does not authorize a blanket conclusion about every deployment or provider. The applicable agreement and provider configuration govern the answer. QUE’s public marketing and lead routes are designed around purpose limitation, consent-aware measurement, and bounded operational logging.

### Who controls booking data?
The answer depends on the service and deployment. The customer organization generally determines the business purpose for its booking workflow, while the operator of the QUE service processes information according to the applicable agreement. A self-hosted operator must document its own role and notices.

### How do I submit a privacy request?
Use the monitored `/contact` path, select the privacy or security route, identify the relevant organization and scope, and omit passwords, payment details, and secrets. A request is routed for review rather than treated as automatically approved.

### Where are refunds and terms described?
Commercial terms are described at `/pricing`, `/refund-policy`, and `/legal/terms`. The agreement presented for a transaction controls.
""" + ("\n\n## Source review material\n\n" + legal + review)

terms = """# QUE Terms of Service\n\nThese service terms explain the operating relationship around QUE accounts, tenants, booking workflows, acceptable use, availability, support, intellectual property, suspension, commercial scope, and change control. They are a public review surface and not a substitute for the agreement presented to a customer, the signed order form, a data-processing addendum, or professional legal advice. The applicable agreement controls if there is a conflict.\n""" + review + """

## Parties, account, and tenant responsibility

The customer is the organization or person that accepts the applicable order or service agreement. The customer is responsible for the accuracy of account information, the people it authorizes, the tenant configuration it controls, the notices it gives to appointees and staff, and the lawful purpose of its booking workflow. A tenant is an operational boundary, not a promise that configuration mistakes cannot expose data; administrators must use least privilege, review membership, protect credentials, and test exports and recovery.

## Service scope

QUE provides booking-led workflow capabilities described in the applicable plan, documentation, and order terms. Capabilities may include availability, booking pages, staff or resource assignment, reminders, operational records, analytics, and integrations. Future communications, calling, chat, conference, or automation systems are not included merely because they appear in a roadmap or marketing discussion. A feature is in scope only when the applicable product surface and agreement make it available.

## Acceptable use

Customers must not use QUE to violate law, harass people, impersonate an organization, distribute malware, probe systems without authorization, evade rate limits, submit secrets to public forms, process data without an appropriate purpose, or interfere with another tenant. Abuse handling may include throttling, review, suspension, evidence preservation, or referral to an appropriate authority. The policy does not promise that every suspension decision can be automated or reversed without review.

## Availability, support, and changes

Availability depends on the service tier, deployment model, maintenance, dependencies, customer configuration, and applicable service-level terms. Self-hosted customers own the operational availability of their deployment. Support routes, response expectations, maintenance notices, and incident communication belong in the applicable agreement or support plan. QUE may improve, deprecate, or change a capability with reasonable notice where required; material contractual changes follow the change process in the applicable agreement.

## Fees, cancellation, and refunds

Pricing, billing interval, taxes, implementation work, migration work, credits, cancellation timing, and refund treatment are described in the applicable commercial terms and `/refund-policy`. Cancellation does not automatically reverse a charge, and a displayed plan is not a promise that every organization has the same negotiated terms. Billing questions should include the invoice or transaction reference without including payment-card data.

## Intellectual property and customer content

QUE and its licensors retain rights in the software, service design, documentation, trademarks, and underlying technology. The customer retains rights in content it supplies, subject to the rights needed to operate, secure, support, and improve the contracted service. Open-source components remain subject to their own licenses. Neither the public site nor these terms grants a right to remove required notices, reverse engineer protected services, or use QUE marks in a way that suggests endorsement without permission.

## Suspension, termination, and exit

A service may be restricted or suspended when necessary to protect people, tenants, infrastructure, legal obligations, payment integrity, or the service itself. Where practical, QUE provides a route for clarification and remediation. On termination, the customer should use the documented export and deletion process, confirm the retention schedule, revoke integrations and credentials, and preserve records it is required to keep. Self-hosted customers must execute their own exit and secret-rotation procedures.

## Terms FAQ

### Are these terms the complete contract?
No. They are a public review surface. The applicable presented or signed agreement, order form, data-processing addendum, and service-specific terms control.

### Does QUE guarantee uptime or outcomes?
No. Availability and outcomes depend on the applicable service, deployment, dependencies, configuration, and agreement. No unsupported guarantee should be inferred from product copy.

### Can a customer self-host QUE?
The supported self-hosted scope, license, operational responsibilities, and provider choices must be confirmed for the applicable arrangement. Self-hosting does not transfer responsibility for lawful use, security operations, backups, or tenant administration to QUE.

### How are changes communicated?
The owner records policy changes, effective dates, review state, and applicable notice method. Material changes follow the agreement and the jurisdiction that applies.
""" + ("\n\n## Additional review material\n\n" + legal + review)

security = """# QUE Security Trust Surface\n\nThis page describes the security posture QUE can responsibly communicate publicly: the control areas teams should review, the boundaries created by deployment model, the reporting route for vulnerabilities, and the evidence needed before a security statement becomes a contractual commitment. It does not certify compliance, guarantee security, or replace a security questionnaire, data-processing addendum, architecture review, or incident notice.\n""" + review + """

## Security ownership and contact

Security questions and vulnerability reports should use the monitored `/contact` path with the security route selected. Do not include credentials, live exploit payloads, private keys, payment data, or customer records in a general form. A responsible disclosure should include affected route or component, impact description, reproduction steps that do not harm another tenant, timestamps, and a safe reply address. QUE records a correlation identifier, limits access, triages severity, and communicates next steps appropriate to the evidence.

## Architecture posture

QUE is designed for a self-hostable operating model using components such as a React/TanStack application, a relational data layer, Redis-compatible rate limiting or coordination, and self-hosted observability options. The actual control boundary depends on the deployment. Operators must protect environment variables, database credentials, signing keys, cache access, object storage, outbound integrations, logs, dashboards, and backup repositories. A diagram or vendor name alone is not evidence that a deployment is secure.

## Identity, tenancy, and authorization

Authentication establishes an identity; authorization determines whether that identity may act on a resource. Tenant and organization identifiers must be resolved server-side and checked at every read, write, export, webhook, and administrative boundary. Row-level security, scoped queries, least-privilege service roles, membership checks, and audit records should be tested together. Client-supplied tenant IDs, hidden UI controls, or route obscurity are not authorization controls.

## Credential and secret handling

Secrets must be injected through the deployment secret manager or protected environment configuration, never committed to source, logged, placed in client bundles, or copied into support tickets. Rotate credentials after suspected exposure, revoke unused deploy keys, separate production and non-production values, and record the rotation owner and verification result. Public forms reject obvious secrets and bounded logging avoids storing raw free-form submissions.

## Web and integration boundaries

Public endpoints should enforce origin or CSRF policy where state changes occur, rate limits, bounded bodies, schema validation, safe error responses, replay protection for signed webhooks, and SSRF restrictions for outbound URLs. Integrations should use allowlists, timeouts, redirect controls, DNS/IP validation, idempotency keys, and structured logs that omit tokens. A failed provider call should fail closed where duplication or data loss is possible and should give operators a correlation identifier.

## Observability and incident response

Metrics, logs, traces, dashboards, and alerts should expose failures without exposing personal data or secrets. Self-hosted Grafana, Prometheus, Loki, Promtail, Sentry, and Alertmanager require their own authentication, network policy, retention, backup, and upgrade discipline. An incident process should identify the reporter, preserve evidence, contain the issue, assess affected tenants, rotate credentials when appropriate, communicate through the applicable notice channel, and record remediation and follow-up verification.

## Security review checklist

Before launch or a material change, review authentication and authorization tests, cross-tenant isolation, input validation, outbound request protections, file and path handling, dependency updates, backup restore evidence, log redaction, secret rotation, alert delivery, and route exposure. Record the reviewer, scope, date, unresolved risk, owner, and next review. Security review is a process with evidence, not a decorative badge.

## Security FAQ

### Does this page mean QUE is certified?
No. The page describes a review posture and public operating boundaries. A certification or contractual control statement requires the applicable evidence and agreement.

### Where should I report a vulnerability?
Use `/contact`, choose security, and avoid including secrets or live customer data. For a high-risk issue, state the impact and a safe reproduction path so the report can be triaged.

### Is self-hosting automatically more secure?
No. It can provide control over infrastructure and providers, but it also transfers patching, network security, backups, observability, and incident response responsibilities to the operator.

### What happens after a report?
The team records the report, limits access, validates the issue, assesses scope, coordinates remediation, and communicates what can be responsibly confirmed. Response timing depends on severity, evidence, and the applicable agreement.
""" + ("\n\n## Extended control review material\n\n" + legal + review)

(CONTENT / "privacy.md").write_text(privacy)
(CONTENT / "terms.md").write_text(terms)
(CONTENT / "security.md").write_text(security)
print("wrote", *(p.name for p in [CONTENT / "privacy.md", CONTENT / "terms.md", CONTENT / "security.md"]))
